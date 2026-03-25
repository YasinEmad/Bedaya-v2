/**
 * Format an ISO/date-like value into local date-time text for tables.
 * Returns an em dash when value is missing/invalid.
 */
export function formatLocalDateTime(value: unknown): string {
  if (!value) return '—';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

