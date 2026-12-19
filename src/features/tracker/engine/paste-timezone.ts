const MS_PER_MINUTE = 60 * 1000;

const TIMEZONE_OFFSETS_MIN: Record<string, number> = {
  UTC: 0,
  GMT: 0,
  WIB: 420,
  WITA: 480,
  WIT: 540,
  SGT: 480,
  JST: 540,
  KST: 540,
  IST: 330,
  CET: 60,
  CEST: 120,
  BST: 60,
  EST: -300,
  EDT: -240,
  CST: -360,
  CDT: -300,
  MST: -420,
  MDT: -360,
  PST: -480,
  PDT: -420,
};

const NUMERIC_OFFSET_REGEX =
  /^\s*\(?\s*(?:UTC|GMT)\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?\s*\)?(?=$|[\s,.;)!?])/i;

const NAMED_TZ_REGEX =
  /^\s*\(?\s*(UTC|GMT|WIB|WITA|WIT|SGT|JST|KST|IST|CEST|CET|BST|EST|EDT|CST|CDT|MST|MDT|PST|PDT)\s*\)?(?=$|[\s,.;)!?])/i;

export interface ParsedTimezoneSuffix {
  offsetMinutes: number;
  matchedText: string;
}

/**
 * Extracts an explicit trailing timezone suffix (e.g. `UTC`, `PST`, `WIB`, `UTC+7`,
 * `GMT-05:00`) immediately following a parsed clock/date token.
 */
export function extractTrailingTimezone(
  trailingText: string,
): ParsedTimezoneSuffix | null {
  if (!trailingText) return null;

  const numericMatch = trailingText.match(NUMERIC_OFFSET_REGEX);
  if (numericMatch) {
    const sign = numericMatch[1] === "-" ? -1 : 1;
    const hours = Number(numericMatch[2]);
    const minutes = numericMatch[3] ? Number(numericMatch[3]) : 0;
    if (hours <= 14 && minutes <= 59) {
      return {
        offsetMinutes: sign * (hours * 60 + minutes),
        matchedText: numericMatch[0].trim(),
      };
    }
  }

  const namedMatch = trailingText.match(NAMED_TZ_REGEX);
  if (namedMatch) {
    const key = namedMatch[1].toUpperCase();
    const offset = TIMEZONE_OFFSETS_MIN[key];
    if (offset !== undefined) {
      return {
        offsetMinutes: offset,
        matchedText: namedMatch[0].trim(),
      };
    }
  }

  return null;
}

/**
 * Returns the calendar date components and weekday (`0..6`) for `now` in either
 * the browser's local timezone (`tzOffsetMinutes === null`) or a fixed UTC offset.
 */
export function getCalendarNowInZone(
  now: Date,
  tzOffsetMinutes: number | null,
): { year: number; monthIdx: number; day: number; weekday: number } {
  if (tzOffsetMinutes === null) {
    return {
      year: now.getFullYear(),
      monthIdx: now.getMonth(),
      day: now.getDate(),
      weekday: now.getDay(),
    };
  }
  const shifted = new Date(now.getTime() + tzOffsetMinutes * MS_PER_MINUTE);
  return {
    year: shifted.getUTCFullYear(),
    monthIdx: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

/**
 * Constructs a `Date` for a wall-clock date/time in either local time or a fixed
 * UTC offset. Returns `null` when the date rolls over (e.g. Feb 31).
 */
export function buildDateInZone(
  parts: {
    year: number;
    monthIdx: number;
    day: number;
    hour24: number;
    minute: number;
  },
  tzOffsetMinutes: number | null,
): Date | null {
  const { year, monthIdx, day, hour24, minute } = parts;
  if (tzOffsetMinutes === null) {
    const local = new Date(year, monthIdx, day, hour24, minute, 0, 0);
    if (local.getMonth() !== monthIdx || local.getDate() !== day) return null;
    return local;
  }

  const utcWall = new Date(Date.UTC(year, monthIdx, day, hour24, minute, 0, 0));
  if (utcWall.getUTCMonth() !== monthIdx || utcWall.getUTCDate() !== day) {
    return null;
  }
  return new Date(utcWall.getTime() - tzOffsetMinutes * MS_PER_MINUTE);
}

/**
 * Constructs a `Date` for `dayOffset` calendar days from `now` at `hour24:minute`
 * in the target timezone (or local time when `tzOffsetMinutes === null`).
 */
export function buildRelativeDayDateInZone(
  now: Date,
  dayOffset: number,
  hour24: number,
  minute: number,
  tzOffsetMinutes: number | null,
): Date {
  if (tzOffsetMinutes === null) {
    const candidate = new Date(now.getTime());
    candidate.setDate(candidate.getDate() + dayOffset);
    candidate.setHours(hour24, minute, 0, 0);
    return candidate;
  }

  const cal = getCalendarNowInZone(now, tzOffsetMinutes);
  const utcWallMs = Date.UTC(
    cal.year,
    cal.monthIdx,
    cal.day + dayOffset,
    hour24,
    minute,
    0,
    0,
  );
  return new Date(utcWallMs - tzOffsetMinutes * MS_PER_MINUTE);
}
