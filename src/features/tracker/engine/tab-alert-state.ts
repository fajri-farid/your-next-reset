import { SITE_CONFIG } from "@/config/site";
import type {
  AccountConfig,
  DerivedWindowStatus,
  GlobalResetEvent,
  SavedSayHiPlanRecord,
} from "@/features/accounts/types";
import { collectPlannedSayHiActions } from "@/features/planner/engine/saved-plans";
import { formatDurationShort } from "@/lib/time/format";
import { deriveAccountAvailability } from "./account-availability";
import { RESET_SOON_THRESHOLD_MS } from "./window-calc";

/**
 * Per-account snapshot used to detect honest in-tab alert transitions across ticks
 * without re-triggering on manual edits or on-demand voucher expiry deadlines.
 */
export interface AccountAlertSnapshot {
  status: DerivedWindowStatus;
  /** True when the nearest scheduled reset enters the `RESET_SOON` lead window. */
  isEffectiveSoon: boolean;
  /** Nearest scheduled reset timestamp (`ms`) excluding on-demand expiry deadlines. */
  effectiveResetAtMs: number | null;
  /** True when `effectiveResetAtMs` comes from an earlier global or scheduled bonus reset. */
  isSpecialReset: boolean;
}

export type BrowserAlertEvent =
  | {
      kind: "ready";
      accountId: string;
      accountLabel: string;
    }
  | {
      kind: "soon";
      accountId: string;
      accountLabel: string;
      resetsAt: Date;
    }
  | {
      kind: "say-hi";
      planId: string;
      accountId: string;
      accountLabel: string;
      pingAt: Date;
    };

/**
 * Formats the browser tab title for the focused account using the same nearest-reset
 * availability rules shown on `AccountCard` and `PocketAccountCard` (including global
 * and banked/voucher resets).
 */
export function formatDynamicTabTitle(params: {
  accounts: readonly AccountConfig[];
  selectedAccountId: string | null;
  globalResets?: readonly GlobalResetEvent[];
  now: Date | null;
  siteName?: string;
}): string {
  const siteName = params.siteName ?? SITE_CONFIG.name;
  if (!params.now || params.accounts.length === 0) {
    return `${siteName} — AI Quota Reset Tracker`;
  }

  const focusAccount =
    params.accounts.find((a) => a.id === params.selectedAccountId) ??
    params.accounts[0];
  const derived = deriveAccountAvailability(
    focusAccount,
    params.globalResets,
    params.now,
  );

  if (derived.status === "READY") {
    return `[READY] ${focusAccount.label} · ${siteName}`;
  }

  if (derived.status === "HIT_LIMIT") {
    if (!derived.effectiveUnlockAt) {
      return `[Limit] ${focusAccount.label}`;
    }
    const remainingMs = Math.max(
      0,
      derived.effectiveUnlockAt.getTime() - params.now.getTime(),
    );
    const mins = Math.max(1, Math.ceil(remainingMs / 60_000));
    return `[Limit · ${formatDurationShort(mins, "en")}] ${siteName}`;
  }

  const hasEarlierReset =
    derived.effectiveShort.isEarlierThanNormal &&
    derived.effectiveShort.resetsAt !== null;
  const remainingMs = hasEarlierReset
    ? derived.effectiveShort.remainingMs
    : derived.shortDerived.remainingMs;
  const isEffectiveSoon =
    derived.status === "RESET_SOON" ||
    (hasEarlierReset &&
      !derived.effectiveShort.isExpiryDeadline &&
      remainingMs <= RESET_SOON_THRESHOLD_MS);

  const mins = Math.max(1, Math.ceil(remainingMs / 60_000));
  const compact = formatDurationShort(mins, "en");

  if (isEffectiveSoon) {
    return `[Soon · ${compact}] ${siteName}`;
  }

  return `[${compact}] ${focusAccount.label} · ${siteName}`;
}

/**
 * Derives an account's current alert snapshot against normal, global, and scheduled
 * banked/voucher resets while ignoring on-demand voucher expiration deadlines.
 */
export function deriveAccountAlertSnapshot(
  account: AccountConfig,
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
): AccountAlertSnapshot {
  const derived = deriveAccountAvailability(account, globalResets, now);

  if (derived.status === "READY") {
    return {
      status: "READY",
      isEffectiveSoon: false,
      effectiveResetAtMs: null,
      isSpecialReset: false,
    };
  }

  if (derived.status === "HIT_LIMIT") {
    const unlockAt = derived.effectiveUnlockAt;
    if (!unlockAt) {
      return {
        status: "HIT_LIMIT",
        isEffectiveSoon: false,
        effectiveResetAtMs: null,
        isSpecialReset: false,
      };
    }

    const unlockMs = unlockAt.getTime();
    const normalBlockingMs = Math.max(
      derived.shortBlocked
        ? (derived.shortDerived.resetsAt?.getTime() ?? Number.POSITIVE_INFINITY)
        : 0,
      derived.weeklyBlocked
        ? (derived.weeklyDerived.resetsAt?.getTime() ?? Number.POSITIVE_INFINITY)
        : 0,
    );

    return {
      status: "HIT_LIMIT",
      isEffectiveSoon: false,
      effectiveResetAtMs: unlockMs,
      isSpecialReset: unlockMs < normalBlockingMs,
    };
  }

  const effectiveResetAt =
    derived.effectiveShort.nextScheduledResetAt ?? derived.shortDerived.resetsAt;
  const effectiveResetAtMs = effectiveResetAt ? effectiveResetAt.getTime() : null;
  const normalResetMs = derived.shortDerived.resetsAt?.getTime() ?? null;
  const isSpecialReset =
    effectiveResetAtMs !== null &&
    normalResetMs !== null &&
    effectiveResetAtMs < normalResetMs;
  const remainingMs =
    effectiveResetAtMs !== null
      ? Math.max(0, effectiveResetAtMs - now.getTime())
      : derived.shortDerived.remainingMs;
  const isEffectiveSoon =
    derived.status === "RESET_SOON" ||
    (effectiveResetAtMs !== null && remainingMs <= RESET_SOON_THRESHOLD_MS);

  return {
    status: derived.status,
    isEffectiveSoon,
    effectiveResetAtMs,
    isSpecialReset,
  };
}

/**
 * Compares previous and current per-account snapshots to produce in-tab browser alert
 * events without firing duplicates or reacting to manual edits that haven't reached
 * their scheduled reset boundary.
 */
export function evaluateBrowserAlerts(params: {
  accounts: readonly AccountConfig[];
  globalResets?: readonly GlobalResetEvent[];
  sayHiPlans?: readonly SavedSayHiPlanRecord[];
  previous: ReadonlyMap<string, AccountAlertSnapshot>;
  previousNowMs?: number | null;
  seeded: boolean;
  now: Date;
}): {
  nextSnapshots: Map<string, AccountAlertSnapshot>;
  alerts: BrowserAlertEvent[];
  evaluatedAtMs: number;
} {
  const nextSnapshots = new Map<string, AccountAlertSnapshot>();
  const alerts: BrowserAlertEvent[] = [];
  const nowMs = params.now.getTime();

  for (const account of params.accounts) {
    const next = deriveAccountAlertSnapshot(
      account,
      params.globalResets,
      params.now,
    );
    nextSnapshots.set(account.id, next);

    if (!params.seeded) continue;
    const prev = params.previous.get(account.id);
    if (!prev) continue;

    const resetReached =
      prev.effectiveResetAtMs !== null && nowMs >= prev.effectiveResetAtMs;
    const transitionedToReady =
      prev.status !== "READY" && next.status === "READY" && resetReached;
    // Special resets are non-destructive indicators, so fire when their clock time arrives.
    const specialResetArrived = prev.isSpecialReset && resetReached;

    if (transitionedToReady || specialResetArrived) {
      alerts.push({
        kind: "ready",
        accountId: account.id,
        accountLabel: account.label,
      });
      continue;
    }

    // Require the same scheduled timestamp so manually entering a <30m reset doesn't spam immediately.
    if (
      prev.status === "ACTIVE" &&
      !prev.isEffectiveSoon &&
      next.isEffectiveSoon &&
      next.effectiveResetAtMs !== null &&
      prev.effectiveResetAtMs === next.effectiveResetAtMs
    ) {
      alerts.push({
        kind: "soon",
        accountId: account.id,
        accountLabel: account.label,
        resetsAt: new Date(next.effectiveResetAtMs),
      });
    }
  }

  if (
    params.seeded &&
    params.previousNowMs !== null &&
    params.previousNowMs !== undefined &&
    nowMs > params.previousNowMs &&
    params.sayHiPlans &&
    params.sayHiPlans.length > 0
  ) {
    const actions = collectPlannedSayHiActions({
      sayHiPlans: params.sayHiPlans,
      accounts: params.accounts,
      globalResets: params.globalResets,
      now: params.now,
    });
    for (const action of actions) {
      if (!action.liveAccount || action.isSatisfied) continue;
      const pingMs = action.pingAt.getTime();
      if (pingMs > params.previousNowMs && pingMs <= nowMs) {
        alerts.push({
          kind: "say-hi",
          planId: action.planId,
          accountId: action.accountId,
          accountLabel: action.accountLabel,
          pingAt: action.pingAt,
        });
      }
    }
  }

  return { nextSnapshots, alerts, evaluatedAtMs: nowMs };
}
