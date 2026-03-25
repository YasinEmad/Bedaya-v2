import type { Server as IOServer } from 'socket.io';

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

let io: IOServer | null = null;

export function setDashboardIo(server: IOServer) {
  io = server;
}

export function broadcastDashboardChange(domain: DashboardDomain) {
  if (!io) return;
  io.emit('dashboard:change', { domain });
}

export function broadcastAuditLog(log: AuditLog) {
  if (!io) return;
  io.emit('audit:log', log);
}
