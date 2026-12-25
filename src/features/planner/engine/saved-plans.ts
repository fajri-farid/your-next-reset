import type {
  AccountConfig,
  GlobalResetEvent,
  SavedSayHiPlanRecord,
  SavedSayHiPlanRowRecord,
} from "@/features/accounts/types";
import type { SayHiPlanRow } from "@/features/planner/engine/say-hi";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import type { SavedSayHiPlan } from "@/lib/storage/say-hi-plan-adapter";

/** Maximum saved Say Hi plans kept in `AppStateV1` to stay well inside sync & backup limits. */
export const MAX_SAVED_SAY_HI_PLANS = 10;
/** Maximum account rows stored per saved Say Hi plan (aligned with `MAX_ACCOUNTS`). */
export const MAX_SAY_HI_PLAN_ROWS = 20;

/**
 * Resolves unique display labels per account ID, appending `(1)`, `(2)`, ... only when
 * multiple accounts share the same provider and label so planner rows stay unambiguous.
 */
export function resolveDisplayAccountLabels(
  accounts: readonly Pick<AccountConfig, "id" | "provider" | "label">[],
): Map<string, string> {
  const totals = new Map<string, number>();
  const positions = new Map<string, number>();
  const groupKey = (acc: Pick<AccountConfig, "provider" | "label">) =>
    `${acc.provider}:${acc.label}`;

  for (const acc of accounts) {
    const key = groupKey(acc);
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }

  const labels = new Map<string, string>();
  for (const acc of accounts) {
    const key = groupKey(acc);
    if (totals.get(key) === 1) {
      labels.set(acc.id, acc.label);
    } else {
      const pos = (positions.get(key) ?? 0) + 1;
      positions.set(key, pos);
      labels.set(acc.id, `${acc.label} (${pos})`);
    }
  }
  return labels;
}

/**
 * Actionable Say Hi item derived from saved plans, enriched with live account
 * status so Web Push, in-tab alerts, and Pocket share one consistent rule set.
 */
export interface PlannedSayHiAction {
  planId: string;
  workAt: Date;
  pingAt: Date;
  resetAt: Date;
  accountId: string;
  accountLabel: string;
  provider: AccountConfig["provider"];
  liveAccount: AccountConfig | null;
  /** True when the live account already covers `workAt` so no reminder is needed. */
  isSatisfied: boolean;
  /** True when the live account is currently `READY` and can be started in 1 tap. */
  canStartNow: boolean;
  /** True when `pingAt <= now` and the action still needs attention. */
  isDueNow: boolean;
}

/** Converts an in-memory `SavedSayHiPlan` (`Date` fields) into a JSON-safe `AppStateV1` record. */
export function serializeSayHiPlan(plan: SavedSayHiPlan): SavedSayHiPlanRecord {
  return {
    id: plan.id,
    workAt: plan.workAt.toISOString(),
    savedAt: plan.savedAt.toISOString(),
    rows: plan.rows.slice(0, MAX_SAY_HI_PLAN_ROWS).map((row): SavedSayHiPlanRowRecord => ({
      account: {
        id: row.account.id,
        label: row.account.label,
        provider: row.account.provider,
      },
      kind: row.kind,
      pingAt: row.pingAt ? row.pingAt.toISOString() : null,
      resetAt: row.resetAt ? row.resetAt.toISOString() : null,
      unlockAt: row.unlockAt ? row.unlockAt.toISOString() : null,
      targetResetAt: row.targetResetAt.toISOString(),
      ...(row.block ? { block: row.block } : {}),
      ...(row.adjustment ? { adjustment: row.adjustment } : {}),
      ...(row.staggerMissed ? { staggerMissed: true } : {}),
      ...(row.quotaPct !== undefined ? { quotaPct: row.quotaPct } : {}),
    })),
  };
}

/** Restores a JSON-safe `SavedSayHiPlanRecord` into a `SavedSayHiPlan` with `Date` fields. */
export function deserializeSayHiPlan(record: SavedSayHiPlanRecord): SavedSayHiPlan {
  return {
    id: record.id,
    workAt: new Date(record.workAt),
    savedAt: new Date(record.savedAt),
    rows: record.rows.map((row): SayHiPlanRow => ({
      account: { ...row.account },
      kind: row.kind,
      pingAt: row.pingAt ? new Date(row.pingAt) : null,
      resetAt: row.resetAt ? new Date(row.resetAt) : null,
      unlockAt: row.unlockAt ? new Date(row.unlockAt) : null,
      targetResetAt: new Date(row.targetResetAt),
      ...(row.block ? { block: row.block } : {}),
      ...(row.adjustment ? { adjustment: row.adjustment } : {}),
      ...(row.staggerMissed ? { staggerMissed: true } : {}),
      ...(row.quotaPct !== undefined ? { quotaPct: row.quotaPct } : {}),
    })),
  };
}

/** Removes saved plans whose `workAt` has arrived or passed. */
export function pruneExpiredSayHiPlanRecords(
  plans: readonly SavedSayHiPlanRecord[] | undefined,
  now: Date,
): SavedSayHiPlanRecord[] {
  if (!plans || plans.length === 0) return [];
  const nowMs = now.getTime();
  return plans
    .filter((plan) => {
      const workMs = Date.parse(plan.workAt);
      return Number.isFinite(workMs) && workMs > nowMs;
    })
    .slice(0, MAX_SAVED_SAY_HI_PLANS);
}

/**
 * Returns `true` when `liveAccount` already has an unblocked running short window
 * whose scheduled reset covers `workAt`, meaning the user already performed Say Hi.
 */
export function isSayHiActionSatisfied(
  liveAccount: AccountConfig | undefined,
  globalResets: readonly GlobalResetEvent[] | undefined,
  workAt: Date,
  now: Date,
): boolean {
  if (!liveAccount) return false;
  const live = deriveAccountAvailability(liveAccount, globalResets, now);
  if (live.shortBlocked || live.weeklyBlocked) return false;
  if (live.shortDerived.status === "READY" || !live.shortDerived.resetsAt) {
    return false;
  }
  const coverUntil =
    live.effectiveShort.nextScheduledResetAt ?? live.shortDerived.resetsAt;
  return coverUntil.getTime() >= workAt.getTime();
}

/**
 * Collects actionable Say Hi items (`kind === "say-hi" | "say-hi-now"`) from all
 * active saved plans, sorted chronologically by `pingAt` and deduplicated per
 * `(accountId, pingAt)` minute.
 */
export function collectPlannedSayHiActions(params: {
  sayHiPlans: readonly SavedSayHiPlanRecord[] | undefined;
  accounts: readonly AccountConfig[];
  globalResets?: readonly GlobalResetEvent[];
  now: Date;
}): PlannedSayHiAction[] {
  const { sayHiPlans, accounts, globalResets, now } = params;
  const activePlans = pruneExpiredSayHiPlanRecords(sayHiPlans, now);
  if (activePlans.length === 0) return [];

  const accountById = new Map(accounts.map((acc) => [acc.id, acc]));
  const displayLabels = resolveDisplayAccountLabels(accounts);
  const actions: PlannedSayHiAction[] = [];
  const nowMs = now.getTime();

  for (const plan of activePlans) {
    const workAt = new Date(plan.workAt);
    for (const row of plan.rows) {
      if (row.kind !== "say-hi" && row.kind !== "say-hi-now") continue;
      if (!row.pingAt || !row.resetAt) continue;
      const pingAt = new Date(row.pingAt);
      const resetAt = new Date(row.resetAt);
      if (Number.isNaN(pingAt.getTime()) || Number.isNaN(resetAt.getTime())) {
        continue;
      }

      const liveAccount = accountById.get(row.account.id) ?? null;
      const liveAvailability = liveAccount
        ? deriveAccountAvailability(liveAccount, globalResets, now)
        : null;
      const isSatisfied = isSayHiActionSatisfied(
        liveAccount ?? undefined,
        globalResets,
        workAt,
        now,
      );
      const canStartNow =
        liveAccount !== null &&
        liveAvailability !== null &&
        liveAvailability.status === "READY" &&
        !isSatisfied;

      actions.push({
        planId: plan.id,
        workAt,
        pingAt,
        resetAt,
        accountId: row.account.id,
        accountLabel: displayLabels.get(row.account.id) ?? row.account.label,
        provider: liveAccount?.provider ?? row.account.provider,
        liveAccount,
        isSatisfied,
        canStartNow,
        isDueNow: !isSatisfied && pingAt.getTime() <= nowMs,
      });
    }
  }

  actions.sort((a, b) => {
    const byPing = a.pingAt.getTime() - b.pingAt.getTime();
    if (byPing !== 0) return byPing;
    return a.workAt.getTime() - b.workAt.getTime();
  });

  const seen = new Set<string>();
  return actions.filter((action) => {
    const minuteKey = `${action.accountId}:${Math.floor(action.pingAt.getTime() / 60_000)}`;
    if (seen.has(minuteKey)) return false;
    seen.add(minuteKey);
    return true;
  });
}
