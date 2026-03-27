import { verifyAccessToken } from '../auth/jwt.js';
export function authenticate(req, res, next) {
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
    }
    catch {
        return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
}
export function requireAdmin(req, res, next) {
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
export function skipAuthOrAuthenticate(req, res, next) {
    if (PUBLIC_AUTH_PATHS.has(req.path)) {
        return next();
    }
    return authenticate(req, res, next);
}
/** Block guests from mutating APIs; allow GET/HEAD/OPTIONS and public auth POST routes (login, refresh, etc.). */
export function denyGuestWrite(req, res, next) {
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
