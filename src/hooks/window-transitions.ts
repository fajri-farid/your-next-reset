import type { AccountConfig, AppStateV1 } from "@/features/accounts/types";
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

  return {
    weekly: {
      startedAt: anchorStart.toISOString(),
      resetsAt: computeWeeklyResetTime(anchorStart, account.weeklyRule).toISOString(),
      hitLimitAt: null,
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
  options: { syncWeekly?: boolean; markHitLimit?: boolean; now?: Date } = {},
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

    return {
      ...acc,
      state: {
        short: {
          startedAt: startedAt.toISOString(),
          resetsAt: resetsAt.toISOString(),
          hitLimitAt: options.markHitLimit ? now.toISOString() : null,
          plannedStartAt,
          todayCompletedSlots: completedSlots.slice(-8),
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
    now?: Date;
  } = {},
): AppStateV1 {
  const now = options.now ?? new Date();
  const scope = options.scope ?? "short";

  return {
    ...prev,
    selectedAccountId: accountId,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;

      if (scope === "weekly") {
        const started = new Date(
          resetsAt.getTime() - acc.weeklyRule.durationDays * 86400 * 1000,
        );
        return {
          ...acc,
          state: {
            ...acc.state,
            weekly: {
              startedAt: started.toISOString(),
              resetsAt: resetsAt.toISOString(),
              hitLimitAt: options.markHitLimit ? now.toISOString() : null,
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

      return {
        ...acc,
        state: {
          short: {
            ...acc.state.short,
            startedAt: inferredStart.toISOString(),
            resetsAt: resetsAt.toISOString(),
            hitLimitAt: options.markHitLimit ? now.toISOString() : null,
            plannedStartAt:
              acc.state.short.todayCompletedSlots.length > 0
                ? acc.state.short.todayCompletedSlots[
                    acc.state.short.todayCompletedSlots.length - 1
                  ].endedAt
                : null,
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
  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;
      const resetsAt =
        acc.state.short.resetsAt ??
        computeResetTime(now, acc.shortRule).toISOString();
      return {
        ...acc,
        state: {
          ...acc.state,
          short: {
            ...acc.state.short,
            startedAt: acc.state.short.startedAt ?? now.toISOString(),
            resetsAt,
            hitLimitAt: now.toISOString(),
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
            ...acc.state.short,
            startedAt: null,
            resetsAt: null,
            hitLimitAt: null,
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
