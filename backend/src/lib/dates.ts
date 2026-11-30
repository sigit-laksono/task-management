/**
 * The app runs on a single fixed timezone: WIB (Asia/Jakarta, UTC+7, no DST).
 * All "date only" inputs (YYYY-MM-DD) mean that calendar day in WIB.
 */
export const APP_TIMEZONE = "Asia/Jakarta";
export const APP_UTC_OFFSET = "+07:00";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class InvalidDateError extends Error {}

/**
 * Normalizes a deadline value from REST, MCP or the public form.
 * - undefined -> undefined (field not provided)
 * - null / "" -> null (clear the deadline)
 * - "YYYY-MM-DD" -> 23:59 WIB on that day, so the ticket is due at the end of the day
 * - any other parseable timestamp -> kept as that instant
 * Throws InvalidDateError for unparseable input.
 */
export function normalizeDueDate(raw: string | null | undefined): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const value = DATE_ONLY.test(trimmed) ? `${trimmed}T23:59:00${APP_UTC_OFFSET}` : trimmed;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new InvalidDateError(`Format tanggal tidak valid: "${raw}". Pakai YYYY-MM-DD.`);
  }
  return parsed.toISOString();
}
