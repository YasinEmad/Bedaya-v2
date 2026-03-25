import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { loadDb, mutateDb } from '../embeddedDb.js';
import { signAccessToken, REFRESH_TTL_MS } from '../auth/jwt.js';
import { isValidClinicId } from '../constants/clinics.js';
export const REFRESH_COOKIE = 'bedaya_refresh';
function hashRefresh(raw) {
    return createHash('sha256').update(raw, 'utf8').digest('hex');
}
function nowIso() {
    return new Date().toISOString();
}
function ok(res, data, message = 'OK') {
    return res.json({ success: true, data, message });
}
function fail(res, status, message) {
    return res.status(status).json({ success: false, message });
}
function toPublicUser(u) {
    return {
        _id: u._id,
        email: u.email,
        displayName: u.displayName,
        clinicRoles: u.clinicRoles,
        isAdmin: u.isAdmin,
        isGuest: u.isGuest,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
    };
}
function validateClinicRoles(roles) {
    if (!Array.isArray(roles))
        return null;
    const out = [];
    for (const r of roles) {
        if (typeof r !== 'string' || !isValidClinicId(r))
            return null;
        if (!out.includes(r))
            out.push(r);
    }
    return out;
}
function setRefreshCookie(res, rawToken) {
    res.cookie(REFRESH_COOKIE, rawToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: REFRESH_TTL_MS,
        path: '/',
    });
}
function clearRefreshCookie(res) {
    res.clearCookie(REFRESH_COOKIE, { path: '/', httpOnly: true, sameSite: 'lax' });
}
function issueRefreshAndCookie(res, userId) {
    const raw = randomBytes(48).toString('base64url');
    const tokenHash = hashRefresh(raw);
    const id = randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS).toISOString();
    const ts = nowIso();
    mutateDb((db) => {
        db.refreshTokens.push({
            id,
            userId,
            tokenHash,
            expiresAt,
            createdAt: ts,
        });
        if (db.refreshTokens.length > 5000) {
            db.refreshTokens = db.refreshTokens.slice(-4000);
        }
    });
    setRefreshCookie(res, raw);
}
function pruneExpiredRefreshTokens() {
    const cutoff = new Date().toISOString();
    mutateDb((db) => {
        db.refreshTokens = db.refreshTokens.filter((t) => t.expiresAt > cutoff);
    });
}
export function registerAuthRoutes(router) {
    router.get('/auth/setup-required', (_req, res) => {
        const db = loadDb();
        return ok(res, { needsBootstrap: db.users.length === 0 });
    });
    router.post('/auth/bootstrap', (req, res) => {
        const db = loadDb();
        if (db.users.length > 0) {
            return fail(res, 403, 'Bootstrap already completed');
        }
        const body = req.body;
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
        if (!email || !password || !displayName) {
            return fail(res, 400, 'email, password, and displayName are required');
        }
        const clinicRoles = validateClinicRoles(body.clinicRoles);
        if (clinicRoles === null) {
            return fail(res, 400, 'Invalid clinicRoles');
        }
        const ts = nowIso();
        const user = {
            _id: randomUUID(),
            email,
            displayName,
            passwordHash: bcrypt.hashSync(password, 10),
            clinicRoles,
            isAdmin: true,
            isGuest: false,
            createdAt: ts,
            updatedAt: ts,
        };
        mutateDb((d) => {
            d.users.push(user);
        });
        const accessToken = signAccessToken(user);
        issueRefreshAndCookie(res, user._id);
        return res.status(201).json({
            success: true,
            data: {
                accessToken,
                user: toPublicUser(user),
            },
            message: 'Created',
        });
    });
    router.post('/auth/login', (req, res) => {
        const body = req.body;
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (!email || !password) {
            return fail(res, 400, 'email and password are required');
        }
        const db = loadDb();
        const user = db.users.find((u) => u.email === email);
        if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
            return fail(res, 401, 'Invalid credentials');
        }
        pruneExpiredRefreshTokens();
        const accessToken = signAccessToken(user);
        issueRefreshAndCookie(res, user._id);
        return ok(res, { accessToken, user: toPublicUser(user) });
    });
    router.post('/auth/refresh', (req, res) => {
        const raw = req.cookies?.[REFRESH_COOKIE];
        if (!raw) {
            return fail(res, 401, 'No refresh token');
        }
        const tokenHash = hashRefresh(raw);
        const db = loadDb();
        const row = db.refreshTokens.find((t) => t.tokenHash === tokenHash);
        if (!row || row.expiresAt <= nowIso()) {
            clearRefreshCookie(res);
            return fail(res, 401, 'Invalid refresh token');
        }
        const user = db.users.find((u) => u._id === row.userId);
        if (!user) {
            mutateDb((d) => {
                d.refreshTokens = d.refreshTokens.filter((t) => t.id !== row.id);
            });
            clearRefreshCookie(res);
            return fail(res, 401, 'User not found');
        }
        mutateDb((d) => {
            d.refreshTokens = d.refreshTokens.filter((t) => t.id !== row.id);
        });
        const accessToken = signAccessToken(user);
        issueRefreshAndCookie(res, user._id);
        return ok(res, { accessToken, user: toPublicUser(user) });
    });
    router.post('/auth/logout', (req, res) => {
        const raw = req.cookies?.[REFRESH_COOKIE];
        if (raw) {
            const tokenHash = hashRefresh(raw);
            mutateDb((d) => {
                d.refreshTokens = d.refreshTokens.filter((t) => t.tokenHash !== tokenHash);
            });
        }
        clearRefreshCookie(res);
        return ok(res, { loggedOut: true });
    });
    router.get('/auth/me', (req, res) => {
        const u = req.authUser;
        if (!u)
            return fail(res, 401, 'Unauthorized');
        const db = loadDb();
        const user = db.users.find((x) => x._id === u.id);
        if (!user)
            return fail(res, 401, 'User not found');
        return ok(res, toPublicUser(user));
    });
}
