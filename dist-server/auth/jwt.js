import jwt from 'jsonwebtoken';
const ACCESS_EXPIRES = '7d';
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
function getAccessSecret() {
    const s = process.env.JWT_ACCESS_SECRET;
    if (s)
        return s;
    if (process.env.NODE_ENV === 'production') {
        throw new Error('JWT_ACCESS_SECRET is required in production');
    }
    return 'bedaya-dev-access-secret-change-in-production';
}
export function signAccessToken(user) {
    const isGuest = Boolean(user.isGuest);
    const payload = {
        sub: user._id,
        email: user.email,
        clinicRoles: user.clinicRoles,
        isAdmin: isGuest ? false : user.isAdmin,
        isGuest,
    };
    return jwt.sign(payload, getAccessSecret(), { expiresIn: ACCESS_EXPIRES });
}
export function verifyAccessToken(token) {
    const decoded = jwt.verify(token, getAccessSecret());
    if (typeof decoded.sub !== 'string' ||
        typeof decoded.email !== 'string' ||
        !Array.isArray(decoded.clinicRoles) ||
        typeof decoded.isAdmin !== 'boolean') {
        throw new Error('Invalid token payload');
    }
    const isGuest = decoded.isGuest === true;
    return {
        sub: decoded.sub,
        email: decoded.email,
        clinicRoles: decoded.clinicRoles,
        isAdmin: isGuest ? false : decoded.isAdmin,
        isGuest,
    };
}
export { REFRESH_TTL_MS };
