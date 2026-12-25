import {
  createAccountFromPreset,
  DEFAULT_USER_PREFERENCES,
} from "@/features/accounts/presets";
import type {
  AccountConfig,
  AppStateV1,
  GlobalResetEvent,
} from "@/features/accounts/types";
import {
  DEFAULT_STAGGER_MINUTES,
  DEFAULT_TIME_LEFT_MINUTES,
  planSayHi,
} from "@/features/planner/engine/say-hi";
import { serializeSayHiPlan } from "@/features/planner/engine/saved-plans";
import type { Locale } from "@/lib/i18n";

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

/**
 * Builds a deterministic, relative-to-`now` sample workspace showcasing NextReset's
 * core workflows (Relay switch recommendation, 4 honest states, weekly daily pace,
 * Global Reset, on-demand Voucher, Day Reset Chain, and Say Hi Planner).
 *
 * Launcher URLs are intentionally cleared so visitors exploring the sandbox never
 * trigger unintended external tab popups.
 */
export function createDemoAppState(
  now: Date = new Date(),
  locale: Locale = "en",
): AppStateV1 {
  const shift = (minutes: number) =>
    new Date(now.getTime() + minutes * MS_PER_MINUTE).toISOString();

  // 1. Claude Work: HIT_LIMIT with 1 earlier completed slot, 32% weekly pace, & on-demand voucher.
  const claudeWork: AccountConfig = {
    ...createAccountFromPreset("claude", {
      id: "demo-claude-work",
      label: "Claude Work",
      launcherUrl: null,
      now,
    }),
    state: {
      short: {
        startedAt: shift(-195),
        resetsAt: shift(105),
        hitLimitAt: shift(-15),
        plannedStartAt: shift(-215),
        todayCompletedSlots: [
          {
            startedAt: shift(-515),
            endedAt: shift(-215),
            hitLimitAt: shift(-240),
          },
        ],
        quota: {
          remainingPct: 0,
          updatedAt: shift(-15),
        },
      },
      weekly: {
        startedAt: shift(-4 * 24 * 60 - 10 * 60),
        resetsAt: shift(2 * 24 * 60 + 14 * 60),
        hitLimitAt: null,
        quota: {
          remainingPct: 32,
          updatedAt: shift(-30),
        },
      },
    },
    bonusResets: [
      {
        id: "demo-voucher-1",
        kind: "voucher",
        mode: "on-demand",
        scope: "both",
        scheduledAt: null,
        expiresAt: shift(18 * 60),
        label: locale === "id" ? "Voucher bonus 7h+5j" : "7d+5h bonus voucher",
        usedAt: null,
        createdAt: shift(-60),
      },
    ],
  };

  // 2. Claude Personal: READY fresh account highlighted as "Next up" by Relay Signal.
  const claudePersonal: AccountConfig = {
    ...createAccountFromPreset("claude", {
      id: "demo-claude-personal",
      label: "Claude Personal",
      launcherUrl: null,
      now,
    }),
    state: {
      short: {
        startedAt: null,
        resetsAt: null,
        hitLimitAt: null,
        plannedStartAt: null,
        todayCompletedSlots: [],
      },
      weekly: {
        startedAt: shift(-2 * 24 * 60 - 18 * 60),
        resetsAt: shift(4 * 24 * 60 + 6 * 60),
        hitLimitAt: null,
        quota: {
          remainingPct: 78,
          updatedAt: shift(-90),
        },
      },
    },
  };

  // 3. ChatGPT Plus: RESET_SOON (22m left) with 18% short quota & 54% weekly pace.
  const chatgptPlus: AccountConfig = {
    ...createAccountFromPreset("chatgpt", {
      id: "demo-chatgpt-plus",
      label: "ChatGPT Plus",
      launcherUrl: null,
      now,
    }),
    state: {
      short: {
        startedAt: shift(-278),
        resetsAt: shift(22),
        hitLimitAt: null,
        plannedStartAt: null,
        todayCompletedSlots: [],
        quota: {
          remainingPct: 18,
          updatedAt: shift(-10),
        },
      },
      weekly: {
        startedAt: shift(-3 * 24 * 60 - 16 * 60),
        resetsAt: shift(3 * 24 * 60 + 8 * 60),
        hitLimitAt: null,
        quota: {
          remainingPct: 54,
          updatedAt: shift(-45),
        },
      },
    },
  };

  const accounts: AccountConfig[] = [claudeWork, claudePersonal, chatgptPlus];

  const globalResets: GlobalResetEvent[] = [
    {
      id: "demo-global-1",
      target: "claude",
      scope: "short",
      resetsAt: shift(55),
      label:
        locale === "id" ? "Global reset akhir pekan" : "Weekend global reset",
      createdAt: shift(-120),
    },
  ];

  // Build a genuine Say Hi plan 6 hours ahead using the real planner engine.
  const workAt = new Date(
    Math.ceil((now.getTime() + 6 * MS_PER_HOUR) / (30 * MS_PER_MINUTE)) *
      (30 * MS_PER_MINUTE),
  );
  const planRows = planSayHi({
    accounts: [claudePersonal, chatgptPlus],
    globalResets,
    now,
    workAt,
    timeLeftMinutes: DEFAULT_TIME_LEFT_MINUTES,
    staggerMinutes: DEFAULT_STAGGER_MINUTES,
    independentIds: new Set(),
    accountTargets: new Map(),
  });

  const sayHiPlans =
    planRows.length > 0
      ? [
          serializeSayHiPlan({
            id: "demo-plan-1",
            workAt,
            savedAt: now,
            rows: planRows,
          }),
        ]
      : undefined;

  return {
    schemaVersion: 1,
    accounts,
    selectedAccountId: claudeWork.id,
    preferences: {
      ...DEFAULT_USER_PREFERENCES,
      locale,
    },
    globalResets,
    ...(sayHiPlans ? { sayHiPlans } : {}),
    updatedAt: now.toISOString(),
  };
}
