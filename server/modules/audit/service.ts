import { randomUUID } from 'node:crypto';
import { User } from '../../models/User.js';
import {
  broadcastAuditLog,
  broadcastDashboardChange,
  type AuditLog,
} from '../../realtime.js';
import { nowIso } from '../../utils/http.js';
import type { PushAuditLogInput } from '../../types/audit.js';
import { AuditLogModel } from './model.js';

export async function pushAuditLog({
  domain,
  action,
  entity,
  entityId,
  actor,
  subjectLabel,
}: PushAuditLogInput) {
  let actorDisplayName: string | undefined;
  if (actor?.id) {
    const u = await User.findByPk(actor.id);
    actorDisplayName = u?.displayName;
  }
  const actorId = actor?.id ?? 'unknown';
  const actorEmail = actor?.email ?? 'unknown';
  const label = subjectLabel?.trim();
  const subjectPart = label && label.length > 0 ? ` — ${label}` : '';
  const log: AuditLog = {
    id: randomUUID(),
    at: nowIso(),
    domain,
    action,
    entity,
    ...(entityId ? { entityId } : {}),
    actorId,
    actorEmail,
    ...(actorDisplayName ? { actorDisplayName } : {}),
    message: `${action.toUpperCase()} ${entity}${entityId ? ` (${entityId})` : ''}${subjectPart}`,
  };
  await AuditLogModel.create({
    id: log.id,
    at: log.at,
    domain: log.domain,
    action: log.action,
    entity: log.entity,
    entityId: entityId || null,
    actorId: log.actorId,
    actorEmail: log.actorEmail,
    actorDisplayName: actorDisplayName || null,
    message: log.message,
  });

  const count = await AuditLogModel.count();
  if (count > 1000) {
    const oldest = await AuditLogModel.findAll({
      order: [['at', 'ASC']],
      limit: count - 1000,
      attributes: ['id'],
    });
    if (oldest.length > 0) {
      await AuditLogModel.destroy({ where: { id: oldest.map((o) => o.id) } });
    }
  }

  broadcastDashboardChange(domain);
  broadcastAuditLog(log);
}

export async function listRecentLogs(limit: number) {
  const rows = await AuditLogModel.findAll({
    order: [['at', 'DESC']],
    limit,
  });
  return rows.map((l) => l.toJSON());
}
