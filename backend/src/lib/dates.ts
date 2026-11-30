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
function normalizeWibDate(
  raw: string | null | undefined,
  dateOnlyTime: string
): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const value = DATE_ONLY.test(trimmed) ? `${trimmed}T${dateOnlyTime}${APP_UTC_OFFSET}` : trimmed;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new InvalidDateError(`Format tanggal tidak valid: "${raw}". Pakai YYYY-MM-DD.`);
  }
  return parsed.toISOString();
}

/** Deadlines: a plain date means the end of that day (23:59 WIB). */
export function normalizeDueDate(raw: string | null | undefined): string | null | undefined {
  return normalizeWibDate(raw, "23:59:00");
}

/** Follow-ups and snoozes: a plain date means the start of the work day (08:30 WIB). */
export function normalizeMorningDate(raw: string | null | undefined): string | null | undefined {
  return normalizeWibDate(raw, "08:30:00");
}

/** 08:30 WIB, `days` calendar days after `now` (in WIB). */
export function wibMorningInDays(now: Date, days: number): Date {
  const wibNow = new Date(now.getTime() + 7 * 60 * 60 * 1000); // shift so UTC fields read as WIB
  wibNow.setUTCDate(wibNow.getUTCDate() + days);
  const date = wibNow.toISOString().slice(0, 10);
  return new Date(`${date}T08:30:00${APP_UTC_OFFSET}`);
}
