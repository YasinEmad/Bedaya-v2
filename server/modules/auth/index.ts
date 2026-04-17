import { Router } from 'express';
import { registerAuthRoutes } from '../../routes/authRoutes.js';
import { createAuthService } from './service.js';

export function createAuthRouter() {
  createAuthService();
  const router = Router();
  registerAuthRoutes(router);
  return router;
}
