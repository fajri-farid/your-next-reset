import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type { AccountConfig, GlobalResetEvent } from "@/features/accounts/types";
import {
  BONUS_EXPIRY_LEAD_MS,
  PUSH_SOON_LEAD_MS,
  buildPushSchedule,
  fingerprintPushSchedule,
  groupPushItemsByMinute,
} from "../push-schedule";

const NOW = new Date("2026-12-19T08:00:00.000Z");
const HOUR = 60 * 60 * 1000;

function activeAccount(
  id: string,
  resetsInMs: number,
  patch: Partial<AccountConfig> = {},
): AccountConfig {
  const base = createAccountFromPreset("claude", { id, label: `Label ${id}`, now: NOW });
  const resetsAt = new Date(NOW.getTime() + resetsInMs).toISOString();
  return {
    ...base,
    weeklyRule: { ...base.weeklyRule, enabled: false },
    state: {
      ...base.state,
      short: {
        ...base.state.short,
        startedAt: new Date(NOW.getTime() - HOUR).toISOString(),
        resetsAt,
      },
    },
    ...patch,
  };
}

function kinds(notices: ReturnType<typeof buildPushSchedule>) {
  return notices.flatMap((n) => n.items.map((i) => `${i.kind}@${n.fireAtMs - NOW.getTime()}`));
}

describe("buildPushSchedule", () => {
  it("schedules short soon (5 min before) and ready events for an active window", () => {
    const notices = buildPushSchedule({ accounts: [activeAccount("a1", 2 * HOUR)], now: NOW });
    expect(kinds(notices)).toEqual([
      `short-soon@${2 * HOUR - PUSH_SOON_LEAD_MS}`,
      `short-ready@${2 * HOUR}`,
    ]);
    expect(notices[0].items[0]).toMatchObject({ refId: "a1", accountId: "a1", providerId: "claude" });
  });

  it("produces nothing for a READY account (no auto-loop)", () => {
    const ready = createAccountFromPreset("chatgpt", { id: "idle", now: NOW });
    expect(buildPushSchedule({ accounts: [ready], now: NOW })).toEqual([]);
  });

  it("keeps the ready event but drops the soon event once its time passed", () => {
    const notices = buildPushSchedule({ accounts: [activeAccount("a1", 2 * 60 * 1000)], now: NOW });
    expect(kinds(notices)).toEqual([`short-ready@${2 * 60 * 1000}`]);
  });

  it("schedules weekly soon and ready events", () => {
    const account = activeAccount("w1", HOUR);
    const weeklyResetsAt = new Date(NOW.getTime() + 3 * 24 * HOUR).toISOString();
    const withWeekly: AccountConfig = {
      ...account,
      weeklyRule: { ...account.weeklyRule, enabled: true },
      state: {
        ...account.state,
        weekly: { ...account.state.weekly, startedAt: NOW.toISOString(), resetsAt: weeklyResetsAt },
      },
    };
    const all = kinds(buildPushSchedule({ accounts: [withWeekly], now: NOW }));
    expect(all).toContain(`weekly-soon@${3 * 24 * HOUR - PUSH_SOON_LEAD_MS}`);
    expect(all).toContain(`weekly-ready@${3 * 24 * HOUR}`);
  });

  it("hides short events while the weekly quota stays blocked past the short reset", () => {
    const account = activeAccount("w2", HOUR);
    const blocked: AccountConfig = {
      ...account,
      weeklyRule: { ...account.weeklyRule, enabled: true },
      state: {
        ...account.state,
        weekly: {
          startedAt: NOW.toISOString(),
          resetsAt: new Date(NOW.getTime() + 2 * 24 * HOUR).toISOString(),
          hitLimitAt: NOW.toISOString(),
        },
      },
    };
    const all = kinds(buildPushSchedule({ accounts: [blocked], now: NOW }));
    expect(all.some((k) => k.startsWith("short-"))).toBe(false);
    expect(all.some((k) => k.startsWith("weekly-ready"))).toBe(true);
    const earlier = buildPushSchedule({
      accounts: [blocked], now: NOW,
      globalResets: [{
        id: "weekly", scope: "weekly", target: "all", label: "Early",
        createdAt: NOW.toISOString(), resetsAt: new Date(+NOW + HOUR / 2).toISOString(),
      }],
    });
    expect(kinds(earlier)).toContain("short-ready@" + HOUR);
  });

  it("warns 24h before an unused on-demand voucher expires and skips used ones", () => {
    const expiresAt = new Date(NOW.getTime() + 3 * 24 * HOUR).toISOString();
    const bonus = {
      kind: "voucher" as const,
      mode: "on-demand" as const,
      scope: "both" as const,
      scheduledAt: null,
      expiresAt,
      label: "Promo",
      createdAt: NOW.toISOString(),
    };
    const account = createAccountFromPreset("claude", { id: "v1", now: NOW });
    const notices = buildPushSchedule({
      accounts: [
        {
          ...account,
          bonusResets: [
            { ...bonus, id: "voucher-a", usedAt: null },
            { ...bonus, id: "voucher-b", usedAt: NOW.toISOString() },
          ],
        },
      ],
      now: NOW,
    });
    expect(kinds(notices)).toEqual([`bonus-expiring@${3 * 24 * HOUR - BONUS_EXPIRY_LEAD_MS}`]);
    expect(notices[0].items[0].refId).toBe("voucher-a");
  });

  it("schedules a scheduled banked reset at its time", () => {
    const account = createAccountFromPreset("claude", { id: "b1", now: NOW });
    const scheduledAt = new Date(NOW.getTime() + 5 * HOUR).toISOString();
    const notices = buildPushSchedule({
      accounts: [
        {
          ...account,
          bonusResets: [
            {
              id: "banked-1",
              kind: "banked",
              mode: "scheduled",
              scope: "short",
              scheduledAt,
              expiresAt: null,
              label: null,
              usedAt: null,
              createdAt: NOW.toISOString(),
            },
          ],
        },
      ],
      now: NOW,
    });
    expect(kinds(notices)).toEqual([`bonus-scheduled@${5 * HOUR}`]);
  });

  it("schedules global reset soon and ready events with provider targeting", () => {
    const globals: GlobalResetEvent[] = [
      {
        id: "global-x",
        target: "chatgpt",
        scope: "both",
        resetsAt: new Date(NOW.getTime() + 4 * HOUR).toISOString(),
        label: "Weekend",
        createdAt: NOW.toISOString(),
      },
    ];
    const notices = buildPushSchedule({ accounts: [], globalResets: globals, now: NOW });
    expect(kinds(notices)).toEqual([
      `global-soon@${4 * HOUR - PUSH_SOON_LEAD_MS}`,
      `global-ready@${4 * HOUR}`,
    ]);
    expect(notices[1].items[0]).toMatchObject({ accountId: null, providerId: "chatgpt" });
  });

  it("merges items that fire in the same minute into one notice", () => {
    const notices = buildPushSchedule({
      accounts: [activeAccount("a1", 2 * HOUR), activeAccount("a2", 2 * HOUR + 20_000)],
      now: NOW,
    });
    expect(notices).toHaveLength(2);
    expect(notices[1].items.map((i) => i.refId)).toEqual(["a1", "a2"]);
    expect(notices[1].key).toBe(`t${NOW.getTime() + 2 * HOUR + 20_000}`);
  });

  it("drops events outside the horizon and unsafe identifiers", () => {
    const far = activeAccount("far", 10 * HOUR);
    const unsafe = activeAccount("bad id!", HOUR);
    expect(buildPushSchedule({ accounts: [far, unsafe], now: NOW, horizonMs: 5 * HOUR })).toEqual([]);
  });

  it("is deterministic and fingerprints identically for equal input", () => {
    const input = { accounts: [activeAccount("a1", 2 * HOUR)], now: NOW };
    const first = buildPushSchedule(input);
    const second = buildPushSchedule(input);
    expect(second).toEqual(first);
    expect(fingerprintPushSchedule(first)).toBe(fingerprintPushSchedule(second));
  });

  it("schedules say-hi-ping reminders and skips already-satisfied or deleted accounts", () => {
    const readyAcc = createAccountFromPreset("claude", { id: "a-ready", now: NOW });
    const satisfiedAcc = activeAccount("a-done", 10 * HOUR);
    const plan = {
      id: "plan1",
      workAt: new Date(NOW.getTime() + 8 * HOUR).toISOString(),
      savedAt: NOW.toISOString(),
      rows: [
        {
          account: { id: readyAcc.id, label: readyAcc.label, provider: "claude" as const },
          kind: "say-hi" as const,
          pingAt: new Date(NOW.getTime() + 3 * HOUR).toISOString(),
          resetAt: new Date(NOW.getTime() + 8 * HOUR).toISOString(),
          unlockAt: null,
          targetResetAt: new Date(NOW.getTime() + 8 * HOUR).toISOString(),
        },
        {
          account: { id: satisfiedAcc.id, label: satisfiedAcc.label, provider: "claude" as const },
          kind: "say-hi" as const,
          pingAt: new Date(NOW.getTime() + 4 * HOUR).toISOString(),
          resetAt: new Date(NOW.getTime() + 9 * HOUR).toISOString(),
          unlockAt: null,
          targetResetAt: new Date(NOW.getTime() + 9 * HOUR).toISOString(),
        },
        {
          account: { id: "deleted-acc", label: "Deleted", provider: "chatgpt" as const },
          kind: "say-hi" as const,
          pingAt: new Date(NOW.getTime() + 2 * HOUR).toISOString(),
          resetAt: new Date(NOW.getTime() + 7 * HOUR).toISOString(),
          unlockAt: null,
          targetResetAt: new Date(NOW.getTime() + 7 * HOUR).toISOString(),
        },
      ],
    };

    const notices = buildPushSchedule({
      accounts: [readyAcc, satisfiedAcc],
      sayHiPlans: [plan],
      now: NOW,
    });

    const sayHiNotices = notices.flatMap((n) => n.items.filter((i) => i.kind === "say-hi-ping"));
    expect(sayHiNotices).toEqual([
      {
        kind: "say-hi-ping",
        refId: "plan1",
        accountId: "a-ready",
        providerId: "claude",
      },
    ]);
  });
});

describe("groupPushItemsByMinute", () => {
  it("caps merged items per notice", () => {
    const items = Array.from({ length: 12 }, (_, index) => ({
      kind: "short-ready" as const,
      refId: `acc-${index}`,
      accountId: `acc-${index}`,
      providerId: "claude" as const,
      fireAtMs: NOW.getTime() + index,
    }));
    const notices = groupPushItemsByMinute(items);
    expect(notices).toHaveLength(1);
    expect(notices[0].items).toHaveLength(8);
  });
});
