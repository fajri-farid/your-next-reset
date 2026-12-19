import type { AppStateV1 } from "@/features/accounts/types";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import { clampRemainingPct } from "@/features/tracker/engine/quota-remaining";
import { applyPlatformResetState, markHitLimitState } from "./window-transitions";

/**
 * Updates or clears an account's manual remaining quota percentage (`% left`)
 * for either the short (`5h`) or weekly (`7d`) window.
 *
 * Honest state synchronization:
 * - Setting `0%` marks the window as `HIT_LIMIT` (creating a short reset window if unset).
 * - Raising a `HIT_LIMIT` window back above `0%` clears `hitLimitAt`.
 * - Passing `null` removes the snapshot without altering active timers.
 */
export function updateWindowQuotaState(
  prev: AppStateV1,
  accountId: string,
  scope: "short" | "weekly",
  remainingPct: number | null,
  options: { now?: Date; syncHitLimit?: boolean; clearHitLimit?: boolean } = {},
): AppStateV1 {
  const now = options.now ?? new Date();
  const syncHitLimit = options.syncHitLimit ?? true;
  const nowIso = now.toISOString();

  if (scope === "short" && syncHitLimit && remainingPct !== null &&
      clampRemainingPct(remainingPct) === 0) {
    return markHitLimitState(prev, accountId, now);
  }

  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;

      if (scope === "weekly") {
        const nextWeekly = { ...acc.state.weekly };
        if (remainingPct === null) {
          delete nextWeekly.quota;
          if (syncHitLimit || options.clearHitLimit) {
            nextWeekly.hitLimitAt = null;
          }
        } else {
          const pct = clampRemainingPct(remainingPct);
          nextWeekly.quota = { remainingPct: pct, updatedAt: nowIso };
          if (syncHitLimit) {
            if (pct === 0) {
              nextWeekly.hitLimitAt = nowIso;
            } else if (nextWeekly.hitLimitAt) {
              nextWeekly.hitLimitAt = null;
            }
          }
        }

        return {
          ...acc,
          state: {
            ...acc.state,
            weekly: nextWeekly,
          },
        };
      }

      const nextShort = { ...acc.state.short };
      if (remainingPct === null) {
        delete nextShort.quota;
        if (options.clearHitLimit) {
          nextShort.hitLimitAt = null;
        }
      } else {
        const pct = clampRemainingPct(remainingPct);
        nextShort.quota = { remainingPct: pct, updatedAt: nowIso };
        if (syncHitLimit) nextShort.hitLimitAt = null;
      }

      return {
        ...acc,
        state: {
          ...acc.state,
          short: nextShort,
        },
      };
    }),
  };
}

/**
 * Atomically applies a parsed Smart Paste bundle containing short and/or weekly
 * reset timestamps and/or remaining percentages (`% left`).
 */
export function applySmartQuotaBundleState(
  prev: AppStateV1,
  accountId: string,
  bundle: ParsedSmartQuotaPaste,
  options: {
    forceHitLimit?: boolean;
    syncWeekly?: boolean;
    now?: Date;
  } = {},
): AppStateV1 {
  const now = options.now ?? new Date();
  let next = prev;

  if (bundle.short) {
    const shortHitLimit = Boolean(
      options.forceHitLimit ||
        bundle.short.suggestHitLimit ||
        bundle.short.remainingPct === 0,
    );
    if (bundle.short.resetsAt) {
      next = applyPlatformResetState(next, accountId, bundle.short.resetsAt, {
        scope: "short",
        markHitLimit: shortHitLimit,
        syncWeekly: !bundle.weekly && (options.syncWeekly ?? prev.preferences.autoSyncWeeklyOnShortStart),
        now,
      });
    }
    if (bundle.short.remainingPct !== null || options.forceHitLimit) {
      next = updateWindowQuotaState(
        next,
        accountId,
        "short",
        options.forceHitLimit ? 0 : bundle.short.remainingPct,
        { now, syncHitLimit: true },
      );
    }
  }

  if (bundle.weekly) {
    const weeklyHitLimit = Boolean(
      bundle.weekly.suggestHitLimit || bundle.weekly.remainingPct === 0,
    );
    if (bundle.weekly.resetsAt) {
      next = applyPlatformResetState(next, accountId, bundle.weekly.resetsAt, {
        scope: "weekly",
        markHitLimit: weeklyHitLimit,
        now,
      });
    }
    if (bundle.weekly.remainingPct !== null) {
      next = updateWindowQuotaState(
        next,
        accountId,
        "weekly",
        bundle.weekly.remainingPct,
        { now, syncHitLimit: true },
      );
    }
  }

  return next;
}
