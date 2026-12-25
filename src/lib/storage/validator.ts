import {
  DEFAULT_USER_PREFERENCES,
  PROVIDER_PRESETS,
} from "@/features/accounts/presets";
import type {
  AccountBonusReset,
  AccountConfig,
  AccountWorkMode,
  AppStateV1,
  BonusResetKind,
  BonusResetMode,
  CompletedSlot,
  GlobalResetEvent,
  GlobalResetTarget,
  ProviderId,
  QuotaRemainingSnapshot,
  ResetImpactScope,
  RoundingMode,
  SavedSayHiPlanRecord,
  SavedSayHiPlanRowRecord,
  SayHiPlanRowKind,
  UserPreferences,
  WindowTriggerMode,
} from "@/features/accounts/types";
import {
  MAX_SAVED_SAY_HI_PLANS,
  MAX_SAY_HI_PLAN_ROWS,
  pruneExpiredSayHiPlanRecords,
} from "@/features/planner/engine/saved-plans";
import {
  MAX_ACCOUNT_BONUS_RESETS,
  MAX_GLOBAL_RESETS,
  pruneExpiredBonusResets,
  pruneExpiredGlobalResets,
} from "@/features/tracker/engine/effective-reset";
import {
  clampRemainingPct,
} from "@/features/tracker/engine/quota-remaining";
import {
  clampShortDurationMinutes,
  clampWeeklyDurationDays,
} from "@/features/tracker/engine/window-calc";
import { parseClockHHMM } from "@/lib/time/format";
import { sanitizeLauncherUrl } from "@/lib/time/url-safety";
import type { StorageLoadResult } from "./adapter";

const VALID_PROVIDERS = new Set<ProviderId>(["claude", "chatgpt", "antigravity"]);
const VALID_ROUNDINGS = new Set<RoundingMode>(["exact", "floor-hour", "ceil-hour"]);
const VALID_TRIGGERS = new Set<WindowTriggerMode>(["triggered", "fixed"]);
const VALID_WORK_MODES = new Set<AccountWorkMode>([
  "relay",
  "parallel",
  "backup",
]);
const VALID_BUFFERS = new Set<0 | 15 | 30>([0, 15, 30]);
const VALID_IMPACT_SCOPES = new Set<ResetImpactScope>([
  "short",
  "weekly",
  "both",
]);
const VALID_GLOBAL_TARGETS = new Set<GlobalResetTarget>([
  "all",
  "claude",
  "chatgpt",
  "antigravity",
]);
const VALID_BONUS_KINDS = new Set<BonusResetKind>(["banked", "voucher"]);
const VALID_BONUS_MODES = new Set<BonusResetMode>(["scheduled", "on-demand"]);
const VALID_SAY_HI_KINDS = new Set<SayHiPlanRowKind>([
  "say-hi",
  "say-hi-now",
  "active",
  "fixed",
  "blocked",
]);
const VALID_SAY_HI_BLOCKS = new Set<"short" | "weekly" | "both">([
  "short",
  "weekly",
  "both",
]);
const VALID_SAY_HI_ADJUSTMENTS = new Set<"timing" | "rounding" | "scheduled">([
  "timing",
  "rounding",
  "scheduled",
]);
const SAFE_PLAN_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Strips control characters and caps length for user-authored short labels. */
function sanitizeShortLabel(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

/** Sanitizes an optional pool label by stripping control characters and enforcing max length. */
function sanitizePoolName(raw: unknown): string | null {
  return sanitizeShortLabel(raw, 24);
}

function sanitizeBonusResets(
  raw: unknown,
  fallbackNow: Date,
): AccountBonusReset[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const valid: AccountBonusReset[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || !item.id.trim()) continue;
    const id = item.id.trim().slice(0, 64);
    if (seen.has(id)) continue;
    const kind =
      typeof item.kind === "string" &&
      VALID_BONUS_KINDS.has(item.kind as BonusResetKind)
        ? (item.kind as BonusResetKind)
        : "voucher";
    const mode =
      typeof item.mode === "string" &&
      VALID_BONUS_MODES.has(item.mode as BonusResetMode)
        ? (item.mode as BonusResetMode)
        : "scheduled";
    const scope =
      typeof item.scope === "string" &&
      VALID_IMPACT_SCOPES.has(item.scope as ResetImpactScope)
        ? (item.scope as ResetImpactScope)
        : "both";
    const scheduledAt = sanitizeIso(item.scheduledAt);
    const expiresAt = sanitizeIso(item.expiresAt);
    if (mode === "scheduled" && !scheduledAt) continue;

    seen.add(id);
    valid.push({
      id,
      kind,
      mode,
      scope,
      scheduledAt: mode === "scheduled" ? scheduledAt : null,
      expiresAt: mode === "on-demand" ? expiresAt : null,
      label: sanitizeShortLabel(item.label, 40),
      usedAt: sanitizeIso(item.usedAt),
      createdAt: sanitizeIso(item.createdAt) ?? fallbackNow.toISOString(),
    });
  }
  return pruneExpiredBonusResets(valid, fallbackNow).slice(
    0,
    MAX_ACCOUNT_BONUS_RESETS,
  );
}

function sanitizeGlobalResets(
  raw: unknown,
  fallbackNow: Date,
): GlobalResetEvent[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const valid: GlobalResetEvent[] = [];
  for (const item of raw.slice(0, 20)) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || !item.id.trim()) continue;
    const id = item.id.trim().slice(0, 64);
    if (seen.has(id)) continue;
    const target =
      typeof item.target === "string" &&
      VALID_GLOBAL_TARGETS.has(item.target as GlobalResetTarget)
        ? (item.target as GlobalResetTarget)
        : null;
    const resetsAt = sanitizeIso(item.resetsAt);
    if (!target || !resetsAt) continue;
    const scope =
      typeof item.scope === "string" &&
      VALID_IMPACT_SCOPES.has(item.scope as ResetImpactScope)
        ? (item.scope as ResetImpactScope)
        : "both";

    seen.add(id);
    valid.push({
      id,
      target,
      scope,
      resetsAt,
      label: sanitizeShortLabel(item.label, 40),
      createdAt: sanitizeIso(item.createdAt) ?? fallbackNow.toISOString(),
    });
  }
  return pruneExpiredGlobalResets(valid, fallbackNow).slice(
    0,
    MAX_GLOBAL_RESETS,
  );
}

function sanitizeSayHiPlanRow(raw: unknown): SavedSayHiPlanRowRecord | null {
  if (!isRecord(raw) || !isRecord(raw.account)) return null;
  const rawId = typeof raw.account.id === "string" ? raw.account.id.trim() : "";
  const label = sanitizeShortLabel(raw.account.label, 40);
  const provider =
    typeof raw.account.provider === "string" &&
    VALID_PROVIDERS.has(raw.account.provider as ProviderId)
      ? (raw.account.provider as ProviderId)
      : null;
  const kind =
    typeof raw.kind === "string" &&
    VALID_SAY_HI_KINDS.has(raw.kind as SayHiPlanRowKind)
      ? (raw.kind as SayHiPlanRowKind)
      : null;
  const targetResetAt = sanitizeIso(raw.targetResetAt);
  if (!rawId || !label || !provider || !kind || !targetResetAt) return null;

  const pingAt = raw.pingAt === null || raw.pingAt === undefined ? null : sanitizeIso(raw.pingAt);
  const resetAt = raw.resetAt === null || raw.resetAt === undefined ? null : sanitizeIso(raw.resetAt);
  const unlockAt = raw.unlockAt === null || raw.unlockAt === undefined ? null : sanitizeIso(raw.unlockAt);
  if ((raw.pingAt != null && !pingAt) || (raw.resetAt != null && !resetAt) || (raw.unlockAt != null && !unlockAt)) {
    return null;
  }
  if ((kind === "say-hi" || kind === "say-hi-now") && (!pingAt || !resetAt)) {
    return null;
  }

  const block =
    typeof raw.block === "string" &&
    VALID_SAY_HI_BLOCKS.has(raw.block as "short" | "weekly" | "both")
      ? (raw.block as "short" | "weekly" | "both")
      : undefined;
  const adjustment =
    typeof raw.adjustment === "string" &&
    VALID_SAY_HI_ADJUSTMENTS.has(raw.adjustment as "timing" | "rounding" | "scheduled")
      ? (raw.adjustment as "timing" | "rounding" | "scheduled")
      : undefined;
  const quotaPct =
    typeof raw.quotaPct === "number" &&
    Number.isFinite(raw.quotaPct) &&
    raw.quotaPct >= 0 &&
    raw.quotaPct <= 100
      ? clampRemainingPct(raw.quotaPct)
      : undefined;

  return {
    account: { id: rawId.slice(0, 64), label, provider },
    kind,
    pingAt,
    resetAt,
    unlockAt,
    targetResetAt,
    ...(block ? { block } : {}),
    ...(adjustment ? { adjustment } : {}),
    ...(raw.staggerMissed === true ? { staggerMissed: true } : {}),
    ...(quotaPct !== undefined ? { quotaPct } : {}),
  };
}

function sanitizeSayHiPlans(
  raw: unknown,
  fallbackNow: Date,
): SavedSayHiPlanRecord[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const valid: SavedSayHiPlanRecord[] = [];
  for (const item of raw.slice(0, MAX_SAVED_SAY_HI_PLANS * 2)) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || !SAFE_PLAN_ID.test(item.id.trim())) continue;
    const id = item.id.trim();
    if (seen.has(id)) continue;
    const workAt = sanitizeIso(item.workAt);
    const savedAt = sanitizeIso(item.savedAt);
    if (!workAt || !savedAt || !Array.isArray(item.rows) || item.rows.length === 0) {
      continue;
    }
    const rows: SavedSayHiPlanRowRecord[] = [];
    for (const rawRow of item.rows.slice(0, MAX_SAY_HI_PLAN_ROWS)) {
      const cleanRow = sanitizeSayHiPlanRow(rawRow);
      if (cleanRow) rows.push(cleanRow);
    }
    if (rows.length === 0) continue;

    seen.add(id);
    valid.push({ id, workAt, savedAt, rows });
  }
  return pruneExpiredSayHiPlanRecords(valid, fallbackNow)
    .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
    .slice(0, MAX_SAVED_SAY_HI_PLANS);
}

export function createDefaultAppState(now: Date = new Date()): AppStateV1 {
  return {
    schemaVersion: 1,
    accounts: [],
    selectedAccountId: null,
    preferences: { ...DEFAULT_USER_PREFERENCES },
    updatedAt: now.toISOString(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeIso(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function sanitizeQuotaSnapshot(raw: unknown): QuotaRemainingSnapshot | undefined {
  if (!isRecord(raw)) return undefined;
  if (typeof raw.remainingPct !== "number" || !Number.isFinite(raw.remainingPct)) {
    return undefined;
  }
  const updatedAt = sanitizeIso(raw.updatedAt);
  if (!updatedAt) return undefined;
  return {
    remainingPct: clampRemainingPct(raw.remainingPct),
    updatedAt,
  };
}

function sanitizeCompletedSlots(raw: unknown): CompletedSlot[] {
  if (!Array.isArray(raw)) return [];
  const valid: CompletedSlot[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!isRecord(item)) continue;
    const startedAt = sanitizeIso(item.startedAt);
    const endedAt = sanitizeIso(item.endedAt);
    if (!startedAt || !endedAt) continue;
    valid.push({
      startedAt,
      endedAt,
      hitLimitAt: sanitizeIso(item.hitLimitAt),
    });
  }
  return valid;
}

function sanitizeAccount(raw: unknown, fallbackNow: Date): AccountConfig | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || !raw.id.trim()) return null;
  if (typeof raw.provider !== "string" || !VALID_PROVIDERS.has(raw.provider as ProviderId)) {
    return null;
  }

  const provider = raw.provider as ProviderId;
  const preset = PROVIDER_PRESETS[provider];
  const label =
    typeof raw.label === "string" && raw.label.trim()
      ? raw.label.trim().slice(0, 40)
      : preset.defaultLabel;

  const rawShortRule = isRecord(raw.shortRule) ? raw.shortRule : {};
  const rawWeeklyRule = isRecord(raw.weeklyRule) ? raw.weeklyRule : {};
  const rawState = isRecord(raw.state) ? raw.state : {};
  const rawShortRuntime = isRecord(rawState.short) ? rawState.short : {};
  const rawWeeklyRuntime = isRecord(rawState.weekly) ? rawState.weekly : {};

  const bonusResets = sanitizeBonusResets(raw.bonusResets, fallbackNow);

  const shortQuota = sanitizeQuotaSnapshot(rawShortRuntime.quota);
  const weeklyQuota = sanitizeQuotaSnapshot(rawWeeklyRuntime.quota);

  return {
    id: raw.id.trim().slice(0, 64),
    provider,
    label,
    launcherUrl: sanitizeLauncherUrl(
      typeof raw.launcherUrl === "string" ? raw.launcherUrl : null,
    ),
    shortRule: {
      durationMinutes: clampShortDurationMinutes(
        typeof rawShortRule.durationMinutes === "number"
          ? rawShortRule.durationMinutes
          : preset.shortRule.durationMinutes,
      ),
      triggerMode:
        typeof rawShortRule.triggerMode === "string" &&
        VALID_TRIGGERS.has(rawShortRule.triggerMode as WindowTriggerMode)
          ? (rawShortRule.triggerMode as WindowTriggerMode)
          : preset.shortRule.triggerMode,
      rounding:
        typeof rawShortRule.rounding === "string" &&
        VALID_ROUNDINGS.has(rawShortRule.rounding as RoundingMode)
          ? (rawShortRule.rounding as RoundingMode)
          : preset.shortRule.rounding,
    },
    weeklyRule: {
      enabled:
        typeof rawWeeklyRule.enabled === "boolean"
          ? rawWeeklyRule.enabled
          : preset.weeklyRule.enabled,
      durationDays: clampWeeklyDurationDays(
        typeof rawWeeklyRule.durationDays === "number"
          ? rawWeeklyRule.durationDays
          : preset.weeklyRule.durationDays,
      ),
      triggerMode:
        typeof rawWeeklyRule.triggerMode === "string" &&
        VALID_TRIGGERS.has(rawWeeklyRule.triggerMode as WindowTriggerMode)
          ? (rawWeeklyRule.triggerMode as WindowTriggerMode)
          : preset.weeklyRule.triggerMode,
    },
    state: {
      short: {
        startedAt: sanitizeIso(rawShortRuntime.startedAt),
        resetsAt: sanitizeIso(rawShortRuntime.resetsAt),
        hitLimitAt: sanitizeIso(rawShortRuntime.hitLimitAt),
        plannedStartAt: sanitizeIso(rawShortRuntime.plannedStartAt),
        todayCompletedSlots: sanitizeCompletedSlots(
          rawShortRuntime.todayCompletedSlots,
        ),
        ...(shortQuota ? { quota: shortQuota } : {}),
      },
      weekly: {
        startedAt: sanitizeIso(rawWeeklyRuntime.startedAt),
        resetsAt: sanitizeIso(rawWeeklyRuntime.resetsAt),
        hitLimitAt: sanitizeIso(rawWeeklyRuntime.hitLimitAt),
        ...(weeklyQuota ? { quota: weeklyQuota } : {}),
      },
    },
    workMode:
      typeof raw.workMode === "string" &&
      VALID_WORK_MODES.has(raw.workMode as AccountWorkMode)
        ? (raw.workMode as AccountWorkMode)
        : "relay",
    poolName: sanitizePoolName(raw.poolName),
    ...(bonusResets.length > 0 ? { bonusResets } : {}),
    createdAt: sanitizeIso(raw.createdAt) ?? fallbackNow.toISOString(),
  };
}

function sanitizePreferences(raw: unknown): UserPreferences {
  if (!isRecord(raw)) return { ...DEFAULT_USER_PREFERENCES };

  const locale = raw.locale === "id" ? "id" : "en";
  const sleepTime =
    typeof raw.sleepTime === "string" && parseClockHHMM(raw.sleepTime)
      ? raw.sleepTime.trim()
      : DEFAULT_USER_PREFERENCES.sleepTime;
  const wakeTime =
    typeof raw.wakeTime === "string" && parseClockHHMM(raw.wakeTime)
      ? raw.wakeTime.trim()
      : DEFAULT_USER_PREFERENCES.wakeTime;
  const sessionBufferMinutes =
    typeof raw.sessionBufferMinutes === "number" &&
    VALID_BUFFERS.has(raw.sessionBufferMinutes as 0 | 15 | 30)
      ? (raw.sessionBufferMinutes as 0 | 15 | 30)
      : DEFAULT_USER_PREFERENCES.sessionBufferMinutes;
  const autoSyncWeeklyOnShortStart =
    typeof raw.autoSyncWeeklyOnShortStart === "boolean"
      ? raw.autoSyncWeeklyOnShortStart
      : DEFAULT_USER_PREFERENCES.autoSyncWeeklyOnShortStart;

  return {
    locale,
    sleepTime,
    wakeTime,
    sessionBufferMinutes,
    autoSyncWeeklyOnShortStart,
  };
}

/**
 * Parses and sanitizes untrusted `localStorage` JSON into a valid `AppStateV1`.
 * Falls back safely to a clean default state with `recoveredFromCorruption: true`
 * when JSON is malformed or schema validation fails.
 */
export function validateAndNormalizeState(
  rawJson: string | null,
  now: Date = new Date(),
): StorageLoadResult {
  if (rawJson === null) {
    return {
      state: createDefaultAppState(now),
      recoveredFromCorruption: false,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      state: createDefaultAppState(now),
      recoveredFromCorruption: true,
    };
  }

  // Older clients allowed more than 20 accounts. Reject oversized payloads as a
  // whole instead of silently truncating the next save or backup.
  if (
    !isRecord(parsed) || parsed.schemaVersion !== 1 ||
    !Array.isArray(parsed.accounts) || parsed.accounts.length > 100
  ) {
    return {
      state: createDefaultAppState(now),
      recoveredFromCorruption: true,
    };
  }

  const seenIds = new Set<string>();
  const accounts: AccountConfig[] = [];
  for (const item of parsed.accounts) {
    const clean = sanitizeAccount(item, now);
    if (!clean || seenIds.has(clean.id)) {
      // Do not promote a partial recovery to a complete backup on the next save.
      return { state: createDefaultAppState(now), recoveredFromCorruption: true };
    }
    seenIds.add(clean.id);
    accounts.push(clean);
  }

  const rawSelected =
    typeof parsed.selectedAccountId === "string" ? parsed.selectedAccountId : null;
  const selectedAccountId =
    rawSelected && seenIds.has(rawSelected)
      ? rawSelected
      : accounts[0]?.id ?? null;

  const globalResets = sanitizeGlobalResets(parsed.globalResets, now);
  const sayHiPlans = sanitizeSayHiPlans(parsed.sayHiPlans, now);

  return {
    state: {
      schemaVersion: 1,
      accounts,
      selectedAccountId,
      preferences: sanitizePreferences(parsed.preferences),
      ...(globalResets.length > 0 ? { globalResets } : {}),
      ...(sayHiPlans.length > 0 ? { sayHiPlans } : {}),
      updatedAt: sanitizeIso(parsed.updatedAt) ?? now.toISOString(),
    },
    recoveredFromCorruption: false,
  };
}
