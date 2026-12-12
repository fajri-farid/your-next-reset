import type {
  AccountConfig,
  DerivedWindowStatus,
  GlobalResetEvent,
} from "@/features/accounts/types";
import { deriveAccountAvailability } from "./account-availability";
import type { EffectiveQuotaSnapshot } from "./quota-remaining";

/** Remaining-percentage thresholds that trigger a low-quota relay switch nudge. */
export const RELAY_LOW_SHORT_PCT = 20;
export const RELAY_LOW_WEEKLY_PCT = 15;
/** Minimum headroom gap required before nudging a switch from a low-quota active account. */
const MIN_SWITCH_HEADROOM_GAIN = 20;

export type RelaySignalKind = "switch" | "best" | "all-cooldown";

export interface EvaluatedRelayAccount {
  account: AccountConfig;
  index: number;
  status: DerivedWindowStatus;
  isBackup: boolean;
  isExhausted: boolean;
  isLowQuota: boolean;
  lowScope: "short" | "weekly" | null;
  shortQuota: EffectiveQuotaSnapshot | null;
  weeklyQuota: EffectiveQuotaSnapshot | null;
  /** Worst known remaining percentage across short and weekly windows (`0..100`). */
  headroomPct: number;
  /** Earliest unlock timestamp (normal vs special reset) for cooldown tie-breaking. */
  effectiveUnlockAt: Date | null;
}

export interface RelaySignal {
  kind: RelaySignalKind;
  recommended: EvaluatedRelayAccount;
  /** Populated for `kind === "switch"`: the constrained account motivating the handoff. */
  constrainedAccount: EvaluatedRelayAccount | null;
}

function evaluateAccountForRelay(
  account: AccountConfig,
  index: number,
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
): EvaluatedRelayAccount {
  const {
    status, shortQuota, weeklyQuota, effectiveUnlockAt,
    shortBlocked: isShortHitLimit, weeklyBlocked: isWeeklyExhausted,
  } = deriveAccountAvailability(account, globalResets, now);
  const isExhausted = isShortHitLimit || isWeeklyExhausted;

  const shortPct = isShortHitLimit ? 0 : (shortQuota?.remainingPct ?? null);
  const weeklyPct = isWeeklyExhausted ? 0 : (weeklyQuota?.remainingPct ?? null);
  const headroomPct = isExhausted
    ? 0
    : Math.min(shortPct ?? 100, weeklyPct ?? 100);

  let lowScope: "short" | "weekly" | null = null;
  const shortTight = shortPct !== null && shortPct <= RELAY_LOW_SHORT_PCT;
  const weeklyTight = weeklyPct !== null && weeklyPct <= RELAY_LOW_WEEKLY_PCT;
  if (shortTight && weeklyTight) {
    lowScope = (shortPct ?? 100) <= (weeklyPct ?? 100) ? "short" : "weekly";
  } else if (shortTight) {
    lowScope = "short";
  } else if (weeklyTight) {
    lowScope = "weekly";
  }



  return {
    account,
    index,
    status,
    isBackup: account.workMode === "backup",
    isExhausted,
    isLowQuota: lowScope !== null,
    lowScope,
    shortQuota,
    weeklyQuota,
    headroomPct,
    effectiveUnlockAt,
  };
}

function compareAvailableCandidates(
  a: EvaluatedRelayAccount,
  b: EvaluatedRelayAccount,
): number {
  // 1. Healthy headroom beats low-quota accounts
  if (a.isLowQuota !== b.isLowQuota) return a.isLowQuota ? 1 : -1;
  // 2. Primary (`relay` / `parallel`) beats `backup`
  if (a.isBackup !== b.isBackup) return a.isBackup ? 1 : -1;
  // 3. Keep spending an already-active healthy window before triggering a fresh READY clock
  const aActive = a.status === "ACTIVE" || a.status === "RESET_SOON";
  const bActive = b.status === "ACTIVE" || b.status === "RESET_SOON";
  if (aActive !== bActive) return aActive ? -1 : 1;
  // 4. Higher known headroom % wins
  if (a.headroomPct !== b.headroomPct) return b.headroomPct - a.headroomPct;
  // 5. Among active windows with equal headroom, prefer RESET_SOON to spend expiring quota
  const aSoon = a.status === "RESET_SOON";
  const bSoon = b.status === "RESET_SOON";
  if (aSoon !== bSoon) return aSoon ? -1 : 1;
  // 6. Stable original list order
  return a.index - b.index;
}

function compareSwitchTargets(
  a: EvaluatedRelayAccount,
  b: EvaluatedRelayAccount,
): number {
  // When handing off from a constrained account, prefer a fresh READY primary account first.
  if (a.isLowQuota !== b.isLowQuota) return a.isLowQuota ? 1 : -1;
  if (a.isBackup !== b.isBackup) return a.isBackup ? 1 : -1;
  const aReady = a.status === "READY";
  const bReady = b.status === "READY";
  if (aReady !== bReady) return aReady ? -1 : 1;
  if (a.headroomPct !== b.headroomPct) return b.headroomPct - a.headroomPct;
  return a.index - b.index;
}

function compareCooldownAccounts(
  a: EvaluatedRelayAccount,
  b: EvaluatedRelayAccount,
): number {
  const aMs = a.effectiveUnlockAt?.getTime() ?? Number.POSITIVE_INFINITY;
  const bMs = b.effectiveUnlockAt?.getTime() ?? Number.POSITIVE_INFINITY;
  if (aMs !== bMs) return aMs - bMs;
  return a.index - b.index;
}

/**
 * Evaluates a multi-account workspace (`>= 2` accounts) to recommend which account
 * to use next, factoring in live status, work mode, and remaining 5h / 7d quota %.
 *
 * Returns `null` when fewer than 2 accounts exist.
 */
export function evaluateRelaySignal(
  accounts: readonly AccountConfig[],
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
  selectedAccountId?: string | null,
): RelaySignal | null {
  if (accounts.length < 2) {
    return null;
  }

  const evaluated = accounts.map((acc, idx) =>
    evaluateAccountForRelay(acc, idx, globalResets, now),
  );

  const available = evaluated.filter((item) => !item.isExhausted);
  if (available.length === 0) {
    const earliest = [...evaluated].sort(compareCooldownAccounts)[0];
    return {
      kind: "all-cooldown",
      recommended: earliest,
      constrainedAccount: null,
    };
  }

  // Look for a constrained account (hit limit or critically low quota) that justifies a switch nudge.
  const constrainedList = evaluated.filter(
    (item) => item.isExhausted || item.isLowQuota,
  );

  if (constrainedList.length > 0) {
    const selectedConstrained = selectedAccountId
      ? constrainedList.find((item) => item.account.id === selectedAccountId)
      : undefined;
    const primaryConstrained =
      selectedConstrained ??
      [...constrainedList].sort((a, b) => {
        if (a.isExhausted !== b.isExhausted) return a.isExhausted ? -1 : 1;
        if (a.headroomPct !== b.headroomPct) return a.headroomPct - b.headroomPct;
        return a.index - b.index;
      })[0];

    const switchTarget = [...available]
      .filter((item) => item.account.id !== primaryConstrained.account.id)
      .sort(compareSwitchTargets)[0];

    if (switchTarget) {
      const hasMeaningfulGain =
        primaryConstrained.isExhausted ||
        (!switchTarget.isLowQuota &&
          switchTarget.headroomPct >=
            primaryConstrained.headroomPct + MIN_SWITCH_HEADROOM_GAIN);

      if (hasMeaningfulGain) {
        return {
          kind: "switch",
          recommended: switchTarget,
          constrainedAccount: primaryConstrained,
        };
      }
    }
  }

  const best = [...available].sort(compareAvailableCandidates)[0];

  // Suppress noisy "Use now" banners when accounts have no meaningful differentiation yet
  // (e.g. all READY or all ACTIVE with identical unknown quota %).
  const anyQuotaRecorded = evaluated.some(
    (item) => item.shortQuota !== null || item.weeklyQuota !== null,
  );
  const distinctStatuses = new Set(evaluated.map((item) => item.status)).size > 1;
  const distinctHeadroom =
    new Set(available.map((item) => item.headroomPct)).size > 1;
  const hasResetSoon = available.some((item) => item.status === "RESET_SOON");

  if (!anyQuotaRecorded && !distinctStatuses && !hasResetSoon) {
    return null;
  }
  if (!distinctHeadroom && !distinctStatuses && !hasResetSoon) {
    return null;
  }

  return {
    kind: "best",
    recommended: best,
    constrainedAccount: null,
  };
}
