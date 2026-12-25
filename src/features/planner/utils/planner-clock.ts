import type { Locale } from "@/lib/i18n";
import { formatClockHHMM } from "@/lib/time/format";

const MS_PER_MINUTE = 60_000;
const DEFAULT_MINUTE_CUSHION_MS = 50;

const planDateTimeFormatters = new Map<Locale, Intl.DateTimeFormat>();
const planDayFormatters = new Map<string, Intl.DateTimeFormat>();

function getPlanDateTimeFormatter(locale: Locale): Intl.DateTimeFormat {
  const cached = planDateTimeFormatters.get(locale);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: "h23",
  });
  planDateTimeFormatters.set(locale, formatter);
  return formatter;
}

function getPlanDayFormatter(locale: Locale, includeYear: boolean): Intl.DateTimeFormat {
  const key = `${locale}:${includeYear ? "y" : "n"}`;
  const cached = planDayFormatters.get(key);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" } : {}),
  });
  planDayFormatters.set(key, formatter);
  return formatter;
}

/**
 * Computes milliseconds until the next wall-clock minute boundary plus a small
 * positive cushion so browser timers firing slightly early never double-tick.
 */
export function msUntilNextMinute(
  nowMs: number,
  cushionMs = DEFAULT_MINUTE_CUSHION_MS,
): number {
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    return MS_PER_MINUTE;
  }
  const safeCushion = Number.isFinite(cushionMs) && cushionMs >= 0 ? cushionMs : 0;
  const elapsedInMinute = nowMs % MS_PER_MINUTE;
  return MS_PER_MINUTE - elapsedInMinute + safeCushion;
}

/**
 * Formats a saved Say Hi plan work-start timestamp using a cached locale formatter.
 */
export function formatPlanDateTime(date: Date, locale: Locale): string {
  return getPlanDateTimeFormatter(locale).format(date);
}

/**
 * Formats a planner action or reset timestamp, prefixing a localized short date when
 * the timestamp falls on a different local calendar day than `now`.
 */
export function formatPlanClock(date: Date, now: Date, locale: Locale): string {
  const seconds = date.getSeconds();
  const clock =
    formatClockHHMM(date) + (seconds ? `:${String(seconds).padStart(2, "0")}` : "");

  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) return clock;

  const includeYear = date.getFullYear() !== now.getFullYear();
  return `${getPlanDayFormatter(locale, includeYear).format(date)} · ${clock}`;
}
