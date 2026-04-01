import jwt from 'jsonwebtoken';
import type { UserDoc } from '../models/User.js';

export type AccessPayload = {
  sub: string;
  email: string;
  clinicRoles: string[];
  isAdmin: boolean;
  isGuest: boolean;
};

const ACCESS_EXPIRES = '7d' as const;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function getAccessSecret(): string {
  const s = process.env.JWT_ACCESS_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_ACCESS_SECRET is required in production');
  }
  return 'bedaya-dev-access-secret-change-in-production';
}

export function signAccessToken(
  user: Pick<UserDoc, '_id' | 'email' | 'clinicRoles' | 'isAdmin' | 'isGuest'>,
): string {
  const isGuest = Boolean(user.isGuest);
  const payload: AccessPayload = {
    sub: user._id,
    email: user.email,
    clinicRoles: user.clinicRoles,
    isAdmin: isGuest ? false : user.isAdmin,
    isGuest,
  };
  return jwt.sign(payload, getAccessSecret(), { expiresIn: ACCESS_EXPIRES });
}

export function verifyAccessToken(token: string): AccessPayload {
  const decoded = jwt.verify(token, getAccessSecret()) as jwt.JwtPayload & Partial<AccessPayload>;
  if (
    typeof decoded.sub !== 'string' ||
    typeof decoded.email !== 'string' ||
    !Array.isArray(decoded.clinicRoles) ||
    typeof decoded.isAdmin !== 'boolean'
  ) {
    throw new Error('Invalid token payload');
  }
  const isGuest = decoded.isGuest === true;
  return {
    sub: decoded.sub,
    email: decoded.email,
    clinicRoles: decoded.clinicRoles as string[],
    isAdmin: isGuest ? false : decoded.isAdmin,
    isGuest,
  };
}

export { REFRESH_TTL_MS };
