import {
  DEFAULT_USER_PREFERENCES,
  PROVIDER_PRESETS,
} from "@/features/accounts/presets";
import type {
  AccountConfig,
  AccountWorkMode,
  AppStateV1,
  CompletedSlot,
  ProviderId,
  RoundingMode,
  UserPreferences,
  WindowTriggerMode,
} from "@/features/accounts/types";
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

/** Sanitizes an optional pool label by stripping control characters and enforcing max length. */
function sanitizePoolName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 24);
  return cleaned.length > 0 ? cleaned : null;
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
      },
      weekly: {
        startedAt: sanitizeIso(rawWeeklyRuntime.startedAt),
        resetsAt: sanitizeIso(rawWeeklyRuntime.resetsAt),
        hitLimitAt: sanitizeIso(rawWeeklyRuntime.hitLimitAt),
      },
    },
    workMode:
      typeof raw.workMode === "string" &&
      VALID_WORK_MODES.has(raw.workMode as AccountWorkMode)
        ? (raw.workMode as AccountWorkMode)
        : "relay",
    poolName: sanitizePoolName(raw.poolName),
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
  if (!rawJson) {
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

  if (!isRecord(parsed) || parsed.schemaVersion !== 1 || !Array.isArray(parsed.accounts)) {
    return {
      state: createDefaultAppState(now),
      recoveredFromCorruption: true,
    };
  }

  const seenIds = new Set<string>();
  const accounts: AccountConfig[] = [];
  for (const item of parsed.accounts.slice(0, 20)) {
    const clean = sanitizeAccount(item, now);
    if (!clean || seenIds.has(clean.id)) continue;
    seenIds.add(clean.id);
    accounts.push(clean);
  }

  const rawSelected =
    typeof parsed.selectedAccountId === "string" ? parsed.selectedAccountId : null;
  const selectedAccountId =
    rawSelected && seenIds.has(rawSelected)
      ? rawSelected
      : accounts[0]?.id ?? null;

  return {
    state: {
      schemaVersion: 1,
      accounts,
      selectedAccountId,
      preferences: sanitizePreferences(parsed.preferences),
      updatedAt: sanitizeIso(parsed.updatedAt) ?? now.toISOString(),
    },
    recoveredFromCorruption: false,
  };
}
