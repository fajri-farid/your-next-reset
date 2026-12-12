import type {
  DerivedWindowStatus,
  ShortWindowRule,
  ShortWindowRuntime,
  WeeklyWindowRule,
  WeeklyWindowRuntime,
  WindowTriggerMode,
} from "@/features/accounts/types";

/** Threshold below which an active short window transitions to `RESET_SOON` (30m). */
export const RESET_SOON_THRESHOLD_MS = 30 * 60 * 1000;
/** Safety margin before the top of the hour for `floor-hour` ping recommendations. */
export const SAFE_PING_MARGIN_MINUTES = 5;

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WEEKLY_RESET_SOON_MS = 6 * 60 * MS_PER_MINUTE;

/** Clamps custom short-window durations to `[30m, 1440m]` (0.5h–24h). */
export function clampShortDurationMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 300;
  return Math.min(1440, Math.max(30, Math.round(minutes)));
}

/** Clamps custom weekly-window durations to `[1d, 30d]`. */
export function clampWeeklyDurationDays(days: number): number {
  if (!Number.isFinite(days)) return 7;
  return Math.min(30, Math.max(1, Math.round(days)));
}

function parseValidDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Computes when a short quota window resets based on the start time and rounding mode.
 *
 * - `floor-hour`: truncates start time to the top of the hour before adding duration (e.g. Claude).
 * - `ceil-hour`: rounds the end time up to the next whole hour if sub-hour minutes exist.
 * - `exact`: adds the exact duration to `startedAt`.
 */
export function computeResetTime(
  startedAt: Date,
  rule: ShortWindowRule,
): Date {
  const durationMs =
    clampShortDurationMinutes(rule.durationMinutes) * MS_PER_MINUTE;

  if (rule.rounding === "floor-hour") {
    const floored = new Date(startedAt.getTime());
    floored.setMinutes(0, 0, 0);
    return new Date(floored.getTime() + durationMs);
  }

  const rawEnd = new Date(startedAt.getTime() + durationMs);

  if (rule.rounding === "ceil-hour") {
    const hasSubHour =
      rawEnd.getMinutes() > 0 ||
      rawEnd.getSeconds() > 0 ||
      rawEnd.getMilliseconds() > 0;
    if (hasSubHour) {
      rawEnd.setHours(rawEnd.getHours() + 1, 0, 0, 0);
    }
    return rawEnd;
  }

  return rawEnd;
}

/** Computes when a multi-day weekly quota window resets from `startedAt`. */
export function computeWeeklyResetTime(
  startedAt: Date,
  rule: WeeklyWindowRule,
): Date {
  const days = clampWeeklyDurationDays(rule.durationDays);
  return new Date(startedAt.getTime() + days * MS_PER_DAY);
}

export interface DerivedShortWindow {
  status: DerivedWindowStatus;
  remainingMs: number;
  resetsAt: Date | null;
  startedAt: Date | null;
  progressPct: number;
}

export interface DerivedWeeklyWindow extends DerivedShortWindow {
  enabled: boolean;
}

/**
 * Shared window-state evaluator used by both short and weekly derivations.
 * Enforces honest state transitions: `triggered` windows return to `READY` when expired
 * instead of faking an auto-loop, whereas `fixed` schedules advance in O(1) steps.
 */
function evaluateWindow(params: {
  startedAtIso: string | null;
  resetsAtIso: string | null;
  hitLimitAtIso: string | null;
  durationMs: number;
  triggerMode: WindowTriggerMode;
  soonThresholdMs: number;
  now: Date;
}): DerivedShortWindow {
  const rawResetsAt = parseValidDate(params.resetsAtIso);
  if (!rawResetsAt) {
    return {
      status: "READY",
      remainingMs: 0,
      resetsAt: null,
      startedAt: null,
      progressPct: 0,
    };
  }

  const rawStartedAt = parseValidDate(params.startedAtIso);
  let effectiveResetsAt = rawResetsAt;
  let effectiveStartedAt =
    rawStartedAt ?? new Date(rawResetsAt.getTime() - params.durationMs);
  let isHitLimit = Boolean(parseValidDate(params.hitLimitAtIso));

  if (params.now.getTime() >= rawResetsAt.getTime()) {
    if (params.triggerMode === "triggered") {
      return {
        status: "READY",
        remainingMs: 0,
        resetsAt: null,
        startedAt: null,
        progressPct: 0,
      };
    }

    const elapsedPastReset = params.now.getTime() - rawResetsAt.getTime();
    const steps = Math.floor(elapsedPastReset / params.durationMs) + 1;
    effectiveResetsAt = new Date(
      rawResetsAt.getTime() + steps * params.durationMs,
    );
    effectiveStartedAt = new Date(
      effectiveResetsAt.getTime() - params.durationMs,
    );
    // A recent check-in may belong to a newer fixed cycle.
    const hitAt = parseValidDate(params.hitLimitAtIso);
    isHitLimit = hitAt !== null && hitAt >= effectiveStartedAt;
  }

  const remainingMs = Math.max(
    0,
    effectiveResetsAt.getTime() - params.now.getTime(),
  );
  const totalWindowMs = Math.max(
    MS_PER_MINUTE,
    effectiveResetsAt.getTime() - effectiveStartedAt.getTime(),
  );
  const elapsedMs = Math.max(0, totalWindowMs - remainingMs);
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((elapsedMs / totalWindowMs) * 100)),
  );

  let status: DerivedWindowStatus = "ACTIVE";
  if (isHitLimit) {
    status = "HIT_LIMIT";
  } else if (remainingMs <= params.soonThresholdMs) {
    status = "RESET_SOON";
  }

  return {
    status,
    remainingMs,
    resetsAt: effectiveResetsAt,
    startedAt: effectiveStartedAt,
    progressPct,
  };
}

/** Derives the live status, countdown, and progress of an account's short quota window. */
export function deriveShortWindowStatus(
  runtime: ShortWindowRuntime,
  rule: ShortWindowRule,
  now: Date,
): DerivedShortWindow {
  return evaluateWindow({
    startedAtIso: runtime.startedAt,
    resetsAtIso: runtime.resetsAt,
    hitLimitAtIso: runtime.hitLimitAt,
    durationMs: clampShortDurationMinutes(rule.durationMinutes) * MS_PER_MINUTE,
    triggerMode: rule.triggerMode,
    soonThresholdMs: RESET_SOON_THRESHOLD_MS,
    now,
  });
}

/** Derives the live status, countdown, and progress of an account's weekly quota window. */
export function deriveWeeklyWindowStatus(
  runtime: WeeklyWindowRuntime,
  rule: WeeklyWindowRule,
  now: Date,
): DerivedWeeklyWindow {
  if (!rule.enabled) {
    return {
      enabled: false,
      status: "READY",
      remainingMs: 0,
      resetsAt: null,
      startedAt: null,
      progressPct: 0,
    };
  }

  return {
    enabled: true,
    ...evaluateWindow({
      startedAtIso: runtime.startedAt,
      resetsAtIso: runtime.resetsAt,
      hitLimitAtIso: runtime.hitLimitAt,
      durationMs: clampWeeklyDurationDays(rule.durationDays) * MS_PER_DAY,
      triggerMode: rule.triggerMode,
      soonThresholdMs: WEEKLY_RESET_SOON_MS,
      now,
    }),
  };
}

export interface SafePingWindow {
  windowStart: Date;
  windowEnd: Date;
  resetsAt: Date;
}

/**
 * Calculates the safe ping window for `floor-hour` rules so a user can trigger
 * a quota window without accidentally crossing into the next hour boundary.
 */
export function computeSafePingWindow(
  anchorTime: Date,
  rule: ShortWindowRule,
): SafePingWindow | null {
  if (rule.rounding !== "floor-hour") {
    return null;
  }

  const windowStart = new Date(anchorTime.getTime());
  windowStart.setMinutes(0, 0, 0);

  const windowEnd = new Date(
    windowStart.getTime() + (60 - SAFE_PING_MARGIN_MINUTES) * MS_PER_MINUTE,
  );
  const resetsAt = computeResetTime(windowStart, rule);

  return {
    windowStart,
    windowEnd,
    resetsAt,
  };
}
