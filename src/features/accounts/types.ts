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

export interface ShortWindowRuntime {
  startedAt: string | null;
  resetsAt: string | null;
  hitLimitAt: string | null;
  plannedStartAt: string | null;
  todayCompletedSlots: CompletedSlot[];
}

export interface WeeklyWindowRuntime {
  startedAt: string | null;
  resetsAt: string | null;
  hitLimitAt: string | null;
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
  createdAt: string;
}

export interface UserPreferences {
  locale: "en" | "id";
  sleepTime: string;
  wakeTime: string;
  sessionBufferMinutes: 0 | 15 | 30;
  autoSyncWeeklyOnShortStart: boolean;
}

export interface AppStateV1 {
  schemaVersion: 1;
  accounts: AccountConfig[];
  selectedAccountId: string | null;
  preferences: UserPreferences;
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
