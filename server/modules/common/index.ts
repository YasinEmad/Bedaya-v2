import { Router, type Request, type Response } from 'express';
import { fail, ok } from '../../utils/http.js';
import {
  categoryForClinicDiagnosis,
  createClinicCatalogItem,
  createComplaint,
  deleteClinicCatalogItem,
  getComplaintCategory,
  listClinicDiagnoses,
  listComplaints,
} from './service.js';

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

  router.get('/common/clinic-catalog/:clinicType/diagnoses', async (req: Request, res: Response) => {
    try {
      const clinicType = String(req.params.clinicType || '');
      const category = categoryForClinicDiagnosis(clinicType);
      if (!category) return fail(res, 400, 'Invalid clinic type');
      return ok(res, await listClinicDiagnoses(category));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/common/clinic-catalog/:clinicType/diagnoses', async (req: Request, res: Response) => {
    try {
      const clinicType = String(req.params.clinicType || '');
      const category = categoryForClinicDiagnosis(clinicType);
      if (!category) return fail(res, 400, 'Invalid clinic type');
      const value = String(req.body?.value ?? '').trim();
      if (!value) return fail(res, 400, 'Catalog value is required');
      const { value: savedValue, created } = await createClinicCatalogItem(category, value);
      return res
        .status(created ? 201 : 200)
        .json({ success: true, data: savedValue, message: created ? 'Created' : 'Already exists' });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/common/clinic-catalog/:clinicType/diagnoses', async (req: Request, res: Response) => {
    try {
      const clinicType = String(req.params.clinicType || '');
      const category = categoryForClinicDiagnosis(clinicType);
      if (!category) return fail(res, 400, 'Invalid clinic type');
      const value = String(req.body?.value ?? '').trim();
      if (!value) return fail(res, 400, 'Catalog value is required');
      const deleted = await deleteClinicCatalogItem(category, value);
      if (!deleted) return fail(res, 404, 'Catalog value not found');
      return ok(res, { deleted: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
