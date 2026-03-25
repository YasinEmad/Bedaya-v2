import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../auth/jwt.js';

export type AuthUser = {
  id: string;
  email: string;
  clinicRoles: string[];
  isAdmin: boolean;
  isGuest: boolean;
};

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  const token = h.slice(7);
  try {
    const p = verifyAccessToken(token);
    req.authUser = {
      id: p.sub,
      email: p.email,
      clinicRoles: p.clinicRoles,
      isAdmin: p.isAdmin,
      isGuest: p.isGuest,
    };
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.authUser?.isAdmin) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  next();
}

export const PUBLIC_AUTH_PATHS = new Set([
  '/auth/login',
  '/auth/bootstrap',
  '/auth/refresh',
  '/auth/logout',
  '/auth/setup-required',
]);

export function skipAuthOrAuthenticate(req: Request, res: Response, next: NextFunction) {
  if (PUBLIC_AUTH_PATHS.has(req.path)) {
    return next();
  }
  return authenticate(req, res, next);
}

/** Block guests from mutating APIs; allow GET/HEAD/OPTIONS and public auth POST routes (login, refresh, etc.). */
export function denyGuestWrite(req: Request, res: Response, next: NextFunction) {
  const m = req.method;
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') {
    return next();
  }
  if (PUBLIC_AUTH_PATHS.has(req.path)) {
    return next();
  }
  if (req.authUser?.isGuest) {
    return res.status(403).json({ success: false, message: 'Read-only access' });
  }
  next();
}
