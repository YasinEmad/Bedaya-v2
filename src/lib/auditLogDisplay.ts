import type { AuditLog } from './queries';

/**
 * Older audit rows stored `message` as one phrase ending with ` · user (email)`.
 * New rows store action text only. Strip a trailing actor suffix when present so
 * the UI can show message / name / email on separate lines without duplication.
 */
export function auditMessageLine(message: string, log: Pick<AuditLog, 'actorEmail' | 'actorDisplayName'>): string {
  let m = message.trim();
  const email = log.actorEmail?.trim();
  const name = log.actorDisplayName?.trim();
  if (!email) return m;

  const candidates = [
    name ? ` · ${name} (${email})` : '',
    ` · ${email}`,
    name ? ` · ${name}` : '',
  ].filter(Boolean) as string[];

  for (const suffix of candidates) {
    if (m.endsWith(suffix)) {
      m = m.slice(0, -suffix.length).trimEnd();
      break;
    }
  }
  return m;
}
