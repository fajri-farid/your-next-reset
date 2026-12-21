import type { AccountConfig, GlobalResetEvent } from "@/features/accounts/types";
import { resolveEffectiveWindowReset } from "./effective-reset";
import { deriveEffectiveQuota, deriveWeeklyQuotaPace } from "./quota-remaining";
import { deriveShortWindowStatus, deriveWeeklyWindowStatus } from "./window-calc";

/** An account is usable only when every enabled window has capacity. */
export function deriveAccountAvailability(
  account: AccountConfig,
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
) {
  const shortDerived = deriveShortWindowStatus(
    account.state.short,
    account.shortRule,
    now,
  );
  const weeklyDerived = deriveWeeklyWindowStatus(
    account.state.weekly,
    account.weeklyRule,
    now,
  );
  const shortQuota = deriveEffectiveQuota({
    scope: "short",
    runtime: account.state.short,
    derived: shortDerived,
    now,
  });
  const weeklyQuota = weeklyDerived.enabled
    ? deriveEffectiveQuota({
        scope: "weekly",
        runtime: account.state.weekly,
        derived: weeklyDerived,
        now,
      })
    : null;

  const effectiveShort = resolveEffectiveWindowReset({
    window: "short",
    normalResetsAt: shortDerived.resetsAt,
    account,
    globalResets,
    now,
  });
  const effectiveWeekly = resolveEffectiveWindowReset({
    window: "weekly",
    normalResetsAt: weeklyDerived.resetsAt,
    account,
    globalResets,
    now,
  });

  const shortBlocked = shortDerived.status === "HIT_LIMIT" || shortQuota?.remainingPct === 0;
  const weeklyBlocked = weeklyDerived.enabled &&
    (weeklyDerived.status === "HIT_LIMIT" || weeklyQuota?.remainingPct === 0);

  // A voucher expiry is a deadline, not a guaranteed automatic unlock.
  function unlock(reset: typeof effectiveShort) {
    return reset.isExpiryDeadline ? reset.normalResetsAt : reset.resetsAt;
  }
  const shortAt = shortBlocked ? unlock(effectiveShort) : null;
  const weeklyAt = weeklyBlocked ? unlock(effectiveWeekly) : null;
  const unknown = (shortBlocked && !shortAt) || (weeklyBlocked && !weeklyAt);
  const effectiveUnlockAt = unknown ? null :
    shortAt && weeklyAt ? new Date(Math.max(+shortAt, +weeklyAt)) : shortAt ?? weeklyAt;
  const status = shortBlocked || weeklyBlocked ? "HIT_LIMIT" : shortDerived.status;

  return {
    status, shortDerived, weeklyDerived, shortQuota, weeklyQuota,
    effectiveShort, effectiveWeekly, shortBlocked, weeklyBlocked, effectiveUnlockAt,
    weeklyQuotaPace: deriveWeeklyQuotaPace(weeklyQuota, effectiveWeekly.nextScheduledResetAt, now),
  };
}
