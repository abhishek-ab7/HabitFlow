/**
 * Platform-neutral IST (Asia/Kolkata, UTC+05:30) date & timestamp utilities.
 * Extracted from MCP server config so pure domain engines have zero server/env coupling.
 */

/**
 * Returns formatted IST (Asia/Kolkata, UTC+05:30) YYYY-MM-DD date.
 */
export function getIstIsoDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Returns formatted IST YYYY-MM month key.
 */
export function getIstMonthKey(d: Date = new Date()): string {
  const dateStr = getIstIsoDate(d);
  return dateStr.substring(0, 7);
}

/**
 * Returns current ISO-8601 UTC timestamp string.
 */
export function getNowIso(): string {
  return new Date().toISOString();
}
