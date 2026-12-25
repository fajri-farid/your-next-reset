import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type {
  AccountBonusReset,
  AccountConfig,
  GlobalResetEvent,
} from "@/features/accounts/types";
import {
  deriveAccountAlertSnapshot,
  evaluateBrowserAlerts,
  formatDynamicTabTitle,
  type AccountAlertSnapshot,
} from "../engine/tab-alert-state";

const BASE_NOW = new Date("2026-12-25T10:00:00.000Z");
const plusMinutes = (mins: number) =>
  new Date(BASE_NOW.getTime() + mins * 60_000);

function makeActiveAccount(
  overrides: Partial<AccountConfig> & {
    shortResetMins?: number;
    shortHitLimit?: boolean;
    weeklyResetMins?: number | null;
    weeklyHitLimit?: boolean;
    bonusResets?: AccountBonusReset[];
  } = {},
): AccountConfig {
  const base = createAccountFromPreset(overrides.provider ?? "claude", {
    id: overrides.id ?? "acc-claude",
    label: overrides.label ?? "Claude Work",
    now: BASE_NOW,
  });

  const shortResetMins = overrides.shortResetMins ?? 180;
  const shortStartedAt = new Date(
    plusMinutes(shortResetMins).getTime() - 300 * 60_000,
  ).toISOString();

  return {
    ...base,
    ...overrides,
    bonusResets: overrides.bonusResets,
    state: {
      short: {
        ...base.state.short,
        startedAt: shortStartedAt,
        resetsAt: plusMinutes(shortResetMins).toISOString(),
        hitLimitAt: overrides.shortHitLimit ? BASE_NOW.toISOString() : null,
      },
      weekly: {
        ...base.state.weekly,
        startedAt:
          overrides.weeklyResetMins != null ? BASE_NOW.toISOString() : null,
        resetsAt:
          overrides.weeklyResetMins != null
            ? plusMinutes(overrides.weeklyResetMins).toISOString()
            : null,
        hitLimitAt: overrides.weeklyHitLimit ? BASE_NOW.toISOString() : null,
      },
    },
  };
}

function makeGlobalReset(
  overrides: Partial<GlobalResetEvent> & { inMinutes: number },
): GlobalResetEvent {
  return {
    id: overrides.id ?? "global-1",
    target: overrides.target ?? "claude",
    scope: overrides.scope ?? "both",
    resetsAt: plusMinutes(overrides.inMinutes).toISOString(),
    label: overrides.label ?? "Global reset",
    createdAt: BASE_NOW.toISOString(),
  };
}

describe("formatDynamicTabTitle", () => {
  it("returns default title when empty or clock is not ready", () => {
    const account = makeActiveAccount();
    expect(
      formatDynamicTabTitle({
        accounts: [],
        selectedAccountId: null,
        now: BASE_NOW,
      }),
    ).toBe("YourNextReset — AI Quota Reset Tracker");
    expect(
      formatDynamicTabTitle({
        accounts: [account],
        selectedAccountId: account.id,
        now: null,
      }),
    ).toBe("YourNextReset — AI Quota Reset Tracker");
  });

  it("shows READY for fresh accounts even when a future global reset exists", () => {
    const fresh = createAccountFromPreset("claude", {
      id: "fresh",
      label: "Claude Work",
      now: BASE_NOW,
    });
    const global = makeGlobalReset({ inMinutes: 45 });

    expect(
      formatDynamicTabTitle({
        accounts: [fresh],
        selectedAccountId: fresh.id,
        globalResets: [global],
        now: BASE_NOW,
      }),
    ).toBe("[READY] Claude Work · YourNextReset");
  });

  it("uses an earlier Global Reset countdown for an active account", () => {
    const account = makeActiveAccount({ shortResetMins: 180 });
    const global = makeGlobalReset({ inMinutes: 75, scope: "short" });

    expect(
      formatDynamicTabTitle({
        accounts: [account],
        selectedAccountId: account.id,
        globalResets: [global],
        now: BASE_NOW,
      }),
    ).toBe("[1h 15m] Claude Work · YourNextReset");
  });

  it("switches tab title to Soon when a scheduled Global or Bonus reset is within 30m", () => {
    const account = makeActiveAccount({ shortResetMins: 180 });
    const global = makeGlobalReset({ inMinutes: 15, scope: "both" });

    expect(
      formatDynamicTabTitle({
        accounts: [account],
        selectedAccountId: account.id,
        globalResets: [global],
        now: BASE_NOW,
      }),
    ).toBe("[Soon · 15m] YourNextReset");

    const bankedAccount = makeActiveAccount({
      shortResetMins: 180,
      bonusResets: [
        {
          id: "banked-1",
          kind: "banked",
          mode: "scheduled",
          scope: "short",
          scheduledAt: plusMinutes(20).toISOString(),
          expiresAt: null,
          label: null,
          usedAt: null,
          createdAt: BASE_NOW.toISOString(),
        },
      ],
    });

    expect(
      formatDynamicTabTitle({
        accounts: [bankedAccount],
        selectedAccountId: bankedAccount.id,
        now: BASE_NOW,
      }),
    ).toBe("[Soon · 20m] YourNextReset");
  });

  it("does not label an on-demand voucher expiry as Soon while showing its countdown", () => {
    const account = makeActiveAccount({
      shortResetMins: 180,
      bonusResets: [
        {
          id: "voucher-1",
          kind: "voucher",
          mode: "on-demand",
          scope: "short",
          scheduledAt: null,
          expiresAt: plusMinutes(15).toISOString(),
          label: null,
          usedAt: null,
          createdAt: BASE_NOW.toISOString(),
        },
      ],
    });

    expect(
      formatDynamicTabTitle({
        accounts: [account],
        selectedAccountId: account.id,
        now: BASE_NOW,
      }),
    ).toBe("[15m] Claude Work · YourNextReset");
  });

  it("uses earlier Global Reset unlock time for short and weekly HIT_LIMIT accounts", () => {
    const shortLimited = makeActiveAccount({
      shortResetMins: 240,
      shortHitLimit: true,
    });
    const globalShort = makeGlobalReset({ inMinutes: 50, scope: "short" });

    expect(
      formatDynamicTabTitle({
        accounts: [shortLimited],
        selectedAccountId: shortLimited.id,
        globalResets: [globalShort],
        now: BASE_NOW,
      }),
    ).toBe("[Limit · 50m] YourNextReset");

    const weeklyLimited = makeActiveAccount({
      shortResetMins: 120,
      weeklyResetMins: 2880,
      weeklyHitLimit: true,
    });
    const globalWeekly = makeGlobalReset({ inMinutes: 90, scope: "weekly" });

    expect(
      formatDynamicTabTitle({
        accounts: [weeklyLimited],
        selectedAccountId: weeklyLimited.id,
        globalResets: [globalWeekly],
        now: BASE_NOW,
      }),
    ).toBe("[Limit · 1h 30m] YourNextReset");
  });

  it("ignores Global Resets for other providers or unrelated scopes", () => {
    const claude = makeActiveAccount({
      provider: "claude",
      shortResetMins: 180,
    });
    const chatgptGlobal = makeGlobalReset({
      target: "chatgpt",
      scope: "both",
      inMinutes: 20,
    });
    const weeklyOnlyGlobal = makeGlobalReset({
      target: "claude",
      scope: "weekly",
      inMinutes: 20,
    });

    expect(
      formatDynamicTabTitle({
        accounts: [claude],
        selectedAccountId: claude.id,
        globalResets: [chatgptGlobal, weeklyOnlyGlobal],
        now: BASE_NOW,
      }),
    ).toBe("[3h] Claude Work · YourNextReset");
  });
});

describe("evaluateBrowserAlerts", () => {
  it("seeds without emitting alerts on the first tick", () => {
    const account = makeActiveAccount({ shortResetMins: 15 });
    const first = evaluateBrowserAlerts({
      accounts: [account],
      previous: new Map(),
      seeded: false,
      now: BASE_NOW,
    });

    expect(first.alerts).toEqual([]);
    expect(first.nextSnapshots.get(account.id)?.isEffectiveSoon).toBe(true);
  });

  it("fires soon and ready alerts for an earlier Global Reset without duplicates", () => {
    const account = makeActiveAccount({ shortResetMins: 180 });
    const global = makeGlobalReset({ inMinutes: 40, scope: "short" });

    const seed = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [global],
      previous: new Map(),
      seeded: false,
      now: BASE_NOW,
    });
    expect(seed.alerts).toEqual([]);

    // 10m later: Global Reset is 30m away -> enters soon window with Global Reset clock
    const soonTick = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [global],
      previous: seed.nextSnapshots,
      seeded: true,
      now: plusMinutes(10),
    });
    expect(soonTick.alerts).toEqual([
      {
        kind: "soon",
        accountId: account.id,
        accountLabel: account.label,
        resetsAt: plusMinutes(40),
      },
    ]);

    // 15m later: still inside soon window -> no duplicate soon alert
    const midTick = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [global],
      previous: soonTick.nextSnapshots,
      seeded: true,
      now: plusMinutes(15),
    });
    expect(midTick.alerts).toEqual([]);

    // 40m later: Global Reset arrives -> emits ready once
    const arrivedTick = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [global],
      previous: midTick.nextSnapshots,
      seeded: true,
      now: plusMinutes(40),
    });
    expect(arrivedTick.alerts).toEqual([
      {
        kind: "ready",
        accountId: account.id,
        accountLabel: account.label,
      },
    ]);

    // 41m later: already notified -> no repeat alert while normal timer continues
    const afterTick = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [global],
      previous: arrivedTick.nextSnapshots,
      seeded: true,
      now: plusMinutes(41),
    });
    expect(afterTick.alerts).toEqual([]);
  });

  it("fires ready when a HIT_LIMIT account reaches an earlier scheduled Global Reset", () => {
    const account = makeActiveAccount({
      shortResetMins: 180,
      shortHitLimit: true,
    });
    const global = makeGlobalReset({ inMinutes: 45, scope: "short" });

    const seed = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [global],
      previous: new Map(),
      seeded: false,
      now: BASE_NOW,
    });

    const arrived = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [global],
      previous: seed.nextSnapshots,
      seeded: true,
      now: plusMinutes(45),
    });

    expect(arrived.alerts).toEqual([
      {
        kind: "ready",
        accountId: account.id,
        accountLabel: account.label,
      },
    ]);
  });

  it("does not fire false alerts when a Global Reset is deleted before it arrives", () => {
    const account = makeActiveAccount({ shortResetMins: 180 });
    const global = makeGlobalReset({ inMinutes: 40, scope: "short" });

    const seed = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [global],
      previous: new Map(),
      seeded: false,
      now: BASE_NOW,
    });

    const deleted = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [],
      previous: seed.nextSnapshots,
      seeded: true,
      now: plusMinutes(5),
    });

    expect(deleted.alerts).toEqual([]);
  });

  it("does not spam a soon alert immediately when adding a <30m Global Reset", () => {
    const account = makeActiveAccount({ shortResetMins: 180 });
    const seed = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [],
      previous: new Map(),
      seeded: false,
      now: BASE_NOW,
    });

    const urgentGlobal = makeGlobalReset({ inMinutes: 15, scope: "short" });
    const added = evaluateBrowserAlerts({
      accounts: [account],
      globalResets: [urgentGlobal],
      previous: seed.nextSnapshots,
      seeded: true,
      now: plusMinutes(1),
    });

    expect(added.alerts).toEqual([]);
    expect(added.nextSnapshots.get(account.id)?.isEffectiveSoon).toBe(true);
  });

  it("ignores on-demand voucher expiry deadlines for soon and ready alerts", () => {
    const account = makeActiveAccount({
      shortResetMins: 180,
      bonusResets: [
        {
          id: "voucher-exp",
          kind: "voucher",
          mode: "on-demand",
          scope: "short",
          scheduledAt: null,
          expiresAt: plusMinutes(40).toISOString(),
          label: null,
          usedAt: null,
          createdAt: BASE_NOW.toISOString(),
        },
      ],
    });

    const seed = evaluateBrowserAlerts({
      accounts: [account],
      previous: new Map(),
      seeded: false,
      now: BASE_NOW,
    });
    const atSoon = evaluateBrowserAlerts({
      accounts: [account],
      previous: seed.nextSnapshots,
      seeded: true,
      now: plusMinutes(15),
    });
    const atExpiry = evaluateBrowserAlerts({
      accounts: [account],
      previous: atSoon.nextSnapshots,
      seeded: true,
      now: plusMinutes(40),
    });

    expect(atSoon.alerts).toEqual([]);
    expect(atExpiry.alerts).toEqual([]);
  });

  it("keeps standard normal-window soon and ready transitions working", () => {
    const account = makeActiveAccount({ shortResetMins: 40 });
    const prev = new Map<string, AccountAlertSnapshot>([
      [account.id, deriveAccountAlertSnapshot(account, undefined, BASE_NOW)],
    ]);

    const soon = evaluateBrowserAlerts({
      accounts: [account],
      previous: prev,
      seeded: true,
      now: plusMinutes(10),
    });
    expect(soon.alerts).toEqual([
      {
        kind: "soon",
        accountId: account.id,
        accountLabel: account.label,
        resetsAt: plusMinutes(40),
      },
    ]);

    const ready = evaluateBrowserAlerts({
      accounts: [account],
      previous: soon.nextSnapshots,
      seeded: true,
      now: plusMinutes(40),
    });
    expect(ready.alerts).toEqual([
      {
        kind: "ready",
        accountId: account.id,
        accountLabel: account.label,
      },
    ]);
  });

  it("does not emit a ready alert when the user manually resets an active timer early", () => {
    const active = makeActiveAccount({ shortResetMins: 120 });
    const seed = evaluateBrowserAlerts({
      accounts: [active],
      previous: new Map(),
      seeded: false,
      now: BASE_NOW,
    });

    const cleared = createAccountFromPreset("claude", {
      id: active.id,
      label: active.label,
      now: BASE_NOW,
    });
    const manualReset = evaluateBrowserAlerts({
      accounts: [cleared],
      previous: seed.nextSnapshots,
      seeded: true,
      now: plusMinutes(5),
    });

    expect(manualReset.alerts).toEqual([]);
  });

  it("emits a say-hi browser alert once when crossing pingAt and skips satisfied accounts", () => {
    const ready = createAccountFromPreset("claude", {
      id: "acc-ready",
      label: "Claude Work",
      now: BASE_NOW,
    });
    const satisfied = makeActiveAccount({
      id: "acc-done",
      label: "Claude Done",
      shortResetMins: 480,
    });
    const plans = [
      {
        id: "plan-1",
        workAt: plusMinutes(360).toISOString(),
        savedAt: BASE_NOW.toISOString(),
        rows: [
          {
            account: { id: ready.id, label: ready.label, provider: "claude" as const },
            kind: "say-hi" as const,
            pingAt: plusMinutes(60).toISOString(),
            resetAt: plusMinutes(360).toISOString(),
            unlockAt: null,
            targetResetAt: plusMinutes(360).toISOString(),
          },
          {
            account: { id: satisfied.id, label: satisfied.label, provider: "claude" as const },
            kind: "say-hi" as const,
            pingAt: plusMinutes(60).toISOString(),
            resetAt: plusMinutes(360).toISOString(),
            unlockAt: null,
            targetResetAt: plusMinutes(360).toISOString(),
          },
        ],
      },
    ];

    const seed = evaluateBrowserAlerts({
      accounts: [ready, satisfied],
      sayHiPlans: plans,
      previous: new Map(),
      previousNowMs: null,
      seeded: false,
      now: BASE_NOW,
    });
    expect(seed.alerts).toEqual([]);

    const beforePing = evaluateBrowserAlerts({
      accounts: [ready, satisfied],
      sayHiPlans: plans,
      previous: seed.nextSnapshots,
      previousNowMs: seed.evaluatedAtMs,
      seeded: true,
      now: plusMinutes(59),
    });
    expect(beforePing.alerts).toEqual([]);

    const atPing = evaluateBrowserAlerts({
      accounts: [ready, satisfied],
      sayHiPlans: plans,
      previous: beforePing.nextSnapshots,
      previousNowMs: beforePing.evaluatedAtMs,
      seeded: true,
      now: plusMinutes(60),
    });
    expect(atPing.alerts).toEqual([
      {
        kind: "say-hi",
        planId: "plan-1",
        accountId: ready.id,
        accountLabel: ready.label,
        pingAt: plusMinutes(60),
      },
    ]);

    const afterPing = evaluateBrowserAlerts({
      accounts: [ready, satisfied],
      sayHiPlans: plans,
      previous: atPing.nextSnapshots,
      previousNowMs: atPing.evaluatedAtMs,
      seeded: true,
      now: plusMinutes(61),
    });
    expect(afterPing.alerts).toEqual([]);
  });
});
