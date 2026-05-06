import { Router, type Request, type Response } from 'express';
import { requireAdmin } from '../../middleware/auth.js';
import { fail, ok } from '../../utils/http.js';
import { pushAuditLog } from '../audit/service.js';
import { buildSchemaCatalog } from './schema.js';
import {
  createPreset,
  deletePreset,
  getPreset,
  listPresets,
  rowsToCsv,
  runExport,
  updatePreset,
  type ExportDefinition,
  type PresetActor,
} from './service.js';

const PREVIEW_HARD_CAP = 500;

function parseDefinition(raw: unknown): ExportDefinition {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Definition is required.');
  }
  const def = raw as ExportDefinition;
  if (!def.primaryEntity || typeof def.primaryEntity !== 'string') {
    throw new Error('Definition.primaryEntity is required.');
  }
  return def;
}

function actorFromRequest(req: Request): PresetActor {
  return {
    id: req.authUser?.id || 'system',
    email: req.authUser?.email || 'system',
    displayName: null,
  };
}

export function createExportsRouter() {
  const router = Router();

  /** All export routes are admin-only. */
  router.use(requireAdmin);

  router.get('/exports/schema', async (_req: Request, res: Response) => {
    try {
      const catalog = await buildSchemaCatalog();
      return ok(res, catalog);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/exports/presets', async (_req: Request, res: Response) => {
    try {
      return ok(res, await listPresets());
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/exports/presets/:id', async (req: Request, res: Response) => {
    try {
      const preset = await getPreset(req.params.id);
      if (!preset) return fail(res, 404, 'Preset not found');
      return ok(res, preset);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/exports/presets', async (req: Request, res: Response) => {
    try {
      const body = req.body as { name?: string; description?: string | null; definition?: unknown };
      const name = String(body?.name || '').trim();
      if (!name) return fail(res, 400, 'Preset name is required.');
      const definition = parseDefinition(body?.definition);
      const created = await createPreset(
        { name, description: body?.description ?? null, definition },
        actorFromRequest(req),
      );
      pushAuditLog({
        domain: 'patients',
        action: 'create',
        entity: 'export-preset',
        entityId: String(created.id),
        actor: req.authUser,
        subjectLabel: name,
      }).catch((e) => console.error('Audit log error:', e));
      return res.status(201).json({ success: true, data: created, message: 'Created' });
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      return fail(res, 400, m);
    }
  });

  router.put('/exports/presets/:id', async (req: Request, res: Response) => {
    try {
      const body = req.body as { name?: string; description?: string | null; definition?: unknown };
      const name = String(body?.name || '').trim();
      if (!name) return fail(res, 400, 'Preset name is required.');
      const definition = parseDefinition(body?.definition);
      const updated = await updatePreset(
        req.params.id,
        { name, description: body?.description ?? null, definition },
        actorFromRequest(req),
      );
      if (!updated) return fail(res, 404, 'Preset not found');
      pushAuditLog({
        domain: 'patients',
        action: 'update',
        entity: 'export-preset',
        entityId: req.params.id,
        actor: req.authUser,
        subjectLabel: name,
      }).catch((e) => console.error('Audit log error:', e));
      return ok(res, updated, 'Updated');
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      return fail(res, 400, m);
    }
  });

  router.delete('/exports/presets/:id', async (req: Request, res: Response) => {
    try {
      const removed = await deletePreset(req.params.id);
      if (!removed) return fail(res, 404, 'Preset not found');
      pushAuditLog({
        domain: 'patients',
        action: 'delete',
        entity: 'export-preset',
        entityId: req.params.id,
        actor: req.authUser,
        subjectLabel: req.params.id,
      }).catch((e) => console.error('Audit log error:', e));
      return ok(res, { deleted: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  /**
   * Preview a query — returns up to `PREVIEW_HARD_CAP` rows + the resolved
   * column metadata so the UI can render the table.
   */
  router.post('/exports/preview', async (req: Request, res: Response) => {
    try {
      const definition = parseDefinition(req.body?.definition);
      const previewLimit = Math.min(
        PREVIEW_HARD_CAP,
        Math.max(1, Number(req.body?.limit) || 50),
      );
      const result = await runExport({
        ...definition,
        limit: definition.limit ? Math.min(definition.limit, previewLimit) : previewLimit,
      });
      return ok(res, result);
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      return fail(res, 400, m);
    }
  });

  /**
   * Download CSV. Accepts either an inline `definition` or `presetId`.
   * Filename is derived from the preset name when available.
   */
  router.post('/exports/download', async (req: Request, res: Response) => {
    try {
      let definition: ExportDefinition;
      let baseName = 'export';
      if (req.body?.presetId) {
        const preset = await getPreset(String(req.body.presetId));
        if (!preset) return fail(res, 404, 'Preset not found');
        definition = preset.definition as ExportDefinition;
        baseName = String(preset.name || 'export');
      } else {
        definition = parseDefinition(req.body?.definition);
        if (typeof req.body?.name === 'string' && req.body.name.trim()) {
          baseName = String(req.body.name).trim();
        }
      }
      const result = await runExport(definition);
      const headers = result.columns.map((c) => c.label || `${c.source}.${c.path}`);
      const csv = rowsToCsv(headers, result.rows);
      const safe = baseName.replace(/[^a-z0-9-_]+/gi, '_').replace(/^_+|_+$/g, '') || 'export';
      const ts = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safe}_${ts}.csv"`);
      pushAuditLog({
        domain: 'patients',
        action: 'create',
        entity: 'export-download',
        entityId: req.body?.presetId || baseName,
        actor: req.authUser,
        subjectLabel: `${baseName} (${result.total} rows)`,
      }).catch((e) => console.error('Audit log error:', e));
      return res.send(csv);
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      return fail(res, 400, m);
    }
  });

  return router;
}
