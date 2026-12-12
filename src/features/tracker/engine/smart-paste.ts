export type ParsedResetScope = "short" | "weekly";

export interface ParsedResetInput {
  resetsAt: Date;
  targetScope: ParsedResetScope;
  suggestHitLimit: boolean;
  matchedText: string;
}

const MAX_PASTE_LENGTH = 500;
const MS_PER_MINUTE = 60 * 1000;

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  min: 0,
  minggu: 0,
  mon: 1,
  monday: 1,
  sen: 1,
  senin: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  sel: 2,
  selasa: 2,
  wed: 3,
  wednesday: 3,
  rab: 3,
  rabu: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  kam: 4,
  kamis: 4,
  fri: 5,
  friday: 5,
  jum: 5,
  jumat: 5,
  sat: 6,
  saturday: 6,
  sab: 6,
  sabtu: 6,
};

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  januari: 0,
  feb: 1,
  february: 1,
  februari: 1,
  mar: 2,
  march: 2,
  maret: 2,
  apr: 3,
  april: 3,
  may: 4,
  mei: 4,
  jun: 5,
  june: 5,
  juni: 5,
  jul: 6,
  july: 6,
  juli: 6,
  aug: 7,
  august: 7,
  agu: 7,
  agustus: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  okt: 9,
  oktober: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
  des: 11,
  desember: 11,
};

const HIT_LIMIT_HINT_REGEX =
  /\b(?:reached\s+your\s+limit|limit\s+reached|hit\s+limit|usage\s+limit|rate\s+limit|cooldown|kena\s+limit|batas\s+tercapai)\b/i;

function resolveHour24(
  rawHour: number,
  meridiem?: string,
): number | null {
  if (!Number.isInteger(rawHour)) return null;
  if (meridiem) {
    if (rawHour < 1 || rawHour > 12) return null;
    const upper = meridiem.toUpperCase();
    if (upper === "AM") return rawHour === 12 ? 0 : rawHour;
    return rawHour === 12 ? 12 : rawHour + 12;
  }
  if (rawHour < 0 || rawHour > 23) return null;
  return rawHour;
}

/**
 * Parses natural-language reset messages pasted from AI apps (EN & ID) into a concrete Date.
 *
 * Precedence order avoids partial mis-parses:
 * 1. Weekday + clock time (e.g. `Resets Thu 10:00 AM`) -> `weekly`
 * 2. Relative duration (e.g. `3d 4h`, `2h 15m`, `45 min`) -> `weekly` if >= 24h else `short`
 * 3. Clock time only (e.g. `Resets at 4:00 PM`, `Reset jam 16:00`) -> `short`
 *
 * Input length is capped at 500 characters to guard against ReDoS on untrusted pastes.
 */
export function parsePlatformResetText(
  rawText: string,
  now: Date,
): ParsedResetInput | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.length > MAX_PASTE_LENGTH) return null;

  const suggestHitLimit = HIT_LIMIT_HINT_REGEX.test(trimmed);

  // 0a. Explicit calendar date + optional clock (e.g. "Dec 15 07:00", "15 Des 14.30", "Dec 15, 7:00 AM")
  const monthNamesPattern =
    "jan(?:uary|uari)?|feb(?:ruary|ruari)?|mar(?:ch|et)?|apr(?:il)?|may|mei|jun(?:e|i)?|jul(?:y|i)?|aug(?:ust)?|agu(?:stus)?|sept?(?:ember)?|oct(?:ober)?|okt(?:ober)?|nov(?:ember)?|dec(?:ember)?|des(?:ember)?";
  const dayFirstRegex = new RegExp(
    `\\b(\\d{1,2})\\s+(${monthNamesPattern})(?:,?\\s*(20\\d{2}))?(?:(?:,?\\s*(?:at|jam)?)\\s+(\\d{1,2})(?:[:.](\\d{2}))?\\s*(AM|PM)?)?\\b`,
    "i",
  );
  // Negative lookahead (?![:.]\\d) stops clock times like "Des 14.30" from matching day=14.
  const monthFirstRegex = new RegExp(
    `\\b(${monthNamesPattern})\\s+(\\d{1,2})(?![:.]\\d)(?:,?\\s*(20\\d{2}))?(?:(?:,?\\s*(?:at|jam)?)\\s+(\\d{1,2})(?:[:.](\\d{2}))?\\s*(AM|PM)?)?\\b`,
    "i",
  );
  const dayFirstMatch = trimmed.match(dayFirstRegex);
  const monthFirstMatch = dayFirstMatch ? null : trimmed.match(monthFirstRegex);
  const calMatch = dayFirstMatch ?? monthFirstMatch;
  if (calMatch) {
    const monthKey = (monthFirstMatch ? calMatch[1] : calMatch[2]).toLowerCase();
    const dayNum = Number(monthFirstMatch ? calMatch[2] : calMatch[1]);
    const yearNum = calMatch[3] ? Number(calMatch[3]) : null;
    const monthIdx = MONTH_MAP[monthKey];
    const hasClock = Boolean(calMatch[4]);
    const hour24 = hasClock
      ? resolveHour24(Number(calMatch[4]), calMatch[6])
      : 0;
    const minute = calMatch[5] ? Number(calMatch[5]) : 0;

    if (
      monthIdx !== undefined &&
      dayNum >= 1 &&
      dayNum <= 31 &&
      hour24 !== null &&
      minute >= 0 &&
      minute <= 59
    ) {
      const targetYear = yearNum ?? now.getFullYear();
      const candidate = new Date(targetYear, monthIdx, dayNum, hour24, minute, 0, 0);
      if (
        candidate.getMonth() === monthIdx &&
        candidate.getDate() === dayNum
      ) {
        if (!yearNum && candidate.getTime() <= now.getTime()) {
          candidate.setFullYear(targetYear + 1);
        }
        return {
          resetsAt: candidate,
          targetScope: "weekly",
          suggestHitLimit,
          matchedText: calMatch[0].trim(),
        };
      }
    }
  }

  // 0b. Explicit "tomorrow" / "besok" + clock (e.g. "Besok 07:00", "Tomorrow 7:00 AM")
  const tomorrowMatch = trimmed.match(
    /\b(tomorrow|besok)\b(?:\s+at|\s+jam)?\s+(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?\b/i,
  );
  if (tomorrowMatch) {
    const hour24 = resolveHour24(Number(tomorrowMatch[2]), tomorrowMatch[4]);
    const minute = tomorrowMatch[3] ? Number(tomorrowMatch[3]) : 0;
    if (hour24 !== null && minute >= 0 && minute <= 59) {
      const candidate = new Date(now.getTime());
      candidate.setDate(candidate.getDate() + 1);
      candidate.setHours(hour24, minute, 0, 0);
      return {
        resetsAt: candidate,
        targetScope:
          candidate.getTime() - now.getTime() >= 24 * 60 * MS_PER_MINUTE
            ? "weekly"
            : "short",
        suggestHitLimit,
        matchedText: tomorrowMatch[0].trim(),
      };
    }
  }

  // 1. Weekday + clock time (e.g. "Resets Thu 10:00 AM", "Reset Kam 14:00")
  const weekdayMatch = trimmed.match(
    /\b(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|minggu|senin|selasa|rabu|kamis|jumat|sabtu|sen|sel|rab|kam|jum|sab)\b(?:\s+at|\s+jam)?\s+(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?\b/i,
  );
  if (weekdayMatch) {
    const dayKey = weekdayMatch[1].toLowerCase();
    const targetDay = WEEKDAY_MAP[dayKey];
    const hour24 = resolveHour24(Number(weekdayMatch[2]), weekdayMatch[4]);
    const minute = weekdayMatch[3] ? Number(weekdayMatch[3]) : 0;

    if (targetDay !== undefined && hour24 !== null && minute >= 0 && minute <= 59) {
      const candidate = new Date(now.getTime());
      const dayDiff = (targetDay - now.getDay() + 7) % 7;
      candidate.setDate(candidate.getDate() + dayDiff);
      candidate.setHours(hour24, minute, 0, 0);

      if (candidate.getTime() <= now.getTime()) {
        candidate.setDate(candidate.getDate() + 7);
      }

      return {
        resetsAt: candidate,
        targetScope: "weekly",
        suggestHitLimit,
        matchedText: weekdayMatch[0],
      };
    }
  }

  // 2. Relative duration (e.g. "3d 4h", "2 hr 14 min", "2h 15m", "45 min", "2j 15m")
  const dayMatch = trimmed.match(/\b(\d+)\s*(?:d|day|days|hari)\b/i);
  const hourMatch = trimmed.match(/\b(\d+)\s*(?:h|hr|hrs|hour|hours|j|jam)\b/i);
  const minMatch = trimmed.match(/\b(\d+)\s*(?:m|min|mins|minute|minutes|mnt|menit)\b/i);
  if (dayMatch || hourMatch || minMatch) {
    const days = dayMatch ? Number(dayMatch[1]) : 0;
    const hours = hourMatch ? Number(hourMatch[1]) : 0;
    const minutes = minMatch ? Number(minMatch[1]) : 0;
    const totalMinutes = days * 1440 + hours * 60 + minutes;

    if (totalMinutes > 0 && totalMinutes <= 30 * 1440) {
      const resetsAt = new Date(now.getTime() + totalMinutes * MS_PER_MINUTE);
      const targetScope: ParsedResetScope =
        days > 0 || totalMinutes >= 1440 ? "weekly" : "short";
      const matchedText = [dayMatch?.[0], hourMatch?.[0], minMatch?.[0]]
        .filter(Boolean)
        .join(" ");

      return {
        resetsAt,
        targetScope,
        suggestHitLimit,
        matchedText,
      };
    }
  }

  // 3. Clock time (12h with AM/PM or 24h HH:MM / HH.MM, e.g. "Resets at 4:00 PM", "Reset jam 16.00")
  const clockMatch = trimmed.match(
    /\b(\d{1,2})[:.](\d{2})\s*(AM|PM)?\b|\b(\d{1,2})\s*(AM|PM)\b/i,
  );
  if (clockMatch) {
    const rawHour = clockMatch[1] ? Number(clockMatch[1]) : Number(clockMatch[4]);
    const minute = clockMatch[2] ? Number(clockMatch[2]) : 0;
    const meridiem = clockMatch[3] || clockMatch[5];
    const hour24 = resolveHour24(rawHour, meridiem);

    if (hour24 !== null && minute >= 0 && minute <= 59) {
      const candidate = new Date(now.getTime());
      candidate.setHours(hour24, minute, 0, 0);
      if (candidate.getTime() <= now.getTime()) {
        candidate.setDate(candidate.getDate() + 1);
      }

      return {
        resetsAt: candidate,
        targetScope: "short",
        suggestHitLimit,
        matchedText: clockMatch[0].trim(),
      };
    }
  }

  return null;
}
