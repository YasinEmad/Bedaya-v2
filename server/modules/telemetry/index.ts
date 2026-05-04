import { Router, type Request, type Response } from 'express';
import { requireAdmin } from '../../middleware/auth.js';
import { fail, ok } from '../../utils/http.js';
import {
  listTelemetry,
  recordFormClose,
  recordFormOpen,
  resetTelemetry,
  type RecordCloseInput,
} from './service.js';

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function strField(value: unknown, max = 200): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

export function createTelemetryRouter() {
  const router = Router();

  router.post('/telemetry/form-open', async (req: Request, res: Response) => {
    try {
      const actor = req.authUser;
      if (!actor) return fail(res, 401, 'Unauthorized');

      const sessionId = strField(req.body?.sessionId, 64);
      const formId = strField(req.body?.formId, 100);
      const formLabel = strField(req.body?.formLabel, 200);
      const openedAt = strField(req.body?.openedAt, 40);
      if (!sessionId || !UUID_RE.test(sessionId)) return fail(res, 400, 'sessionId must be a UUID');
      if (!formId) return fail(res, 400, 'formId is required');
      if (!formLabel) return fail(res, 400, 'formLabel is required');

      await recordFormOpen({
        sessionId,
        formId,
        formLabel,
        actor: { id: actor.id, email: actor.email },
        openedAt: openedAt ?? null,
      });
      return res.status(204).end();
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/telemetry/form-close', async (req: Request, res: Response) => {
    try {
      const sessionId = strField(req.body?.sessionId, 64);
      const outcomeRaw = strField(req.body?.outcome, 30);
      if (!sessionId || !UUID_RE.test(sessionId)) return fail(res, 400, 'sessionId must be a UUID');
      const outcome = (outcomeRaw ?? 'cancelled') as RecordCloseInput['outcome'];
      await recordFormClose({ sessionId, outcome });
      return res.status(204).end();
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/telemetry/forms', requireAdmin, async (req: Request, res: Response) => {
    try {
      const from = typeof req.query.from === 'string' && req.query.from.trim() ? req.query.from : null;
      const to = typeof req.query.to === 'string' && req.query.to.trim() ? req.query.to : null;
      const limitRaw = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : NaN;
      const limit = Number.isFinite(limitRaw) ? limitRaw : 500;
      const result = await listTelemetry({ from, to, limit });
      return ok(res, result);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/telemetry/forms', requireAdmin, async (_req: Request, res: Response) => {
    try {
      await resetTelemetry();
      return ok(res, { cleared: true }, 'Telemetry cleared');
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
