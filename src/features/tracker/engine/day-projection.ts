import type {
  AccountConfig,
  GlobalResetEvent,
  UserPreferences,
} from "@/features/accounts/types";
import { parseClockHHMM } from "@/lib/time/format";
import {
  computeResetTime,
  computeSafePingWindow,
  type SafePingWindow,
} from "./window-calc";

import { deriveAccountAvailability } from "./account-availability";

const MS_PER_MINUTE = 60 * 1000;
const MAX_PROJECTION_SLOTS = 6;

export type DaySlotState =
  | "completed"
  | "active"
  | "hit-limit"
  | "projected"
  | "after-sleep";

export interface DayProjectionSlot {
  index: number;
  startedAt: Date;
  resetsAt: Date;
  state: DaySlotState;
  safePingWindow: SafePingWindow | null;
}

export interface DriftSummary {
  driftMinutes: number;
  isDrifted: boolean;
  previousResetAt: Date | null;
  sessionsBeforeSleep: number;
  hasAfterSleepOverflow: boolean;
  recoversTomorrowMorning: boolean;
}

const MAX_DRIFT_MINUTES = 6 * 60; // Gaps >= 6h are normal breaks, not schedule drift.

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export interface DayChainProjection {
  weeklyBlock?: { unlockAt: Date | null };
  slots: DayProjectionSlot[];
  sleepCutoff: Date;
  bufferMinutes: 0 | 15 | 30;
  drift: DriftSummary;
}

/**
 * Resolves the active bedtime cutoff relative to `anchorNow`, handling both
 * standard daytime schedules and night-owl schedules whose bedtime crosses midnight.
 */
function buildSleepCutoff(prefs: UserPreferences, anchorNow: Date): Date {
  const wake = parseClockHHMM(prefs.wakeTime) ?? { hours: 6, minutes: 0 };
  const sleep = parseClockHHMM(prefs.sleepTime) ?? { hours: 23, minutes: 0 };

  const wakeMinutes = wake.hours * 60 + wake.minutes;
  const sleepMinutes = sleep.hours * 60 + sleep.minutes;

  const cutoff = new Date(anchorNow.getTime());
  cutoff.setHours(sleep.hours, sleep.minutes, 0, 0);

  // Night-owl schedule: sleepTime is past midnight (e.g. wake 06:00, sleep 01:30).
  if (sleepMinutes <= wakeMinutes) {
    const nowMinutes = anchorNow.getHours() * 60 + anchorNow.getMinutes();
    if (nowMinutes >= wakeMinutes) {
      cutoff.setDate(cutoff.getDate() + 1);
    }
  } else if (cutoff.getTime() < anchorNow.getTime() - 6 * 60 * MS_PER_MINUTE) {
    // If the user opens the app after midnight before wakeTime, project for the upcoming day.
    cutoff.setDate(cutoff.getDate() + 1);
  }

  return cutoff;
}

/**
 * Projects an account's remaining quota-reset slots for the day up to the user's bedtime.
 *
 * Includes already-completed slots, the current running slot (if any), and auto-reflowed
 * future slots. Schedule drift is only flagged when following a completed session by >= 15m
 * so minor start-time adjustments never create noisy warnings.
 */
export function projectDayResetChain(
  account: AccountConfig,
  prefs: UserPreferences,
  now: Date,
  globalResets?: readonly GlobalResetEvent[],
): DayChainProjection {
  const sleepCutoff = buildSleepCutoff(prefs, now);
  const bufferMs = prefs.sessionBufferMinutes * MS_PER_MINUTE;
  const slots: DayProjectionSlot[] = [];

  // 1. Add already completed slots from the same local calendar day only.
  const sameDayCompletedSlots: DayProjectionSlot[] = [];
  for (const completed of account.state.short.todayCompletedSlots) {
    const s = new Date(completed.startedAt);
    const e = new Date(completed.endedAt);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) continue;
    if (!isSameLocalDay(e, now)) continue;
    const slot: DayProjectionSlot = {
      index: slots.length + 1,
      startedAt: s,
      resetsAt: e,
      state: "completed",
      safePingWindow: computeSafePingWindow(s, account.shortRule),
    };
    slots.push(slot);
    sameDayCompletedSlots.push(slot);
  }

  // 2. Add currently active / hit-limit / reset-soon slot if running.
  const { shortDerived: derived, weeklyBlocked, effectiveUnlockAt } =
    deriveAccountAvailability(account, globalResets, now);

  let cursorStart: Date;
  if (weeklyBlocked) {
    // An unknown weekly unlock must not generate speculative sessions.
    cursorStart = effectiveUnlockAt ?? sleepCutoff;
  } else if (derived.status !== "READY" && derived.startedAt && derived.resetsAt) {
    slots.push({
      index: slots.length + 1,
      startedAt: derived.startedAt,
      resetsAt: derived.resetsAt,
      state: derived.status === "HIT_LIMIT" ? "hit-limit" : "active",
      safePingWindow: computeSafePingWindow(
        derived.startedAt,
        account.shortRule,
      ),
    });
    cursorStart = new Date(derived.resetsAt.getTime() + bufferMs);
  } else {
    cursorStart = new Date(now.getTime());
  }

  // 3. Project remaining slots for the day with auto-reflow & buffer.
  while (slots.length < MAX_PROJECTION_SLOTS && (!weeklyBlocked || cursorStart < sleepCutoff)) {
    const slotStart = new Date(cursorStart.getTime());
    const slotEnd = computeResetTime(slotStart, account.shortRule);
    const exceedsSleep = slotEnd.getTime() > sleepCutoff.getTime();

    slots.push({
      index: slots.length + 1,
      startedAt: slotStart,
      resetsAt: slotEnd,
      state: exceedsSleep ? "after-sleep" : "projected",
      safePingWindow: computeSafePingWindow(slotStart, account.shortRule),
    });

    if (exceedsSleep) {
      break;
    }

    cursorStart = new Date(slotEnd.getTime() + bufferMs);
  }

  // 4. Compute schedule drift summary only when following a same-day completed session.
  let driftMinutes = 0;
  let previousResetAt: Date | null = null;
  if (
    sameDayCompletedSlots.length > 0 &&
    account.state.short.plannedStartAt &&
    derived.startedAt
  ) {
    const planned = new Date(account.state.short.plannedStartAt);
    if (!Number.isNaN(planned.getTime()) && isSameLocalDay(planned, now)) {
      previousResetAt = planned;
      driftMinutes = Math.max(
        0,
        Math.round(
          (derived.startedAt.getTime() - planned.getTime()) / MS_PER_MINUTE,
        ),
      );
    }
  }

  const sessionsBeforeSleep = slots.filter(
    (slot) => slot.state !== "after-sleep",
  ).length;
  const hasAfterSleepOverflow = slots.some(
    (slot) => slot.state === "after-sleep",
  );

  return {
    slots,
    weeklyBlock: weeklyBlocked ? { unlockAt: effectiveUnlockAt } : undefined,
    sleepCutoff,
    bufferMinutes: prefs.sessionBufferMinutes,
    drift: {
      driftMinutes,
      isDrifted: driftMinutes >= 15 && driftMinutes < MAX_DRIFT_MINUTES,
      previousResetAt,
      sessionsBeforeSleep,
      hasAfterSleepOverflow,
      recoversTomorrowMorning: !weeklyBlocked && account.shortRule.triggerMode === "triggered",
    },
  };
}
