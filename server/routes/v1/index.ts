import { Router, type Request, type Response } from 'express';
import { buildOpenApiDocument } from '../../../shared/openapi.js';
import { denyGuestWrite, requireAdmin, skipAuthOrAuthenticate } from '../../middleware/auth.js';
import { createAuditRouter } from '../../modules/audit/index.js';
import { createAuthRouter } from '../../modules/auth/index.js';
import { createClinicsRouter } from '../../modules/clinics/index.js';
import { createCommonRouter } from '../../modules/common/index.js';
import { createExportsRouter } from '../../modules/exports/index.js';
import { createLabsRouter } from '../../modules/labs/index.js';
import { createPatientsRouter } from '../../modules/patients/index.js';
import { createPharmacyRouter } from '../../modules/pharmacy/index.js';
import { createReportRouter } from '../../modules/report/index.js';
import { createTelemetryRouter } from '../../modules/telemetry/index.js';
import { createAdminUsersRouter } from '../../modules/users/index.js';

export function createV1Router() {
  const router = Router();

  router.get('/openapi.json', (_req: Request, res: Response) => {
    res.json(buildOpenApiDocument());
  });

  router.use(skipAuthOrAuthenticate);
  router.use(denyGuestWrite);
  router.use(createAuthRouter());
  router.use('/users', requireAdmin, createAdminUsersRouter());
  router.use(createAuditRouter());
  router.use(createCommonRouter());
  router.use(createPatientsRouter());
  router.use(createLabsRouter());
  router.use(createPharmacyRouter());
  router.use(createClinicsRouter());
  router.use(createReportRouter());
  router.use(createTelemetryRouter());
  router.use(createExportsRouter());

  return router;
}
