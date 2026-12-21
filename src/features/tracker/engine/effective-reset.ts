import type {
  AccountBonusReset,
  AccountConfig,
  BonusResetKind,
  GlobalResetEvent,
  ResetImpactScope,
} from "@/features/accounts/types";

export type EffectiveResetSource = "normal" | "global" | BonusResetKind;

/** Retention window before expired or used special resets are auto-deleted (24h). */
export const EXPIRED_RETENTION_MS = 24 * 60 * 60 * 1000;
/** Maximum saved banked/voucher entries per account. */
export const MAX_ACCOUNT_BONUS_RESETS = 12;
/** Maximum saved global reset events across the workspace. */
export const MAX_GLOBAL_RESETS = 20;

export interface EffectiveWindowReset {
  /** Nearest upcoming reset timestamp across normal, global, and bonus sources (`null` if none). */
  resetsAt: Date | null;
  /** Milliseconds remaining until `resetsAt` (`0` when `resetsAt` is `null`). */
  remainingMs: number;
  /** Which source produced the nearest reset timestamp. */
  source: EffectiveResetSource;
  /** Optional label from the winning global or bonus reset entry. */
  label: string | null;
  /** Affected window scope of the winning special reset (`null` for normal timer). */
  scope: ResetImpactScope | null;
  /** True when a global or bonus reset arrives strictly earlier than the active normal timer. */
  isEarlierThanNormal: boolean;
  /** True when the winning timestamp is an on-demand voucher/banked expiration deadline. */
  isExpiryDeadline: boolean;
  /** The underlying normal window reset time for side-by-side comparison. */
  normalResetsAt: Date | null;
  /** Earliest upcoming reset, excluding on-demand bonus expiry deadlines. */
  nextScheduledResetAt: Date | null;
}

export interface TodaySpecialResetMarker {
  id: string;
  source: "global" | BonusResetKind;
  scope: ResetImpactScope;
  at: Date;
  label: string | null;
  isPast: boolean;
  isExpiryDeadline: boolean;
}

function parseIso(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Returns true when a global or bonus reset scope covers the requested quota window. */
export function scopeCoversWindow(
  scope: ResetImpactScope,
  window: "short" | "weekly",
): boolean {
  return scope === "both" || scope === window;
}

/**
 * Returns upcoming global reset events applicable to `account` (matching either
 * `"all"` or `account.provider`) sorted chronologically from nearest to farthest.
 */
export function getApplicableGlobalResets(
  account: Pick<AccountConfig, "provider">,
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
): GlobalResetEvent[] {
  if (!globalResets || globalResets.length === 0) return [];
  const nowMs = now.getTime();
  return globalResets
    .filter((ev) => {
      if (ev.target !== "all" && ev.target !== account.provider) return false;
      const at = parseIso(ev.resetsAt);
      return at !== null && at.getTime() > nowMs;
    })
    .sort(
      (a, b) =>
        new Date(a.resetsAt).getTime() - new Date(b.resetsAt).getTime(),
    );
}

/**
 * Returns all upcoming global reset events across the workspace, sorted nearest first.
 */
export function getUpcomingGlobalResets(
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
): GlobalResetEvent[] {
  if (!globalResets || globalResets.length === 0) return [];
  const nowMs = now.getTime();
  return globalResets
    .filter((ev) => {
      const at = parseIso(ev.resetsAt);
      return at !== null && at.getTime() > nowMs;
    })
    .sort(
      (a, b) =>
        new Date(a.resetsAt).getTime() - new Date(b.resetsAt).getTime(),
    );
}

/**
 * Filters an account's banked/voucher entries that are still active (unused and not
 * past their scheduled or expiration timestamp). Expired items are ignored without
 * mutating normal window timers.
 */
export function getActiveAccountBonusResets(
  account: Pick<AccountConfig, "bonusResets">,
  now: Date,
): AccountBonusReset[] {
  const list = account.bonusResets;
  if (!list || list.length === 0) return [];
  const nowMs = now.getTime();

  return list
    .filter((item) => {
      if (item.usedAt) return false;
      if (item.mode === "scheduled") {
        const at = parseIso(item.scheduledAt);
        return at !== null && at.getTime() > nowMs;
      }
      if (item.expiresAt) {
        const exp = parseIso(item.expiresAt);
        return exp !== null && exp.getTime() > nowMs;
      }
      return true;
    })
    .sort((a, b) => {
      const aTime =
        parseIso(a.mode === "scheduled" ? a.scheduledAt : a.expiresAt)?.getTime() ??
        Number.POSITIVE_INFINITY;
      const bTime =
        parseIso(b.mode === "scheduled" ? b.scheduledAt : b.expiresAt)?.getTime() ??
        Number.POSITIVE_INFINITY;
      return aTime - bTime;
    });
}

interface ResetCandidate {
  at: Date;
  source: EffectiveResetSource;
  label: string | null;
  scope: ResetImpactScope | null;
  isExpiryDeadline: boolean;
}

/**
 * Resolves the nearest upcoming reset for a specific window (`short` or `weekly`)
 * by comparing the account's normal timer against applicable global resets and
 * active banked/voucher entries. Never mutates underlying window state when events pass.
 */
export function resolveEffectiveWindowReset(params: {
  window: "short" | "weekly";
  normalResetsAt: Date | null;
  account: Pick<AccountConfig, "provider" | "bonusResets">;
  globalResets: readonly GlobalResetEvent[] | undefined;
  now: Date;
}): EffectiveWindowReset {
  const { window, normalResetsAt, account, globalResets, now } = params;
  const nowMs = now.getTime();
  const candidates: ResetCandidate[] = [];

  const validNormal =
    normalResetsAt && normalResetsAt.getTime() > nowMs ? normalResetsAt : null;

  if (validNormal) {
    candidates.push({
      at: validNormal,
      source: "normal",
      label: null,
      scope: null,
      isExpiryDeadline: false,
    });
  }

  for (const ev of getApplicableGlobalResets(account, globalResets, now)) {
    if (!scopeCoversWindow(ev.scope, window)) continue;
    const at = parseIso(ev.resetsAt);
    if (!at) continue;
    candidates.push({
      at,
      source: "global",
      label: ev.label,
      scope: ev.scope,
      isExpiryDeadline: false,
    });
  }

  for (const item of getActiveAccountBonusResets(account, now)) {
    if (!scopeCoversWindow(item.scope, window)) continue;
    if (item.mode === "scheduled") {
      const at = parseIso(item.scheduledAt);
      if (!at) continue;
      candidates.push({
        at,
        source: item.kind,
        label: item.label,
        scope: item.scope,
        isExpiryDeadline: false,
      });
    } else if (item.expiresAt) {
      const exp = parseIso(item.expiresAt);
      if (!exp) continue;
      candidates.push({
        at: exp,
        source: item.kind,
        label: item.label,
        scope: item.scope,
        isExpiryDeadline: true,
      });
    }
  }

  if (candidates.length === 0) {
    return {
      resetsAt: null,
      remainingMs: 0,
      source: "normal",
      label: null,
      scope: null,
      isEarlierThanNormal: false,
      isExpiryDeadline: false,
      normalResetsAt: validNormal,
      nextScheduledResetAt: null,
    };
  }

  candidates.sort((a, b) => a.at.getTime() - b.at.getTime());
  const winner = candidates[0];
  const isEarlierThanNormal =
    winner.source !== "normal" &&
    validNormal !== null &&
    winner.at.getTime() < validNormal.getTime();

  return {
    resetsAt: winner.at,
    remainingMs: Math.max(0, winner.at.getTime() - nowMs),
    source: winner.source,
    label: winner.label,
    scope: winner.scope,
    isEarlierThanNormal,
    isExpiryDeadline: winner.isExpiryDeadline,
    normalResetsAt: validNormal,
    nextScheduledResetAt: winner.isExpiryDeadline
      ? candidates.find((candidate) => !candidate.isExpiryDeadline)?.at ?? null
      : winner.at,
  };
}

/**
 * Auto-removes banked/voucher entries that have been expired or marked used for
 * strictly more than 24 hours (`EXPIRED_RETENTION_MS`). Entries within the 24h
 * grace window remain visible as non-destructive history.
 */
export function pruneExpiredBonusResets(
  entries: readonly AccountBonusReset[] | undefined,
  now: Date,
): AccountBonusReset[] {
  if (!entries || entries.length === 0) return [];
  const cutoffMs = now.getTime() - EXPIRED_RETENTION_MS;
  return entries.filter((item) => {
    if (item.usedAt) {
      const used = parseIso(item.usedAt);
      return used !== null && used.getTime() >= cutoffMs;
    }
    const rawTime =
      item.mode === "scheduled" ? item.scheduledAt : item.expiresAt;
    if (!rawTime) return true;
    const at = parseIso(rawTime);
    return at !== null && at.getTime() >= cutoffMs;
  });
}

/**
 * Auto-removes global reset events that passed more than 24 hours ago.
 */
export function pruneExpiredGlobalResets(
  events: readonly GlobalResetEvent[] | undefined,
  now: Date,
): GlobalResetEvent[] {
  if (!events || events.length === 0) return [];
  const cutoffMs = now.getTime() - EXPIRED_RETENTION_MS;
  return events.filter((ev) => {
    const at = parseIso(ev.resetsAt);
    return at !== null && at.getTime() >= cutoffMs;
  });
}

/**
 * Collects special reset markers (global resets and unused account banked/voucher
 * entries with a timestamp) falling on the same local calendar day as `now` so the
 * Day Reset Chain can display them alongside projected slots.
 */
export function getTodaySpecialResetMarkers(
  account: Pick<AccountConfig, "provider" | "bonusResets">,
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
): TodaySpecialResetMarker[] {
  const markers: TodaySpecialResetMarker[] = [];
  const nowMs = now.getTime();

  for (const ev of globalResets ?? []) {
    if (ev.target !== "all" && ev.target !== account.provider) continue;
    const at = parseIso(ev.resetsAt);
    if (!at || !isSameLocalDay(at, now)) continue;
    markers.push({
      id: `global-${ev.id}`,
      source: "global",
      scope: ev.scope,
      at,
      label: ev.label,
      isPast: at.getTime() <= nowMs,
      isExpiryDeadline: false,
    });
  }

  for (const item of account.bonusResets ?? []) {
    if (item.usedAt) continue;
    const rawTime =
      item.mode === "scheduled" ? item.scheduledAt : item.expiresAt;
    const at = parseIso(rawTime);
    if (!at || !isSameLocalDay(at, now)) continue;
    markers.push({
      id: `bonus-${item.id}`,
      source: item.kind,
      scope: item.scope,
      at,
      label: item.label,
      isPast: at.getTime() <= nowMs,
      isExpiryDeadline: item.mode === "on-demand",
    });
  }

  return markers.sort((a, b) => a.at.getTime() - b.at.getTime());
}
