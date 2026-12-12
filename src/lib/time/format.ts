/**
 * Parses a 24-hour clock string (`H:MM` or `HH:MM`) into hours and minutes.
 * Returns `null` when the string is malformed or out of bounds.
 */
export function parseClockHHMM(
  hhmm: string,
): { hours: number; minutes: number } | null {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return { hours, minutes };
}

/**
 * Formats a `Date` as 24-hour `HH:MM` (using the browser's local timezone by default).
 */
export function formatClockHHMM(date: Date, timeZone?: string): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
  });
  return formatter.format(date);
}

/**
 * Formats a `Date` with short weekday and 24-hour clock time (e.g. `Thu, 10:00` or `Kam, 10.00`).
 * Used for weekly reset labels, Smart Paste previews, and toast confirmations.
 */
export function formatWeekdayClock(
  date: Date,
  locale: "en" | "id" = "en",
): string {
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Formats a sync timestamp concisely: `HH:MM` when on the same local calendar day
 * as `now`, or short weekday + clock (`Thu, 10:00` / `Kam, 10.00`) for earlier days.
 */
export function formatSyncTimestamp(
  date: Date,
  now: Date = new Date(),
  locale: "en" | "id" = "en",
): string {
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  return isSameDay ? formatClockHHMM(date) : formatWeekdayClock(date, locale);
}

/**
 * Formats a remaining duration in milliseconds into zero-padded `HH:MM:SS`.
 */
export function formatCountdown(remainingMs: number): string {
  const safeSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
}

/**
 * Formats a minute total into a compact localized string (e.g. `2d 4h 15m` / `2hr 4j 15m`).
 */
export function formatDurationShort(
  totalMinutes: number,
  locale: "en" | "id" = "en",
): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const days = Math.floor(safeMinutes / 1440);
  const hours = Math.floor((safeMinutes % 1440) / 60);
  const minutes = safeMinutes % 60;

  const dUnit = locale === "id" ? "hr" : "d";
  const hUnit = locale === "id" ? "j" : "h";
  const mUnit = "m";

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}${dUnit}`);
  if (hours > 0) parts.push(`${hours}${hUnit}`);
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}${mUnit}`);
  return parts.join(" ");
}

/**
 * Formats a `Date` in the browser's local timezone as `YYYY-MM-DDTHH:MM`
 * for native `<input type="datetime-local">` controls.
 */
export function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
