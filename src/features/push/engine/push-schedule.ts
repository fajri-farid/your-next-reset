import type {
  AccountConfig,
  GlobalResetEvent,
  ProviderId,
  SavedSayHiPlanRecord,
} from "@/features/accounts/types";
import { collectPlannedSayHiActions } from "@/features/planner/engine/saved-plans";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import {
  getActiveAccountBonusResets,
  getUpcomingGlobalResets,
} from "@/features/tracker/engine/effective-reset";

/** Lead time for "resets soon" push alerts. Separate from the 30m/6h UI `RESET_SOON` badge. */
export const PUSH_SOON_LEAD_MS = 5 * 60 * 1000;
/** Lead time before an unused on-demand voucher or banked reset expires. */
export const BONUS_EXPIRY_LEAD_MS = 24 * 60 * 60 * 1000;
/** Default look-ahead window for generated events (the server only publishes the next 7 days). */
export const DEFAULT_PUSH_HORIZON_MS = 30 * 24 * 60 * 60 * 1000;
/** Upper bound of grouped notices per upload, mirrored by server-side validation. */
export const MAX_PUSH_NOTICES = 200;
/** Upper bound of items merged into a single notification. */
export const MAX_ITEMS_PER_NOTICE = 8;

const MS_PER_MINUTE = 60 * 1000;
const SAFE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const PUSH_EVENT_KINDS = [
  "short-soon",
  "short-ready",
  "weekly-soon",
  "weekly-ready",
  "bonus-expiring",
  "global-soon",
  "global-ready",
  "bonus-scheduled",
  "say-hi-ping",
] as const;

export type PushEventKind = (typeof PUSH_EVENT_KINDS)[number];

/**
 * One reason to notify. Holds only random identifiers, never user-entered labels:
 * the service worker resolves display names from local device storage.
 */
export interface PushItem {
  kind: PushEventKind;
  /** Account, bonus-reset, or global-reset identifier that produced this item. */
  refId: string;
  /** Owning account (`null` for workspace-wide global resets). */
  accountId: string | null;
  /** Provider for name fallback (`null` for global resets targeting all accounts). */
  providerId: ProviderId | null;
}

/** A single scheduled notification: every item that fires within the same minute. */
export interface PushNotice {
  /** Deterministic key unique within one schedule (`t<fireAtMs>`). */
  key: string;
  /** Epoch milliseconds of the last included item in this notice. */
  fireAtMs: number;
  items: PushItem[];
}

/** Ungrouped item with its own fire time, before minute grouping. */
export interface TimedItem extends PushItem {
  fireAtMs: number;
}

function parseMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function pushWindowItems(
  out: TimedItem[],
  account: AccountConfig,
  resetsAt: Date | null,
  soonKind: PushEventKind,
  readyKind: PushEventKind,
) {
  if (!resetsAt) return;
  const base = { refId: account.id, accountId: account.id, providerId: account.provider };
  const resetMs = resetsAt.getTime();
  out.push({ ...base, kind: readyKind, fireAtMs: resetMs });
  out.push({ ...base, kind: soonKind, fireAtMs: resetMs - PUSH_SOON_LEAD_MS });
}

function collectAccountItems(
  account: AccountConfig,
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
): TimedItem[] {
  const out: TimedItem[] = [];
  const availability = deriveAccountAvailability(account, globalResets, now);
  const shortResetsAt = availability.shortDerived.resetsAt;
  const weeklyResetsAt = availability.weeklyDerived.enabled
    ? availability.weeklyDerived.resetsAt
    : null;

  // A short reset is not "ready" while the weekly quota stays blocked past it.
  const weeklyUnlock = availability.effectiveWeekly.isExpiryDeadline
    ? weeklyResetsAt : availability.effectiveWeekly.resetsAt;
  const shortHiddenByWeekly =
    availability.weeklyBlocked &&
    shortResetsAt !== null &&
    (weeklyUnlock === null || weeklyUnlock.getTime() > shortResetsAt.getTime());
  if (!shortHiddenByWeekly) {
    pushWindowItems(out, account, shortResetsAt, "short-soon", "short-ready");
  }
  pushWindowItems(out, account, weeklyResetsAt, "weekly-soon", "weekly-ready");

  for (const bonus of getActiveAccountBonusResets(account, now)) {
    const base = { refId: bonus.id, accountId: account.id, providerId: account.provider };
    if (bonus.mode === "scheduled") {
      const at = parseMs(bonus.scheduledAt);
      if (at !== null) out.push({ ...base, kind: "bonus-scheduled", fireAtMs: at });
    } else {
      const expires = parseMs(bonus.expiresAt);
      if (expires !== null) {
        out.push({ ...base, kind: "bonus-expiring", fireAtMs: expires - BONUS_EXPIRY_LEAD_MS });
      }
    }
  }
  return out;
}

function collectGlobalItems(
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
): TimedItem[] {
  const out: TimedItem[] = [];
  for (const event of getUpcomingGlobalResets(globalResets, now)) {
    const at = parseMs(event.resetsAt);
    if (at === null) continue;
    const base = {
      refId: event.id,
      accountId: null,
      providerId: event.target === "all" ? null : event.target,
    };
    out.push({ ...base, kind: "global-ready", fireAtMs: at });
    out.push({ ...base, kind: "global-soon", fireAtMs: at - PUSH_SOON_LEAD_MS });
  }
  return out;
}

function collectSayHiItems(
  sayHiPlans: readonly SavedSayHiPlanRecord[] | undefined,
  accounts: readonly AccountConfig[],
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date,
): TimedItem[] {
  const actions = collectPlannedSayHiActions({
    sayHiPlans,
    accounts,
    globalResets,
    now,
  });
  const out: TimedItem[] = [];
  for (const action of actions) {
    // Skip deleted accounts and accounts that already cover the planned work start.
    if (!action.liveAccount || action.isSatisfied) continue;
    out.push({
      kind: "say-hi-ping",
      refId: action.planId,
      accountId: action.accountId,
      providerId: action.provider,
      fireAtMs: action.pingAt.getTime(),
    });
  }
  return out;
}

/**
 * Merges items firing within the same wall-clock minute into one notice so several
 * accounts resetting together produce a single notification (and a single delivery).
 */
export function groupPushItemsByMinute(items: readonly TimedItem[]): PushNotice[] {
  const sorted = [...items].sort((a, b) => a.fireAtMs - b.fireAtMs);
  const notices: PushNotice[] = [];
  let currentMinute = Number.NaN;

  for (const { fireAtMs, ...item } of sorted) {
    const minute = Math.floor(fireAtMs / MS_PER_MINUTE);
    const last = notices[notices.length - 1];
    if (last && minute === currentMinute) {
      if (last.items.length < MAX_ITEMS_PER_NOTICE) {
        // Never announce a grouped account as ready before its own reset.
        last.items.push(item);
        last.fireAtMs = fireAtMs;
        last.key = "t" + fireAtMs;
      }
      continue;
    }
    currentMinute = minute;
    notices.push({ key: `t${fireAtMs}`, fireAtMs, items: [item] });
  }
  return notices;
}

/**
 * Builds the upcoming push notification schedule (T1–T7) from local app state.
 *
 * Invariants:
 * - Pure and deterministic: the same state and `now` always yield the same notices, so
 *   any device in a sync room can upload an equivalent schedule.
 * - Honest windows: only the next reset of each window is scheduled. A `triggered`
 *   window that already returned to `READY` produces nothing until it is started again,
 *   and `fixed` windows are re-armed whenever the app recomputes the schedule.
 * - Items whose fire time already passed, or that fall outside `horizonMs`, are dropped.
 * - Items with identifiers outside `[A-Za-z0-9_-]{1,64}` are skipped to match server validation.
 */
export function buildPushSchedule(input: {
  accounts: readonly AccountConfig[];
  globalResets?: readonly GlobalResetEvent[];
  sayHiPlans?: readonly SavedSayHiPlanRecord[];
  now: Date;
  horizonMs?: number;
}): PushNotice[] {
  const nowMs = input.now.getTime();
  const horizonEnd = nowMs + (input.horizonMs ?? DEFAULT_PUSH_HORIZON_MS);

  const items = [
    ...input.accounts.flatMap((account) =>
      collectAccountItems(account, input.globalResets, input.now),
    ),
    ...collectGlobalItems(input.globalResets, input.now),
    ...collectSayHiItems(input.sayHiPlans, input.accounts, input.globalResets, input.now),
  ].filter(
    (item) =>
      item.fireAtMs > nowMs &&
      item.fireAtMs <= horizonEnd &&
      SAFE_ID_PATTERN.test(item.refId) &&
      (item.accountId === null || SAFE_ID_PATTERN.test(item.accountId)),
  );

  return groupPushItemsByMinute(items).slice(0, MAX_PUSH_NOTICES);
}

/**
 * Stable fingerprint of a schedule used to skip redundant uploads and re-publishing.
 */
export function fingerprintPushSchedule(notices: readonly PushNotice[]): string {
  return notices
    .map(
      (notice) =>
        `${notice.key}=${notice.items
          .map((item) => `${item.kind}/${item.refId}/${item.accountId ?? ""}/${item.providerId ?? ""}`)
          .join(",")}`,
    )
    .join(";");
}
