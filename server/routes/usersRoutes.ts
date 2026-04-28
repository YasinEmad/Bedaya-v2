import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { Router } from 'express';
import { User, type UserDoc } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { isValidClinicId } from '../constants/clinics.js';
import { isUserOnline } from '../realtime.js';

function nowIso() {
  return new Date().toISOString();
}

function ok<T>(res: Response, data: T, message = 'OK') {
  return res.json({ success: true, data, message });
}

function fail(res: Response, status: number, message: string) {
  return res.status(status).json({ success: false, message });
}

function toPublicUser(u: UserDoc) {
  return {
    _id: u._id,
    email: u.email,
    displayName: u.displayName,
    clinicRoles: u.clinicRoles,
    isAdmin: u.isAdmin,
    isGuest: u.isGuest,
    isOnline: isUserOnline(u._id),
    lastLoginAt: u.lastLoginAt ?? null,
    lastOnlineAt: u.lastOnlineAt ?? null,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function validateClinicRoles(roles: unknown): string[] | null {
  if (!Array.isArray(roles)) return null;
  const out: string[] = [];
  for (const r of roles) {
    if (typeof r !== 'string' || !isValidClinicId(r)) return null;
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

export function createUsersRouter() {
  const router = Router();

  router.get('/', async (_req: Request, res: Response) => {
    try {
      const users = await User.findAll();
      return ok(res, users.map((u) => toPublicUser(u)));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
      const clinicRoles = validateClinicRoles(body.clinicRoles);
      const isGuest = Boolean(body.isGuest);
      let isAdmin = Boolean(body.isAdmin);
      if (isGuest) isAdmin = false;
      if (isGuest && Boolean(body.isAdmin)) {
        return fail(res, 400, 'Guest cannot be administrator');
      }
      if (!email || !password || !displayName || clinicRoles === null) {
        return fail(res, 400, 'email, password, displayName, and valid clinicRoles are required');
      }
      const existing = await User.findOne({ where: { email } });
      if (existing) return fail(res, 409, 'Email already in use');
      const ts = nowIso();
      const doc: UserDoc = {
        _id: randomUUID(),
        email,
        displayName,
        passwordHash: bcrypt.hashSync(password, 10),
        clinicRoles,
        isAdmin,
        isGuest,
        lastLoginAt: ts,
        lastOnlineAt: ts,
        createdAt: ts,
        updatedAt: ts,
      };
      await User.create(doc as Record<string, unknown>);
      return res.status(201).json({ success: true, data: toPublicUser(doc), message: 'Created' });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.patch('/:userId', async (req: Request, res: Response) => {
    try {
      const userId = req.params.userId;
      const body = req.body as Record<string, unknown>;
      const user = await User.findByPk(userId);
      if (!user) return fail(res, 404, 'User not found');

      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        user.displayName = body.displayName.trim();
      }
      if (body.clinicRoles !== undefined) {
        const roles = validateClinicRoles(body.clinicRoles);
        if (roles === null) return fail(res, 400, 'Invalid clinicRoles');
        user.clinicRoles = roles;
      }
      if (body.isGuest !== undefined) {
        user.isGuest = Boolean(body.isGuest);
        if (user.isGuest) user.isAdmin = false;
      }
      if (body.isAdmin !== undefined && !user.isGuest) {
        user.isAdmin = Boolean(body.isAdmin);
      }
      if (typeof body.password === 'string' && body.password.length > 0) {
        user.passwordHash = bcrypt.hashSync(body.password, 10);
      }
      if (typeof body.email === 'string' && body.email.trim()) {
        const em = body.email.trim().toLowerCase();
        const dup = await User.findOne({ where: { email: em } });
        if (dup && dup._id !== userId) return fail(res, 409, 'Email already in use');
        user.email = em;
      }
      user.updatedAt = nowIso();
      await user.save();
      return ok(res, toPublicUser(user));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/:userId', async (req: Request, res: Response) => {
    try {
      const userId = req.params.userId;
      const selfId = req.authUser?.id;
      if (userId === selfId) {
        return fail(res, 400, 'Cannot delete your own account');
      }
      const user = await User.findByPk(userId);
      if (!user) return fail(res, 404, 'User not found');
      await RefreshToken.destroy({ where: { userId } });
      await user.destroy();
      return ok(res, { deleted: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
