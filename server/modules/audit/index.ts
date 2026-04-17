import { Router, type Request, type Response } from 'express';
import { ok } from '../../utils/http.js';
import { listRecentLogs } from './service.js';

export function createAuditRouter() {
  const router = Router();

  router.get('/logs', async (req: Request, res: Response) => {
    try {
      const limit = Math.min(500, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));
      return ok(res, await listRecentLogs(limit));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
