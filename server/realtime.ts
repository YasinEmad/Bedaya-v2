import type { Server as IOServer, Socket } from 'socket.io';
import { verifyAccessToken, type AccessPayload } from './auth/jwt.js';
import { logger } from './app.js';
import { User } from './models/User.js';

export type DashboardDomain = 'patients' | 'labs' | 'pharmacy' | 'clinics';
export type AuditLogAction = 'create' | 'update' | 'delete';
export type AuditLog = {
  id: string;
  at: string;
  domain: DashboardDomain;
  action: AuditLogAction;
  entity: string;
  entityId?: string;
  message: string;
  actorId: string;
  actorEmail: string;
  actorDisplayName?: string;
};

export type AuthenticatedUser = AccessPayload;

type AuthenticatedSocket = Socket & {
  authUser?: AuthenticatedUser;
};

let io: IOServer | null = null;
const authenticatedUsers = new Map<string, AuthenticatedUser>();

/**
 * Socket.io authentication middleware that verifies JWT tokens
 */
function createAuthMiddleware() {
  return (socket: AuthenticatedSocket, next: (err?: Error) => void) => {
    const token = socket.handshake.auth?.token as string | undefined;

    if (!token) {
      logger.warn(`Socket connection rejected: no token provided from ${socket.id}`);
      return next(new Error('Authentication required: missing token'));
    }

    try {
      const payload = verifyAccessToken(token);
      socket.authUser = payload;
      authenticatedUsers.set(socket.id, payload);
      logger.info(
        `Socket authenticated: ${socket.id} (user: ${payload.email}, admin: ${payload.isAdmin})`,
      );
      next();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid token';
      logger.warn(`Socket authentication failed: ${socket.id} - ${message}`);
      next(new Error(`Authentication failed: ${message}`));
    }
  };
}

/**
 * Initialize Socket.io with authentication
 */
export function setDashboardIo(server: IOServer) {
  io = server;

  // Apply authentication middleware
  io.use(createAuthMiddleware());

  // Handle disconnect
  io.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.authUser?.sub;
    const userEmail = socket.authUser?.email;
    if (userId) {
      const ts = new Date().toISOString();
      User.update({ lastOnlineAt: ts, updatedAt: ts }, { where: { _id: userId } }).catch((err) => {
        logger.warn(`Failed to update online timestamp for user ${userId}: ${String(err)}`);
      });
    }

    socket.on('disconnect', () => {
      authenticatedUsers.delete(socket.id);
      if (userId) {
        const ts = new Date().toISOString();
        User.update({ lastOnlineAt: ts, updatedAt: ts }, { where: { _id: userId } }).catch((err) => {
          logger.warn(`Failed to persist disconnect timestamp for user ${userId}: ${String(err)}`);
        });
      }
      logger.info(`Socket disconnected: ${socket.id} (user: ${userEmail})`);
    });
  });
}

export function isUserOnline(userId: string): boolean {
  for (const user of authenticatedUsers.values()) {
    if (user.sub === userId) return true;
  }
  return false;
}

/**
 * Get all authenticated users with specified clinic roles
 */
function getUsersWithClinicRole(clinicId: string): AuthenticatedUser[] {
  return Array.from(authenticatedUsers.values()).filter(
    (user) => user.isAdmin || user.clinicRoles.includes(clinicId),
  );
}

/**
 * Get socket IDs for users who have access to a clinic
 */
function getSocketIdsForClinic(clinicId: string): string[] {
  const socketIds: string[] = [];
  io?.sockets.sockets.forEach((socket: AuthenticatedSocket) => {
    const user = socket.authUser;
    if (user && (user.isAdmin || user.clinicRoles.includes(clinicId))) {
      socketIds.push(socket.id);
    }
  });
  return socketIds;
}

/**
 * Broadcast dashboard change to admin users only
 */
export function broadcastDashboardChange(domain: DashboardDomain) {
  if (!io) return;

  io.sockets.sockets.forEach((socket: AuthenticatedSocket) => {
    if (socket.authUser?.isAdmin) {
      socket.emit('dashboard:change', { domain });
    }
  });

  logger.debug(`Broadcast dashboard:change to admins (domain: ${domain})`);
}

/**
 * Broadcast dashboard change to users with clinic access
 */
export function broadcastDashboardChangeToClinic(domain: DashboardDomain, clinicId: string) {
  if (!io) return;

  const socketIds = getSocketIdsForClinic(clinicId);
  io.to(socketIds).emit('dashboard:change', { domain, clinicId });

  logger.debug(
    `Broadcast dashboard:change to clinic ${clinicId} (${socketIds.length} users, domain: ${domain})`,
  );
}

/**
 * Broadcast audit log to admin users only (they see all audit logs)
 */
export function broadcastAuditLog(log: AuditLog) {
  if (!io) return;

  io.sockets.sockets.forEach((socket: AuthenticatedSocket) => {
    if (socket.authUser?.isAdmin) {
      socket.emit('audit:log', log);
    }
  });

  logger.debug(`Broadcast audit:log to admins (action: ${log.action})`);
}

/**
 * Broadcast audit log to users with clinic access (they see clinic-scoped logs)
 */
export function broadcastAuditLogToClinic(log: AuditLog, clinicId: string) {
  if (!io) return;

  const socketIds = getSocketIdsForClinic(clinicId);
  io.to(socketIds).emit('audit:log', { ...log, clinicId });

  logger.debug(
    `Broadcast audit:log to clinic ${clinicId} (${socketIds.length} users, action: ${log.action})`,
  );
}

/**
 * Get count of authenticated users
 */
export function getAuthenticatedUserCount(): number {
  return authenticatedUsers.size;
}
