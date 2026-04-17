import type { Response } from 'express';

export function ok<T>(res: Response, data: T, message = 'OK') {
  return res.json({ success: true, data, message });
}

export function fail(res: Response, status: number, message: string, details?: unknown) {
  return res.status(status).json({ success: false, message, ...(details !== undefined ? { details } : {}) });
}

export function nowIso() {
  return new Date().toISOString();
}

export function genCode(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
