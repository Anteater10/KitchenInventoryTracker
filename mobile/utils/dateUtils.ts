/**
 * Date utilities that treat "YYYY-MM-DD" as a calendar date in local timezone,
 * avoiding the off-by-one day bug when using new Date(isoString) (which is UTC midnight).
 */

/**
 * Parse "YYYY-MM-DD" as a Date at local midnight. Returns null if invalid.
 */
export function parseLocalDate(isoDateString: string | null | undefined): Date | null {
  if (!isoDateString || typeof isoDateString !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDateString.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const year = Number(y);
  const month = Number(m) - 1;
  const day = Number(d);
  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }
  return date;
}

/**
 * Format a Date as "YYYY-MM-DD" using the local calendar date (not UTC).
 */
export function toISODateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Format an ISO date string for display (e.g. "1/10/2026") using local calendar date.
 */
export function formatLocalDateString(isoDateString: string | null | undefined): string {
  const d = parseLocalDate(isoDateString);
  return d ? d.toLocaleDateString() : "";
}
