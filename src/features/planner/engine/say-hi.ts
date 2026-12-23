import type { AccountConfig, GlobalResetEvent } from "@/features/accounts/types";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import {
  clampShortDurationMinutes,
  computeResetTime,
  deriveShortWindowStatus,
} from "@/features/tracker/engine/window-calc";

const MINUTE = 60_000;

export const DEFAULT_TIME_LEFT_MINUTES = 60;
export const DEFAULT_STAGGER_MINUTES = 30;
export const MAX_PLANNER_MINUTES = 1440;

export interface SayHiPlanRow {
  account: Pick<AccountConfig, "id" | "label" | "provider">;
  kind: "say-hi" | "say-hi-now" | "active" | "fixed" | "blocked";
  pingAt: Date | null;
  resetAt: Date | null;
  unlockAt: Date | null;
  targetResetAt: Date;
  block?: "weekly" | "short" | "both";
  adjustment?: "timing" | "rounding" | "scheduled";
  staggerMissed?: boolean;
  quotaPct?: number;
}

interface PlanOptions {
  accounts: readonly AccountConfig[];
  globalResets?: readonly GlobalResetEvent[];
  now: Date;
  workAt: Date;
  timeLeftMinutes: number;
  staggerMinutes: number;
  independentIds: ReadonlySet<string>;
  accountTargets: ReadonlyMap<string, number>;
}

function clampMinutes(minutes: number, fallback: number): number {
  return Number.isFinite(minutes)
    ? Math.max(0, Math.min(MAX_PLANNER_MINUTES, Math.round(minutes)))
    : fallback;
}

function choosePing(
  account: AccountConfig,
  earliest: number,
  work: number,
  desired: number,
  scheduledReset: number | undefined,
  resetBefore: number | undefined,
) {
  const rule = account.shortRule;
  const duration = clampShortDurationMinutes(rule.durationMinutes) * MINUTE;
  const nominal = desired - duration;
  const desiredEarlier = resetBefore !== undefined && resetBefore > work
    ? Math.max(work, Math.min(desired, resetBefore - MINUTE)) - duration
    : nominal;
  // Rounding operates on local hours. Probe around the nominal start and pass
  // each candidate through the same reset calculation used by the live timer.
  const radius = rule.rounding === "exact" ? 0 : 120;
  const candidates = [earliest, work];
  if (scheduledReset && scheduledReset >= earliest && scheduledReset <= work) {
    candidates.push(scheduledReset);
  }
  for (const center of new Set([nominal, desiredEarlier])) {
    if (center >= earliest && center <= work) candidates.push(center);
    const first = Math.max(earliest, center - radius * MINUTE);
    const last = Math.min(work, center + radius * MINUTE);
    for (let ping = Math.ceil(first / MINUTE) * MINUTE; ping <= last; ping += MINUTE) {
      candidates.push(ping);
    }
  }

  let best: { ping: number; reset: number; score: number; missesStagger: boolean } | null = null;

  for (const ping of candidates) {
    const normal = +computeResetTime(new Date(ping), rule);
    const reset = scheduledReset && scheduledReset > ping
      ? Math.min(normal, scheduledReset)
      : normal;
    if (reset <= ping || reset < work) continue;
    const score = Math.abs(reset - desired);
    const missesStagger = resetBefore !== undefined && reset >= resetBefore;
    if (best) {
      // A separate reset matters more than the distance to the ideal target.
      const priority = Number(missesStagger) - Number(best.missesStagger);
      const byReset = reset - best.reset;
      const tie = resetBefore === undefined ? -byReset : byReset;
      const byPing = Math.abs(ping - nominal) - Math.abs(best.ping - nominal);
      if ((priority || score - best.score || tie || byPing) >= 0) continue;
    }
    best = { ping, reset, score, missesStagger };
  }
  return best;
}

function planAccount(
  account: AccountConfig,
  targetResetAt: Date,
  { now, workAt, globalResets }: PlanOptions,
  resetBefore: number | undefined,
): SayHiPlanRow {
  const live = deriveAccountAvailability(account, globalResets, now);
  const base = { account, targetResetAt, pingAt: null, resetAt: null, unlockAt: null };
  const shortReset = live.effectiveShort.nextScheduledResetAt;
  const weeklyReset = live.effectiveWeekly.nextScheduledResetAt;
  const shortUnavailable = live.shortBlocked && (!shortReset || shortReset > workAt);
  const weeklyUnavailable = live.weeklyBlocked && (!weeklyReset || weeklyReset > workAt);

  if (shortUnavailable || weeklyUnavailable) {
    const unknown = (live.shortBlocked && !shortReset) || (live.weeklyBlocked && !weeklyReset);
    const unlock = Math.max(
      live.shortBlocked && shortReset ? +shortReset : 0,
      live.weeklyBlocked && weeklyReset ? +weeklyReset : 0,
    );
    return {
      ...base,
      kind: "blocked",
      block: weeklyUnavailable ? (shortUnavailable ? "both" : "weekly") : "short",
      unlockAt: unknown ? null : new Date(unlock),
    };
  }

  if (account.shortRule.triggerMode === "fixed") {
    const atWork = deriveShortWindowStatus(account.state.short, account.shortRule, workAt);
    const resetAt = shortReset && shortReset > workAt ? shortReset : atWork.resetsAt;
    return { ...base, kind: "fixed", resetAt };
  }

  if (shortReset && live.shortDerived.resetsAt && shortReset > workAt) {
    return {
      ...base,
      kind: "active",
      resetAt: shortReset,
      quotaPct: live.shortQuota?.isStale ? undefined : live.shortQuota?.remainingPct,
      adjustment: +shortReset !== +live.shortDerived.resetsAt ? "scheduled" : undefined,
    };
  }

  const earliest = Math.max(
    +now,
    live.shortDerived.resetsAt && shortReset ? +shortReset : 0,
    live.weeklyBlocked && weeklyReset ? +weeklyReset : 0,
  );
  const scheduledReset = shortReset && +shortReset !== live.shortDerived.resetsAt?.getTime()
    ? +shortReset
    : undefined;
  const candidate = choosePing(account, earliest, +workAt, +targetResetAt, scheduledReset, resetBefore);
  if (!candidate) return { ...base, kind: "blocked" };

  const projected = +computeResetTime(new Date(candidate.ping), account.shortRule);
  const atTarget = candidate.reset === +targetResetAt;
  const nominal = +targetResetAt - clampShortDurationMinutes(account.shortRule.durationMinutes) * MINUTE;
  const waitsForScheduledReset = (scheduledReset !== undefined && scheduledReset === earliest)
    || (live.weeklyBlocked && weeklyReset && +weeklyReset === earliest
      && +weeklyReset !== live.weeklyDerived.resetsAt?.getTime());
  return {
    ...base,
    kind: candidate.ping === +now ? "say-hi-now" : "say-hi",
    pingAt: new Date(candidate.ping),
    resetAt: new Date(candidate.reset),
    adjustment: waitsForScheduledReset || projected !== candidate.reset
      ? "scheduled"
      : atTarget ? undefined : earliest > nominal || nominal > +workAt ? "timing" : "rounding",
  };
}

/** Plans the next short window against the real clock without starting or changing any timer. */
export function planSayHi(options: PlanOptions): SayHiPlanRow[] {
  const { accounts, workAt, now, independentIds, accountTargets } = options;
  if (!Number.isFinite(+workAt) || !Number.isFinite(+now) || workAt < now) return [];

  const timeLeft = clampMinutes(options.timeLeftMinutes, DEFAULT_TIME_LEFT_MINUTES);
  const stagger = clampMinutes(options.staggerMinutes, DEFAULT_STAGGER_MINUTES);
  const groups = new Map<AccountConfig["provider"], { anchor: number; previous: number; position: number }>();
  const defaultTarget = +workAt + timeLeft * MINUTE;

  return accounts.map((account) => {
    const independent = independentIds.has(account.id);
    const group = independent ? undefined : groups.get(account.provider);
    const custom = accountTargets.get(account.id);
    const target = custom !== undefined
      ? +workAt + clampMinutes(custom, timeLeft) * MINUTE
      : group ? Math.max(+workAt, group.anchor - group.position * stagger * MINUTE) : defaultTarget;
    const resetBefore = custom === undefined && stagger > 0 ? group?.previous : undefined;
    const row = planAccount(account, new Date(target), options, resetBefore);
    if (resetBefore !== undefined && row.resetAt && +row.resetAt >= resetBefore) {
      row.staggerMissed = true;
    }
    if (!independent && row.resetAt) {
      const reset = +row.resetAt;
      groups.set(account.provider, group
        ? { ...group, previous: Math.min(group.previous, reset), position: group.position + 1 }
        : { anchor: reset, previous: reset, position: 1 });
    }
    return row;
  }).sort((a, b) => {
    const at = (row: SayHiPlanRow) => row.pingAt?.getTime() ?? Infinity;
    return at(a) === at(b) ? 0 : at(a) - at(b);
  });
}
