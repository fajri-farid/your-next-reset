export interface CalendarReminderInput {
  /** Short event title shown in Google Calendar / Apple Calendar (max 120 chars). */
  title: string;
  /** Optional event description (max 500 chars). */
  description?: string;
  /** Exact start timestamp of the reminder event. */
  startAt: Date;
  /** Event duration in minutes (clamped to `[5, 120]`, defaults to `15`). */
  durationMinutes?: number;
  /** Alarm offsets in minutes before `startAt` for `.ics` (`[10, 1, 0]` by default). */
  alarmOffsetsMinutes?: number[];
  /** Optional stable UID prefix for `.ics` deduplication. */
  uidSeed?: string;
}

const MS_PER_MINUTE = 60 * 1000;

/** Formats a `Date` into basic UTC `YYYYMMDDTHHMMSSZ` format required by RFC 5545 & Google Calendar. */
export function formatCalendarUtcTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/** Escapes text fields per RFC 5545 (`\`, `;`, `,`, and newlines) and strips control chars. */
function escapeIcsText(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLength)
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function clampDurationMinutes(minutes: number | undefined): number {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return 15;
  return Math.min(120, Math.max(5, Math.round(minutes)));
}

/**
 * Builds an HTTPS Google Calendar pre-filled event link (`https://calendar.google.com/calendar/render`).
 * Works across desktop and mobile without requiring any API key or OAuth login.
 */
export function buildGoogleCalendarUrl(input: CalendarReminderInput): string {
  const durationMs = clampDurationMinutes(input.durationMinutes) * MS_PER_MINUTE;
  const endAt = new Date(input.startAt.getTime() + durationMs);

  const url = new URL("https://calendar.google.com/calendar/render");
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", input.title.trim().slice(0, 120));
  url.searchParams.set(
    "dates",
    `${formatCalendarUtcTimestamp(input.startAt)}/${formatCalendarUtcTimestamp(endAt)}`,
  );
  if (input.description?.trim()) {
    url.searchParams.set("details", input.description.trim().slice(0, 500));
  }
  return url.toString();
}

const DEFAULT_ALARM_OFFSETS_MINUTES = [10, 1, 0];

function formatValarmTrigger(offsetMinutes: number): string {
  const clamped = Math.min(1440, Math.max(0, Math.round(offsetMinutes)));
  return clamped === 0 ? "PT0M" : `-PT${clamped}M`;
}

/**
 * Generates an RFC 5545 `.ics` calendar file with multiple VALARM triggers
 * (defaults to 10m before, 1m before, and at start time) so Apple Calendar and
 * Outlook fire offline-proof alerts right on schedule.
 */
export function buildIcsContent(
  input: CalendarReminderInput,
  now: Date = new Date(),
): string {
  const durationMs = clampDurationMinutes(input.durationMinutes) * MS_PER_MINUTE;
  const endAt = new Date(input.startAt.getTime() + durationMs);
  const startUtc = formatCalendarUtcTimestamp(input.startAt);
  const endUtc = formatCalendarUtcTimestamp(endAt);
  const stampUtc = formatCalendarUtcTimestamp(now);

  const safeSeed = (input.uidSeed ?? "reminder")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "reminder";
  const uid = `${safeSeed}-${startUtc}@yournextreset.local`;

  const summary = escapeIcsText(input.title, 120);
  const description = input.description
    ? escapeIcsText(input.description, 500)
    : "";

  const offsets =
    input.alarmOffsetsMinutes && input.alarmOffsetsMinutes.length > 0
      ? input.alarmOffsetsMinutes
      : DEFAULT_ALARM_OFFSETS_MINUTES;

  const alarmLines = offsets.flatMap((offset) => [
    "BEGIN:VALARM",
    `TRIGGER:${formatValarmTrigger(offset)}`,
    "ACTION:DISPLAY",
    `DESCRIPTION:${summary}`,
    "END:VALARM",
  ]);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//YourNextReset//Quota Reset Reminder//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stampUtc}`,
    `DTSTART:${startUtc}`,
    `DTEND:${endUtc}`,
    `SUMMARY:${summary}`,
    ...(description ? [`DESCRIPTION:${description}`] : []),
    ...alarmLines,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.join("\r\n")}\r\n`;
}

/** Produces a safe lowercase `.ics` filename for browser downloads. */
export function buildIcsFilename(accountLabel: string): string {
  const slug = accountLabel
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return `yournextreset-${slug || "reminder"}.ics`;
}
