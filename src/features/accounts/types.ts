export type ProviderId = "claude" | "chatgpt" | "antigravity";

export type RoundingMode = "exact" | "floor-hour" | "ceil-hour";

export type WindowTriggerMode = "triggered" | "fixed";

/** Multi-account coordination mode for an account within its pool. */
export type AccountWorkMode = "relay" | "parallel" | "backup";

export type DerivedWindowStatus =
  | "READY"
  | "ACTIVE"
  | "RESET_SOON"
  | "HIT_LIMIT";

/** Quota windows covered by a global, banked, or voucher reset event. */
export type ResetImpactScope = "short" | "weekly" | "both";

/** Target scope of a global reset event: all accounts or a single provider. */
export type GlobalResetTarget = "all" | ProviderId;

/**
 * Provider-wide or workspace-wide scheduled reset event (e.g. a 7d+5h global reset).
 * Functions as a non-destructive timing indicator so users can spot the nearest reset.
 */
export interface GlobalResetEvent {
  id: string;
  target: GlobalResetTarget;
  scope: ResetImpactScope;
  /** ISO-8601 timestamp when the global reset occurs. */
  resetsAt: string;
  /** Optional short label (e.g. "Weekend global reset"). */
  label: string | null;
  createdAt: string;
}

/** Distinguishes banked refresh reserves from one-time voucher resets. */
export type BonusResetKind = "banked" | "voucher";

/**
 * - `scheduled`: occurs at a known timestamp and enters nearest-reset comparison.
 * - `on-demand`: usable manually at any time, with an optional expiration timestamp.
 */
export type BonusResetMode = "scheduled" | "on-demand";

/** Per-account banked reset or voucher reset indicator. */
export interface AccountBonusReset {
  id: string;
  kind: BonusResetKind;
  mode: BonusResetMode;
  scope: ResetImpactScope;
  /** ISO-8601 timestamp when a scheduled reset occurs (`null` for `on-demand`). */
  scheduledAt: string | null;
  /** Optional ISO-8601 expiration deadline for an `on-demand` entry. */
  expiresAt: string | null;
  /** Optional short label (e.g. "7d+5h voucher"). */
  label: string | null;
  /** ISO-8601 timestamp when the user marked this entry as used (`null` while active). */
  usedAt: string | null;
  createdAt: string;
}

export interface ShortWindowRule {
  /** Duration in minutes (e.g., 300 for 5h, 180 for 3h). Valid range: 30..1440 */
  durationMinutes: number;
  /** "triggered" waits for first message (anti auto-loop); "fixed" auto-advances */
  triggerMode: WindowTriggerMode;
  rounding: RoundingMode;
}

export interface WeeklyWindowRule {
  enabled: boolean;
  /** Duration in days (default 7). Valid range: 1..30 */
  durationDays: number;
  triggerMode: WindowTriggerMode;
}

export interface CompletedSlot {
  startedAt: string;
  endedAt: string;
  hitLimitAt?: string | null;
}

/**
 * Manual remaining-quota snapshot reported by the user for a short or weekly window.
 * Stored as remaining percentage (`100` = full, `0` = exhausted) alongside its check-in time.
 */
export interface QuotaRemainingSnapshot {
  /** Remaining quota percentage in `[0, 100]` (`100` = full, `0` = exhausted). */
  remainingPct: number;
  /** ISO-8601 timestamp when the user last recorded this percentage. */
  updatedAt: string;
}

export interface ShortWindowRuntime {
  startedAt: string | null;
  resetsAt: string | null;
  hitLimitAt: string | null;
  plannedStartAt: string | null;
  todayCompletedSlots: CompletedSlot[];
  /** Optional user-reported remaining percentage for the active short window. */
  quota?: QuotaRemainingSnapshot;
}

export interface WeeklyWindowRuntime {
  startedAt: string | null;
  resetsAt: string | null;
  hitLimitAt: string | null;
  /** Optional user-reported remaining percentage for the active 7-day window. */
  quota?: QuotaRemainingSnapshot;
}

export interface AccountWindowState {
  short: ShortWindowRuntime;
  weekly: WeeklyWindowRuntime;
}

export interface AccountConfig {
  id: string;
  provider: ProviderId;
  label: string;
  launcherUrl: string | null;
  shortRule: ShortWindowRule;
  weeklyRule: WeeklyWindowRule;
  state: AccountWindowState;
  /** Optional multi-account strategy mode (defaults to `"relay"` when omitted). */
  workMode?: AccountWorkMode;
  /** Optional user-defined pool label for grouping 3+ accounts (`null` = default pool). */
  poolName?: string | null;
  /** Optional per-account banked or voucher reset indicators. */
  bonusResets?: AccountBonusReset[];
  createdAt: string;
}

export interface UserPreferences {
  locale: "en" | "id";
  sleepTime: string;
  wakeTime: string;
  sessionBufferMinutes: 0 | 15 | 30;
  autoSyncWeeklyOnShortStart: boolean;
}

export type SayHiPlanRowKind =
  | "say-hi"
  | "say-hi-now"
  | "active"
  | "fixed"
  | "blocked";

/** Serialized row inside a saved Say Hi plan stored in `AppStateV1` for Sync & Backup. */
export interface SavedSayHiPlanRowRecord {
  account: Pick<AccountConfig, "id" | "label" | "provider">;
  kind: SayHiPlanRowKind;
  pingAt: string | null;
  resetAt: string | null;
  unlockAt: string | null;
  targetResetAt: string;
  block?: "weekly" | "short" | "both";
  adjustment?: "timing" | "rounding" | "scheduled";
  staggerMissed?: boolean;
  quotaPct?: number;
}

/** Serialized Say Hi plan snapshot synchronized across devices via `AppStateV1`. */
export interface SavedSayHiPlanRecord {
  id: string;
  workAt: string;
  savedAt: string;
  rows: SavedSayHiPlanRowRecord[];
}

export interface AppStateV1 {
  schemaVersion: 1;
  accounts: AccountConfig[];
  selectedAccountId: string | null;
  preferences: UserPreferences;
  /** Optional provider-wide or workspace-wide scheduled global reset events. */
  globalResets?: GlobalResetEvent[];
  /** Optional upcoming Say Hi planner schedules synced across devices and backups. */
  sayHiPlans?: SavedSayHiPlanRecord[];
  updatedAt: string;
}

export interface ProviderPreset {
  provider: ProviderId;
  defaultLabel: string;
  displayName: string;
  launcherUrl: string | null;
  shortRule: ShortWindowRule;
  weeklyRule: WeeklyWindowRule;
}
