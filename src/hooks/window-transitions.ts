import type { AccountConfig, AppStateV1 } from "@/features/accounts/types";
import { clampRemainingPct } from "@/features/tracker/engine/quota-remaining";
import {
  computeResetTime,
  computeWeeklyResetTime,
  deriveShortWindowStatus,
  deriveWeeklyWindowStatus,
} from "@/features/tracker/engine/window-calc";

/** Return metadata when starting or updating a short quota window. */
export interface StartWindowResult {
  resetsAt: Date;
  weeklySynced: boolean;
}

function maybeSyncWeeklyWindow(
  account: AccountConfig,
  anchorStart: Date,
  shouldSync: boolean,
  now: Date,
) {
  if (!shouldSync || !account.weeklyRule.enabled) {
    return { weekly: account.state.weekly, weeklySynced: false };
  }

  const weeklyDerived = deriveWeeklyWindowStatus(
    account.state.weekly,
    account.weeklyRule,
    now,
  );
  if (weeklyDerived.status !== "READY") {
    return { weekly: account.state.weekly, weeklySynced: false };
  }

  // Preserve standalone 7d `% left` if no prior weekly cycle had expired; clear if an old cycle ended.
  const preservedQuota =
    account.state.weekly.resetsAt === null ||
    (account.state.weekly.quota &&
      Date.parse(account.state.weekly.quota.updatedAt) >= Date.parse(account.state.weekly.resetsAt))
      ? account.state.weekly.quota
      : undefined;

  return {
    weekly: {
      startedAt: anchorStart.toISOString(),
      resetsAt: computeWeeklyResetTime(anchorStart, account.weeklyRule).toISOString(),
      hitLimitAt: preservedQuota?.remainingPct === 0 ? preservedQuota.updatedAt : null,
      ...(preservedQuota ? { quota: preservedQuota } : {}),
    },
    weeklySynced: true,
  };
}

/**
 * Starts (or adjusts) an account's short window, archiving a previously completed
 * slot when transitioning from `READY`, and auto-syncing the 7-day window if enabled.
 */
export function startShortWindowState(
  prev: AppStateV1,
  accountId: string,
  startedAt: Date,
  options: {
    syncWeekly?: boolean;
    markHitLimit?: boolean;
    remainingPct?: number | null;
    now?: Date;
  } = {},
): { next: AppStateV1; result: StartWindowResult | null } {
  const now = options.now ?? new Date();
  let result: StartWindowResult | null = null;

  const accounts = prev.accounts.map((acc) => {
    if (acc.id !== accountId) return acc;

    const resetsAt = computeResetTime(startedAt, acc.shortRule);
    const prevDerived = deriveShortWindowStatus(
      acc.state.short,
      acc.shortRule,
      now,
    );
    // Keep only slots that ended on the current local calendar day.
    const completedSlots = acc.state.short.todayCompletedSlots.filter((slot) => {
      const ended = new Date(slot.endedAt);
      return (
        !Number.isNaN(ended.getTime()) &&
        ended.getFullYear() === now.getFullYear() &&
        ended.getMonth() === now.getMonth() &&
        ended.getDate() === now.getDate()
      );
    });
    if (
      acc.state.short.startedAt &&
      acc.state.short.resetsAt &&
      prevDerived.status === "READY"
    ) {
      const prevEnded = new Date(acc.state.short.resetsAt);
      if (
        !Number.isNaN(prevEnded.getTime()) &&
        prevEnded.getFullYear() === now.getFullYear() &&
        prevEnded.getMonth() === now.getMonth() &&
        prevEnded.getDate() === now.getDate()
      ) {
        completedSlots.push({
          startedAt: acc.state.short.startedAt,
          endedAt: acc.state.short.resetsAt,
          hitLimitAt: acc.state.short.hitLimitAt,
        });
      }
    }

    const shouldSyncWeekly =
      options.syncWeekly ?? prev.preferences.autoSyncWeeklyOnShortStart;
    const { weekly, weeklySynced } = maybeSyncWeeklyWindow(
      acc,
      startedAt,
      shouldSyncWeekly,
      now,
    );

    const plannedStartAt =
      completedSlots.length > 0
        ? completedSlots[completedSlots.length - 1].endedAt
        : null;

    result = { resetsAt, weeklySynced };

    const effectiveHitLimit = Boolean(
      options.markHitLimit || options.remainingPct === 0,
    );
    const nextShortQuota = effectiveHitLimit
      ? { remainingPct: 0, updatedAt: now.toISOString() }
      : typeof options.remainingPct === "number"
        ? {
            remainingPct: clampRemainingPct(options.remainingPct),
            updatedAt: now.toISOString(),
          }
        : undefined;

    return {
      ...acc,
      state: {
        short: {
          startedAt: startedAt.toISOString(),
          resetsAt: resetsAt.toISOString(),
          hitLimitAt: effectiveHitLimit ? now.toISOString() : null,
          plannedStartAt,
          todayCompletedSlots: completedSlots.slice(-8),
          ...(nextShortQuota ? { quota: nextShortQuota } : {}),
        },
        weekly,
      },
    };
  });

  return {
    result,
    next: { ...prev, selectedAccountId: accountId, accounts },
  };
}

/** Applies a concrete reset timestamp (from Smart Paste or direct weekly datetime input). */
export function applyPlatformResetState(
  prev: AppStateV1,
  accountId: string,
  resetsAt: Date,
  options: {
    scope?: "short" | "weekly";
    markHitLimit?: boolean;
    syncWeekly?: boolean;
    remainingPct?: number | null;
    now?: Date;
  } = {},
): AppStateV1 {
  const now = options.now ?? new Date();
  const scope = options.scope ?? "short";
  const nowIso = now.toISOString();

  return {
    ...prev,
    selectedAccountId: accountId,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;

      if (scope === "weekly") {
        const started = new Date(
          resetsAt.getTime() - acc.weeklyRule.durationDays * 86400 * 1000,
        );
        const effectiveWeeklyLimit = Boolean(
          options.markHitLimit || options.remainingPct === 0,
        );
        const prevWeeklyExpired =
          acc.state.weekly.resetsAt !== null &&
          new Date(acc.state.weekly.resetsAt).getTime() <= now.getTime();
        const preservedWeeklyQuota =
          !prevWeeklyExpired &&
          acc.state.weekly.quota &&
          acc.state.weekly.quota.remainingPct > 0
            ? acc.state.weekly.quota
            : undefined;
        const nextWeeklyQuota = effectiveWeeklyLimit
          ? { remainingPct: 0, updatedAt: nowIso }
          : typeof options.remainingPct === "number"
            ? {
                remainingPct: clampRemainingPct(options.remainingPct),
                updatedAt: nowIso,
              }
            : options.remainingPct === null
              ? undefined
              : preservedWeeklyQuota;
        return {
          ...acc,
          state: {
            ...acc.state,
            weekly: {
              startedAt: started.toISOString(),
              resetsAt: resetsAt.toISOString(),
              hitLimitAt: effectiveWeeklyLimit ? nowIso : null,
              ...(nextWeeklyQuota ? { quota: nextWeeklyQuota } : {}),
            },
          },
        };
      }

      const inferredStart = new Date(
        resetsAt.getTime() - acc.shortRule.durationMinutes * 60 * 1000,
      );
      const shouldSyncWeekly =
        options.syncWeekly ?? prev.preferences.autoSyncWeeklyOnShortStart;
      const { weekly } = maybeSyncWeeklyWindow(
        acc,
        inferredStart,
        shouldSyncWeekly,
        now,
      );
      const effectiveShortLimit = Boolean(
        options.markHitLimit || options.remainingPct === 0,
      );
      const prevShortExpired =
        acc.state.short.resetsAt !== null &&
        new Date(acc.state.short.resetsAt).getTime() <= now.getTime();
      const preservedShortQuota =
        !prevShortExpired &&
        acc.state.short.quota &&
        acc.state.short.quota.remainingPct > 0
          ? acc.state.short.quota
          : undefined;
      const nextShortQuota = effectiveShortLimit
        ? { remainingPct: 0, updatedAt: nowIso }
        : typeof options.remainingPct === "number"
          ? {
              remainingPct: clampRemainingPct(options.remainingPct),
              updatedAt: nowIso,
            }
          : options.remainingPct === null
            ? undefined
            : preservedShortQuota;

      return {
        ...acc,
        state: {
          short: {
            startedAt: inferredStart.toISOString(),
            resetsAt: resetsAt.toISOString(),
            hitLimitAt: effectiveShortLimit ? nowIso : null,
            plannedStartAt:
              acc.state.short.todayCompletedSlots.length > 0
                ? acc.state.short.todayCompletedSlots[
                    acc.state.short.todayCompletedSlots.length - 1
                  ].endedAt
                : null,
            todayCompletedSlots: acc.state.short.todayCompletedSlots,
            ...(nextShortQuota ? { quota: nextShortQuota } : {}),
          },
          weekly,
        },
      };
    }),
  };
}

/** Marks an account's short window as locked (`HIT_LIMIT`) until its reset time. */
export function markHitLimitState(
  prev: AppStateV1,
  accountId: string,
  now: Date = new Date(),
): AppStateV1 {
  const nowIso = now.toISOString();
  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;
      const current = deriveShortWindowStatus(acc.state.short, acc.shortRule, now);
      const resetsAt = (current.resetsAt ?? computeResetTime(now, acc.shortRule)).toISOString();
      return {
        ...acc,
        state: {
          ...acc.state,
          short: {
            ...acc.state.short,
            startedAt: current.startedAt?.toISOString() ?? nowIso,
            resetsAt,
            hitLimitAt: nowIso,
            quota: { remainingPct: 0, updatedAt: nowIso },
          },
        },
      };
    }),
  };
}

/** Clears the active short-window timer so the account returns to `READY`. */
export function markFreshState(prev: AppStateV1, accountId: string): AppStateV1 {
  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;
      return {
        ...acc,
        state: {
          ...acc.state,
          short: {
            startedAt: null,
            resetsAt: null,
            hitLimitAt: null,
            plannedStartAt: acc.state.short.plannedStartAt,
            todayCompletedSlots: acc.state.short.todayCompletedSlots,
          },
        },
      };
    }),
  };
}

/** Clears an account's 7-day reset timer without affecting its short window. */
export function clearWeeklyWindowState(
  prev: AppStateV1,
  accountId: string,
): AppStateV1 {
  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;
      return {
        ...acc,
        state: {
          ...acc.state,
          weekly: {
            startedAt: null,
            resetsAt: null,
            hitLimitAt: null,
          },
        },
      };
    }),
  };
}
