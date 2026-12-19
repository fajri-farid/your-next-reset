import { sanitizeLauncherUrl } from "@/lib/time/url-safety";
import type {
  AccountConfig,
  AccountWindowState,
  AccountWorkMode,
  ProviderId,
  ProviderPreset,
  UserPreferences,
} from "./types";

/** Limit new accounts while retaining larger lists saved by older clients. */
export const MAX_ACCOUNTS = 20;

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
  claude: {
    provider: "claude",
    defaultLabel: "Claude",
    displayName: "Claude",
    launcherUrl: "https://claude.ai/",
    shortRule: {
      durationMinutes: 300,
      triggerMode: "triggered",
      rounding: "floor-hour",
    },
    weeklyRule: {
      enabled: true,
      durationDays: 7,
      triggerMode: "triggered",
    },
  },
  chatgpt: {
    provider: "chatgpt",
    defaultLabel: "ChatGPT",
    displayName: "ChatGPT",
    launcherUrl: "https://chatgpt.com/",
    shortRule: {
      durationMinutes: 300,
      triggerMode: "triggered",
      rounding: "exact",
    },
    weeklyRule: {
      enabled: true,
      durationDays: 7,
      triggerMode: "triggered",
    },
  },
  antigravity: {
    provider: "antigravity",
    defaultLabel: "Antigravity",
    displayName: "Gemini Antigravity",
    launcherUrl: null,
    shortRule: {
      durationMinutes: 300,
      triggerMode: "triggered",
      rounding: "exact",
    },
    weeklyRule: {
      enabled: true,
      durationDays: 7,
      triggerMode: "triggered",
    },
  },
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  locale: "en",
  sleepTime: "23:00",
  wakeTime: "06:00",
  sessionBufferMinutes: 0,
  autoSyncWeeklyOnShortStart: true,
};

export function createEmptyWindowState(): AccountWindowState {
  return {
    short: {
      startedAt: null,
      resetsAt: null,
      hitLimitAt: null,
      plannedStartAt: null,
      todayCompletedSlots: [],
    },
    weekly: {
      startedAt: null,
      resetsAt: null,
      hitLimitAt: null,
    },
  };
}

export interface CreateAccountOptions {
  id?: string;
  label?: string;
  launcherUrl?: string | null;
  workMode?: AccountWorkMode;
  poolName?: string | null;
  now?: Date;
}

export function createAccountFromPreset(
  provider: ProviderId,
  options: CreateAccountOptions = {},
): AccountConfig {
  const preset = PROVIDER_PRESETS[provider];
  const now = options.now ?? new Date();
  const id =
    options.id ??
    `${provider}-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const trimmedLabel = options.label?.trim();
  const label =
    trimmedLabel && trimmedLabel.length > 0
      ? trimmedLabel.slice(0, 40)
      : preset.defaultLabel;

  const launcherUrl =
    options.launcherUrl === undefined
      ? preset.launcherUrl
      : sanitizeLauncherUrl(options.launcherUrl);

  const trimmedPool = options.poolName?.trim();
  const poolName =
    trimmedPool && trimmedPool.length > 0 ? trimmedPool.slice(0, 24) : null;

  return {
    id,
    provider,
    label,
    launcherUrl,
    shortRule: { ...preset.shortRule },
    weeklyRule: { ...preset.weeklyRule },
    state: createEmptyWindowState(),
    workMode: options.workMode ?? "relay",
    poolName,
    createdAt: now.toISOString(),
  };
}
