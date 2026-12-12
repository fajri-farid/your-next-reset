import type {
  AccountBonusReset,
  AppStateV1,
  BonusResetKind,
  BonusResetMode,
  GlobalResetEvent,
  GlobalResetTarget,
  ResetImpactScope,
} from "@/features/accounts/types";
import {
  MAX_ACCOUNT_BONUS_RESETS,
  MAX_GLOBAL_RESETS,
  pruneExpiredBonusResets,
  pruneExpiredGlobalResets,
} from "@/features/tracker/engine/effective-reset";

export interface GlobalResetDraftInput {
  target: GlobalResetTarget;
  scope: ResetImpactScope;
  resetsAt: Date;
  label?: string | null;
}

export interface AccountBonusResetDraftInput {
  kind: BonusResetKind;
  mode: BonusResetMode;
  scope: ResetImpactScope;
  scheduledAt?: Date | null;
  expiresAt?: Date | null;
  label?: string | null;
}

function sanitizeLabel(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 40);
  return cleaned.length > 0 ? cleaned : null;
}

function makeEventId(prefix: string, now: Date): string {
  return `${prefix}-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Adds a provider-wide or workspace-wide scheduled global reset event after
 * auto-pruning events expired for > 24h. Returns `event: null` when already at
 * `MAX_GLOBAL_RESETS` so the UI can alert the user instead of silently dropping it.
 */
export function addGlobalResetState(
  prev: AppStateV1,
  draft: GlobalResetDraftInput,
  now: Date = new Date(),
): { next: AppStateV1; event: GlobalResetEvent | null; limitReached: boolean } {
  const existing = pruneExpiredGlobalResets(prev.globalResets, now);
  if (existing.length >= MAX_GLOBAL_RESETS) {
    return {
      event: null,
      limitReached: true,
      next: { ...prev, globalResets: existing },
    };
  }

  const event: GlobalResetEvent = {
    id: makeEventId("global", now),
    target: draft.target,
    scope: draft.scope,
    resetsAt: draft.resetsAt.toISOString(),
    label: sanitizeLabel(draft.label),
    createdAt: now.toISOString(),
  };

  const nextEvents = [...existing, event].sort(
    (a, b) => new Date(a.resetsAt).getTime() - new Date(b.resetsAt).getTime(),
  );

  return {
    event,
    limitReached: false,
    next: {
      ...prev,
      globalResets: nextEvents,
    },
  };
}

/** Removes a global reset event by ID. */
export function deleteGlobalResetState(
  prev: AppStateV1,
  eventId: string,
): AppStateV1 {
  const existing = prev.globalResets ?? [];
  return {
    ...prev,
    globalResets: existing.filter((ev) => ev.id !== eventId),
  };
}

/**
 * Appends a per-account banked or voucher reset entry after auto-pruning entries
 * expired/used for > 24h. Returns `limitReached: true` when already at
 * `MAX_ACCOUNT_BONUS_RESETS` so the UI can alert the user explicitly.
 */
export function addAccountBonusResetState(
  prev: AppStateV1,
  accountId: string,
  draft: AccountBonusResetDraftInput,
  now: Date = new Date(),
): { next: AppStateV1; entry: AccountBonusReset | null; limitReached: boolean } {
  if (draft.mode === "scheduled" && !draft.scheduledAt) {
    return { next: prev, entry: null, limitReached: false };
  }

  let created: AccountBonusReset | null = null;
  let limitReached = false;

  const accounts = prev.accounts.map((acc) => {
    if (acc.id !== accountId) return acc;
    const existing = pruneExpiredBonusResets(acc.bonusResets, now);
    if (existing.length >= MAX_ACCOUNT_BONUS_RESETS) {
      limitReached = true;
      return {
        ...acc,
        bonusResets: existing,
      };
    }

    const entry: AccountBonusReset = {
      id: makeEventId(draft.kind, now),
      kind: draft.kind,
      mode: draft.mode,
      scope: draft.scope,
      scheduledAt:
        draft.mode === "scheduled" && draft.scheduledAt
          ? draft.scheduledAt.toISOString()
          : null,
      expiresAt:
        draft.mode === "on-demand" && draft.expiresAt
          ? draft.expiresAt.toISOString()
          : null,
      label: sanitizeLabel(draft.label),
      usedAt: null,
      createdAt: now.toISOString(),
    };
    created = entry;
    return {
      ...acc,
      bonusResets: [...existing, entry],
    };
  });

  return {
    entry: created,
    limitReached,
    next: {
      ...prev,
      accounts,
    },
  };
}

/**
 * Marks a per-account banked/voucher reset as used (non-destructive: leaves normal
 * window timers untouched so the user retains full control).
 */
export function markBonusResetUsedState(
  prev: AppStateV1,
  accountId: string,
  bonusId: string,
  now: Date = new Date(),
): AppStateV1 {
  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;
      const existing = acc.bonusResets ?? [];
      return {
        ...acc,
        bonusResets: existing.map((item) =>
          item.id === bonusId
            ? { ...item, usedAt: now.toISOString() }
            : item,
        ),
      };
    }),
  };
}

/** Removes a per-account banked/voucher reset entry by ID. */
export function deleteAccountBonusResetState(
  prev: AppStateV1,
  accountId: string,
  bonusId: string,
): AppStateV1 {
  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;
      const existing = acc.bonusResets ?? [];
      return {
        ...acc,
        bonusResets: existing.filter((item) => item.id !== bonusId),
      };
    }),
  };
}
