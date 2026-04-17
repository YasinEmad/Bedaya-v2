import type { AuthUser } from '../middleware/auth.js';
import type { AuditLogAction, DashboardDomain } from '../realtime.js';

export type PushAuditLogInput = {
  domain: DashboardDomain;
  action: AuditLogAction;
  entity: string;
  entityId?: string;
  actor?: AuthUser;
  subjectLabel?: string;
};
