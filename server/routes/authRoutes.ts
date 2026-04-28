import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, Router } from 'express';
import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { User, type UserDoc } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { signAccessToken, REFRESH_TTL_MS } from '../auth/jwt.js';
import { isValidClinicId } from '../constants/clinics.js';
import { loginSchema, bootstrapSchema } from '../../shared/schemas/auth.js';

export const REFRESH_COOKIE = 'bedaya_refresh';

function hashRefresh(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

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

function setRefreshCookie(res: Response, rawToken: string) {
  res.cookie(REFRESH_COOKIE, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: REFRESH_TTL_MS,
    path: '/',
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { path: '/', httpOnly: true, sameSite: 'lax' });
}

async function issueRefreshAndCookie(res: Response, userId: string) {
  const raw = randomBytes(48).toString('base64url');
  const tokenHash = hashRefresh(raw);
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS).toISOString();
  const ts = nowIso();

  await RefreshToken.create({ id, userId, tokenHash, expiresAt, createdAt: ts });

  const count = await RefreshToken.count();
  if (count > 5000) {
    const excess = await RefreshToken.findAll({
      order: [['createdAt', 'ASC']],
      limit: count - 4000,
      attributes: ['id'],
    });
    await RefreshToken.destroy({ where: { id: excess.map((t) => t.id) } });
  }

  setRefreshCookie(res, raw);
}

async function pruneExpiredRefreshTokens() {
  const cutoff = new Date().toISOString();
  await RefreshToken.destroy({ where: { expiresAt: { [Op.lt]: cutoff } } });
}

export function registerAuthRoutes(router: Router) {
  router.get('/auth/setup-required', async (_req: Request, res: Response) => {
    try {
      const count = await User.count();
      return ok(res, { needsBootstrap: count === 0 });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/auth/bootstrap', async (req: Request, res: Response) => {
    try {
      const count = await User.count();
      if (count > 0) {
        return fail(res, 403, 'Bootstrap already completed');
      }
      const parsed = bootstrapSchema.safeParse(req.body);
      if (!parsed.success) {
        return fail(res, 400, parsed.error.issues[0]?.message ?? 'Validation failed');
      }
      const { email: rawEmail, password, displayName: rawName, clinicRoles } = parsed.data;
      const email = rawEmail.trim().toLowerCase();
      const displayName = rawName.trim();
      const ts = nowIso();
      const user: UserDoc = {
        _id: randomUUID(),
        email,
        displayName,
        passwordHash: bcrypt.hashSync(password, 10),
        clinicRoles: [...new Set(clinicRoles)],
        isAdmin: true,
        isGuest: false,
        lastLoginAt: ts,
        lastOnlineAt: ts,
        createdAt: ts,
        updatedAt: ts,
      };
      await User.create(user as Record<string, unknown>);
      const accessToken = signAccessToken(user);
      await issueRefreshAndCookie(res, user._id);
      return res.status(201).json({
        success: true,
        data: { accessToken, user: toPublicUser(user) },
        message: 'Created',
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return fail(res, 400, parsed.error.issues[0]?.message ?? 'Validation failed');
      }
      const email = parsed.data.email.trim().toLowerCase();
      const password = parsed.data.password;
      const user = await User.findOne({ where: { email } });
      if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
        return fail(res, 401, 'Invalid credentials');
      }
      user.lastLoginAt = nowIso();
      user.lastOnlineAt = user.lastLoginAt;
      user.updatedAt = user.lastLoginAt;
      await user.save();
      await pruneExpiredRefreshTokens();
      const accessToken = signAccessToken(user);
      await issueRefreshAndCookie(res, user._id);
      return ok(res, { accessToken, user: toPublicUser(user) });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/auth/refresh', async (req: Request, res: Response) => {
    try {
      const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
      if (!raw) {
        return fail(res, 401, 'No refresh token');
      }
      const tokenHash = hashRefresh(raw);
      const row = await RefreshToken.findOne({ where: { tokenHash } });
      if (!row || row.expiresAt <= nowIso()) {
        clearRefreshCookie(res);
        return fail(res, 401, 'Invalid refresh token');
      }
      const user = await User.findByPk(row.userId);
      if (!user) {
        await row.destroy();
        clearRefreshCookie(res);
        return fail(res, 401, 'User not found');
      }
      await row.destroy();
      const accessToken = signAccessToken(user);
      await issueRefreshAndCookie(res, user._id);
      return ok(res, { accessToken, user: toPublicUser(user) });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/auth/logout', async (req: Request, res: Response) => {
    try {
      const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
      if (raw) {
        const tokenHash = hashRefresh(raw);
        await RefreshToken.destroy({ where: { tokenHash } });
      }
      clearRefreshCookie(res);
      return ok(res, { loggedOut: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/auth/me', async (req: Request, res: Response) => {
    try {
      const u = req.authUser;
      if (!u) return fail(res, 401, 'Unauthorized');
      const user = await User.findByPk(u.id);
      if (!user) return fail(res, 401, 'User not found');
      return ok(res, toPublicUser(user));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });
}
