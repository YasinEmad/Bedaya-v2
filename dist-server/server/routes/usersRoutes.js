import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { loadDb, mutateDb } from '../embeddedDb.js';
import { isValidClinicId } from '../constants/clinics.js';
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
export function createUsersRouter() {
    const router = Router();
    router.get('/', (_req, res) => {
        const db = loadDb();
        return ok(res, db.users.map(toPublicUser));
    });
    router.post('/', (req, res) => {
        const body = req.body;
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
        const clinicRoles = validateClinicRoles(body.clinicRoles);
        const isGuest = Boolean(body.isGuest);
        let isAdmin = Boolean(body.isAdmin);
        if (isGuest)
            isAdmin = false;
        if (isGuest && Boolean(body.isAdmin)) {
            return fail(res, 400, 'Guest cannot be administrator');
        }
        if (!email || !password || !displayName || clinicRoles === null) {
            return fail(res, 400, 'email, password, displayName, and valid clinicRoles are required');
        }
        let created = null;
        let duplicate = false;
        mutateDb((db) => {
            if (db.users.some((u) => u.email === email)) {
                duplicate = true;
                return;
            }
            const ts = nowIso();
            const doc = {
                _id: randomUUID(),
                email,
                displayName,
                passwordHash: bcrypt.hashSync(password, 10),
                clinicRoles,
                isAdmin,
                isGuest,
                createdAt: ts,
                updatedAt: ts,
            };
            db.users.push(doc);
            created = doc;
        });
        if (duplicate)
            return fail(res, 409, 'Email already in use');
        if (!created)
            return fail(res, 500, 'Failed to create user');
        return res.status(201).json({ success: true, data: toPublicUser(created), message: 'Created' });
    });
    router.patch('/:userId', (req, res) => {
        const userId = req.params.userId;
        const body = req.body;
        let updated = null;
        let patchErr = null;
        mutateDb((db) => {
            const i = db.users.findIndex((u) => u._id === userId);
            if (i === -1) {
                patchErr = 'NOT_FOUND';
                return;
            }
            const cur = { ...db.users[i] };
            if (typeof body.displayName === 'string' && body.displayName.trim()) {
                cur.displayName = body.displayName.trim();
            }
            if (body.clinicRoles !== undefined) {
                const roles = validateClinicRoles(body.clinicRoles);
                if (roles === null) {
                    patchErr = 'BAD_ROLES';
                    return;
                }
                cur.clinicRoles = roles;
            }
            if (body.isGuest !== undefined) {
                cur.isGuest = Boolean(body.isGuest);
                if (cur.isGuest)
                    cur.isAdmin = false;
            }
            if (body.isAdmin !== undefined && !cur.isGuest) {
                cur.isAdmin = Boolean(body.isAdmin);
            }
            if (typeof body.password === 'string' && body.password.length > 0) {
                cur.passwordHash = bcrypt.hashSync(body.password, 10);
            }
            if (typeof body.email === 'string' && body.email.trim()) {
                const em = body.email.trim().toLowerCase();
                if (db.users.some((u) => u.email === em && u._id !== userId)) {
                    patchErr = 'DUP_EMAIL';
                    return;
                }
                cur.email = em;
            }
            cur.updatedAt = nowIso();
            db.users[i] = cur;
            updated = cur;
        });
        if (patchErr === 'NOT_FOUND' || (!updated && patchErr === null)) {
            return fail(res, 404, 'User not found');
        }
        if (patchErr === 'BAD_ROLES')
            return fail(res, 400, 'Invalid clinicRoles');
        if (patchErr === 'DUP_EMAIL')
            return fail(res, 409, 'Email already in use');
        if (!updated)
            return fail(res, 500, 'Update failed');
        return ok(res, toPublicUser(updated));
    });
    router.delete('/:userId', (req, res) => {
        const userId = req.params.userId;
        const selfId = req.authUser?.id;
        if (userId === selfId) {
            return fail(res, 400, 'Cannot delete your own account');
        }
        let found = false;
        mutateDb((db) => {
            const i = db.users.findIndex((u) => u._id === userId);
            if (i !== -1) {
                db.users.splice(i, 1);
                db.refreshTokens = db.refreshTokens.filter((t) => t.userId !== userId);
                found = true;
            }
        });
        if (!found)
            return fail(res, 404, 'User not found');
        return ok(res, { deleted: true });
    });
    return router;
}
