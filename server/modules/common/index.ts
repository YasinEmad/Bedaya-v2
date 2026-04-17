import { Router, type Request, type Response } from 'express';
import { fail, ok } from '../../utils/http.js';
import { createComplaint, getComplaintCategory, listComplaints } from './service.js';

export function createCommonRouter() {
  const router = Router();

  router.get('/common/complaints/:type', async (req: Request, res: Response) => {
    try {
      const type = String(req.params.type || '');
      const category = getComplaintCategory(type);
      if (!category) return fail(res, 400, 'Invalid complaint type');
      return ok(res, await listComplaints(category));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/common/complaints/:type', async (req: Request, res: Response) => {
    try {
      const type = String(req.params.type || '');
      const category = getComplaintCategory(type);
      if (!category) return fail(res, 400, 'Invalid complaint type');
      const complaint = String(req.body?.complaint ?? '').trim();
      if (!complaint) return fail(res, 400, 'Complaint text is required');

      const { value, created } = await createComplaint(category, complaint);
      return res
        .status(created ? 201 : 200)
        .json({ success: true, data: value, message: created ? 'Created' : 'Already exists' });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
