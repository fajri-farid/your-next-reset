import type {
  QuotaRemainingSnapshot,
  ShortWindowRuntime,
  WeeklyWindowRuntime,
} from "@/features/accounts/types";
import type {
  DerivedShortWindow,
  DerivedWeeklyWindow,
} from "@/features/tracker/engine/window-calc";

/** Visual urgency tier derived from remaining quota percentage (`% left`). */
export type QuotaTone = "healthy" | "low" | "critical";

/** Remaining percentage thresholds (inclusive upper bounds for low and critical bands). */
export const QUOTA_CRITICAL_PCT = 15;
export const QUOTA_LOW_PCT = 35;

/** Snapshot age thresholds (minutes) after which a manual check-in is visually dimmed as stale. */
export const SHORT_QUOTA_STALE_MINUTES = 60;
export const WEEKLY_QUOTA_STALE_MINUTES = 12 * 60;

/** Quick 1-tap remaining percentage presets offered in card popovers and Quick Input. */
export const QUOTA_QUICK_PRESETS = [100, 75, 50, 25, 10, 0] as const;

export interface EffectiveQuotaSnapshot {
  remainingPct: number;
  updatedAt: Date;
  ageMinutes: number;
  isStale: boolean;
  tone: QuotaTone;
  /** `true` when `0%` is inferred from `HIT_LIMIT` without a separate manual `0%` snapshot. */
  inferredFromHitLimit: boolean;
}

export interface WeeklyQuotaPace {
  kind: "daily" | "until-reset";
  percent: number;
  staleAgeMinutes: number | null;
}

/** Spreads a weekly quota check-in over the remaining 24-hour periods until reset. */
export function deriveWeeklyQuotaPace(
  quota: EffectiveQuotaSnapshot | null,
  resetsAt: Date | null,
  now: Date,
): WeeklyQuotaPace | null {
  if (!quota || quota.remainingPct <= 0 || !resetsAt) return null;

  const remainingMs = resetsAt.getTime() - now.getTime();
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return null;

  const remainingDays = remainingMs / 86_400_000;
  const staleAgeMinutes = quota.isStale ? quota.ageMinutes : null;

  // Show the actual balance when less than one full day remains.
  return remainingDays < 1
    ? { kind: "until-reset", percent: quota.remainingPct, staleAgeMinutes }
    : { kind: "daily", percent: quota.remainingPct / remainingDays, staleAgeMinutes };
}

/** Clamps any finite number into an integer percentage within `[0, 100]`. */
export function clampRemainingPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Maps a remaining quota percentage (`% left`) to a semantic urgency tone. */
export function getQuotaTone(remainingPct: number): QuotaTone {
  const safe = clampRemainingPct(remainingPct);
  if (safe <= QUOTA_CRITICAL_PCT) return "critical";
  if (safe <= QUOTA_LOW_PCT) return "low";
  return "healthy";
}

function parseValidDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Derives the honest, cycle-aware remaining quota for a short or weekly window.
 *
 * Anti-stale guarantees:
 * - Returns `0%` (`critical`) whenever the window is currently in `HIT_LIMIT`.
 * - Returns `null` once a timed window resets (`READY` after a prior `resetsAt`)
 *   or a `fixed` schedule advances into a newer cycle than the snapshot timestamp.
 * - Preserves a manual snapshot if the user recorded `% left` before setting a timer
 *   (when `runtime.resetsAt` is `null`), so users can still track remaining % standalone.
 */
export function deriveEffectiveQuota(params: {
  scope: "short" | "weekly";
  runtime: Pick<ShortWindowRuntime | WeeklyWindowRuntime, "resetsAt" | "hitLimitAt" | "quota">;
  derived: DerivedShortWindow | DerivedWeeklyWindow;
  now: Date;
}): EffectiveQuotaSnapshot | null {
  const { scope, runtime, derived, now } = params;
  const staleThreshold =
    scope === "weekly" ? WEEKLY_QUOTA_STALE_MINUTES : SHORT_QUOTA_STALE_MINUTES;

  if (derived.status === "HIT_LIMIT") {
    const manualDate = parseValidDate(runtime.quota?.updatedAt);
    const hitDate = parseValidDate(runtime.hitLimitAt);
    const hasExplicitZero = runtime.quota?.remainingPct === 0 && manualDate !== null;
    const updatedAt = (hasExplicitZero ? manualDate : hitDate) ?? now;
    const ageMinutes = Math.max(
      0,
      Math.floor((now.getTime() - updatedAt.getTime()) / 60_000),
    );
    return {
      remainingPct: 0,
      updatedAt,
      ageMinutes,
      isStale: false,
      tone: "critical",
      inferredFromHitLimit: !hasExplicitZero,
    };
  }

  const rawQuota: QuotaRemainingSnapshot | undefined = runtime.quota;
  if (!rawQuota || !Number.isFinite(rawQuota.remainingPct)) {
    return null;
  }

  const updatedAt = parseValidDate(rawQuota.updatedAt);
  if (!updatedAt) {
    return null;
  }

  const storedResetsAt = parseValidDate(runtime.resetsAt);
  // If a timer existed and has now expired (returning to READY), auto-clean the old cycle's %.
  if (storedResetsAt && derived.status === "READY" && updatedAt < storedResetsAt) {
    return null;
  }

  // For `fixed` schedules that rolled into a brand-new cycle after `updatedAt`, auto-clean too.
  if (
    storedResetsAt &&
    now.getTime() >= storedResetsAt.getTime() &&
    derived.startedAt &&
    derived.startedAt.getTime() > updatedAt.getTime()
  ) {
    return null;
  }

  const remainingPct = clampRemainingPct(rawQuota.remainingPct);
  const ageMinutes = Math.max(
    0,
    Math.floor((now.getTime() - updatedAt.getTime()) / 60_000),
  );

  return {
    remainingPct,
    updatedAt,
    ageMinutes,
    isStale: ageMinutes >= staleThreshold,
    tone: getQuotaTone(remainingPct),
    inferredFromHitLimit: false,
  };
}

/** Formats how old a manual quota check-in is in compact bilingual EN/ID form. */
export function formatQuotaAge(
  ageMinutes: number,
  locale: "en" | "id" = "en",
): string {
  const safe = Math.max(0, Math.floor(ageMinutes));
  if (safe < 1) {
    return locale === "id" ? "baru saja" : "just now";
  }
  if (safe < 60) {
    return locale === "id" ? `${safe}m lalu` : `${safe}m ago`;
  }
  const hours = Math.floor(safe / 60);
  if (hours < 24) {
    return locale === "id" ? `${hours}j lalu` : `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  return locale === "id" ? `${days}hr lalu` : `${days}d ago`;
}

/** Picks the more urgent visual tone between two optional effective quota snapshots. */
export function pickTightestQuotaTone(
  shortQuota: EffectiveQuotaSnapshot | null,
  weeklyQuota: EffectiveQuotaSnapshot | null,
): QuotaTone | null {
  const rank: Record<QuotaTone, number> = {
    healthy: 0,
    low: 1,
    critical: 2,
  };
  if (shortQuota && weeklyQuota) {
    return rank[shortQuota.tone] >= rank[weeklyQuota.tone]
      ? shortQuota.tone
      : weeklyQuota.tone;
  }
  return shortQuota?.tone ?? weeklyQuota?.tone ?? null;
}
