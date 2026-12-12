import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type { AppStateV1, GlobalResetEvent } from "@/features/accounts/types";
import {
  getActiveAccountBonusResets,
  getApplicableGlobalResets,
  getTodaySpecialResetMarkers,
  MAX_ACCOUNT_BONUS_RESETS,
  pruneExpiredBonusResets,
  pruneExpiredGlobalResets,
  resolveEffectiveWindowReset,
} from "@/features/tracker/engine/effective-reset";
import {
  addAccountBonusResetState,
  addGlobalResetState,
  deleteAccountBonusResetState,
  deleteGlobalResetState,
  markBonusResetUsedState,
} from "@/hooks/bonus-reset-transitions";
import {
  createDefaultAppState,
  validateAndNormalizeState,
} from "@/lib/storage/validator";

const BASE_NOW = new Date("2026-12-12T10:00:00.000Z");

describe("effective-reset domain engine", () => {
  it("picks global reset when it arrives earlier than the normal 7d weekly reset", () => {
    const account = createAccountFromPreset("antigravity", {
      id: "ag-1",
      now: BASE_NOW,
    });
    const normalWeekly = new Date("2026-12-16T10:00:00.000Z");
    const globalResets: GlobalResetEvent[] = [
      {
        id: "g-1",
        target: "antigravity",
        scope: "both",
        resetsAt: "2026-12-13T07:00:00.000Z",
        label: "7d+5h global reset",
        createdAt: BASE_NOW.toISOString(),
      },
    ];

    const result = resolveEffectiveWindowReset({
      window: "weekly",
      normalResetsAt: normalWeekly,
      account,
      globalResets,
      now: BASE_NOW,
    });

    expect(result.source).toBe("global");
    expect(result.isEarlierThanNormal).toBe(true);
    expect(result.resetsAt?.toISOString()).toBe("2026-12-13T07:00:00.000Z");
    expect(result.normalResetsAt?.toISOString()).toBe(normalWeekly.toISOString());
    expect(result.label).toBe("7d+5h global reset");
  });

  it("keeps normal 5h reset when global reset is farther away", () => {
    const account = createAccountFromPreset("antigravity", {
      id: "ag-1",
      now: BASE_NOW,
    });
    const normalShort = new Date("2026-12-12T13:00:00.000Z");
    const globalResets: GlobalResetEvent[] = [
      {
        id: "g-1",
        target: "all",
        scope: "both",
        resetsAt: "2026-12-13T07:00:00.000Z",
        label: "Tomorrow global",
        createdAt: BASE_NOW.toISOString(),
      },
    ];

    const result = resolveEffectiveWindowReset({
      window: "short",
      normalResetsAt: normalShort,
      account,
      globalResets,
      now: BASE_NOW,
    });

    expect(result.source).toBe("normal");
    expect(result.isEarlierThanNormal).toBe(false);
    expect(result.resetsAt?.toISOString()).toBe(normalShort.toISOString());
  });

  it("filters global resets strictly by target provider or 'all'", () => {
    const claude = createAccountFromPreset("claude", {
      id: "c-1",
      now: BASE_NOW,
    });
    const events: GlobalResetEvent[] = [
      {
        id: "g-ag",
        target: "antigravity",
        scope: "both",
        resetsAt: "2026-12-12T12:00:00.000Z",
        label: "AG only",
        createdAt: BASE_NOW.toISOString(),
      },
      {
        id: "g-all",
        target: "all",
        scope: "weekly",
        resetsAt: "2026-12-12T18:00:00.000Z",
        label: "All accounts",
        createdAt: BASE_NOW.toISOString(),
      },
    ];

    const applicable = getApplicableGlobalResets(claude, events, BASE_NOW);
    expect(applicable).toHaveLength(1);
    expect(applicable[0]?.id).toBe("g-all");
  });

  it("ignores expired global or bonus resets non-destructively and falls back to normal timer", () => {
    const account = createAccountFromPreset("claude", {
      id: "c-1",
      now: BASE_NOW,
    });
    account.bonusResets = [
      {
        id: "b-expired",
        kind: "voucher",
        mode: "scheduled",
        scope: "both",
        scheduledAt: "2026-12-12T09:00:00.000Z",
        expiresAt: null,
        label: "Expired voucher",
        usedAt: null,
        createdAt: "2026-12-11T00:00:00.000Z",
      },
    ];
    const normalWeekly = new Date("2026-12-15T10:00:00.000Z");
    const pastGlobal: GlobalResetEvent[] = [
      {
        id: "g-past",
        target: "all",
        scope: "both",
        resetsAt: "2026-12-12T08:00:00.000Z",
        label: "Past global",
        createdAt: "2026-12-11T00:00:00.000Z",
      },
    ];

    expect(getActiveAccountBonusResets(account, BASE_NOW)).toHaveLength(0);
    const result = resolveEffectiveWindowReset({
      window: "weekly",
      normalResetsAt: normalWeekly,
      account,
      globalResets: pastGlobal,
      now: BASE_NOW,
    });
    expect(result.source).toBe("normal");
    expect(result.resetsAt?.toISOString()).toBe(normalWeekly.toISOString());
  });

  it("supports both scheduled banked resets and on-demand vouchers with optional expiry", () => {
    const account = createAccountFromPreset("chatgpt", {
      id: "gpt-1",
      now: BASE_NOW,
    });
    account.bonusResets = [
      {
        id: "b-ondemand-no-exp",
        kind: "banked",
        mode: "on-demand",
        scope: "short",
        scheduledAt: null,
        expiresAt: null,
        label: "Banked 5h",
        usedAt: null,
        createdAt: BASE_NOW.toISOString(),
      },
      {
        id: "b-voucher-exp",
        kind: "voucher",
        mode: "on-demand",
        scope: "both",
        scheduledAt: null,
        expiresAt: "2026-12-12T15:00:00.000Z",
        label: "Voucher 7d+5h",
        usedAt: null,
        createdAt: BASE_NOW.toISOString(),
      },
    ];

    const active = getActiveAccountBonusResets(account, BASE_NOW);
    expect(active).toHaveLength(2);

    const effectiveWeekly = resolveEffectiveWindowReset({
      window: "weekly",
      normalResetsAt: new Date("2026-12-18T10:00:00.000Z"),
      account,
      globalResets: [],
      now: BASE_NOW,
    });

    expect(effectiveWeekly.source).toBe("voucher");
    expect(effectiveWeekly.isExpiryDeadline).toBe(true);
    expect(effectiveWeekly.isEarlierThanNormal).toBe(true);
    expect(effectiveWeekly.resetsAt?.toISOString()).toBe(
      "2026-12-12T15:00:00.000Z",
    );
  });

  it("collects same-day special markers sorted chronologically for Day Reset Chain", () => {
    const localNow = new Date(2026, 11, 12, 10, 0, 0);
    const sameDayEarly = new Date(2026, 11, 12, 8, 30, 0);
    const sameDayLate = new Date(2026, 11, 12, 19, 0, 0);
    const tomorrow = new Date(2026, 11, 13, 7, 0, 0);

    const account = createAccountFromPreset("claude", {
      id: "c-1",
      now: localNow,
    });
    account.bonusResets = [
      {
        id: "v-today",
        kind: "voucher",
        mode: "scheduled",
        scope: "both",
        scheduledAt: sameDayLate.toISOString(),
        expiresAt: null,
        label: "Evening voucher",
        usedAt: null,
        createdAt: localNow.toISOString(),
      },
    ];

    const globalResets: GlobalResetEvent[] = [
      {
        id: "g-early",
        target: "claude",
        scope: "both",
        resetsAt: sameDayEarly.toISOString(),
        label: "Morning global",
        createdAt: localNow.toISOString(),
      },
      {
        id: "g-tomorrow",
        target: "all",
        scope: "both",
        resetsAt: tomorrow.toISOString(),
        label: "Tomorrow global",
        createdAt: localNow.toISOString(),
      },
    ];

    const markers = getTodaySpecialResetMarkers(account, globalResets, localNow);
    expect(markers).toHaveLength(2);
    expect(markers[0]?.source).toBe("global");
    expect(markers[0]?.isPast).toBe(true);
    expect(markers[1]?.source).toBe("voucher");
    expect(markers[1]?.isPast).toBe(false);
  });
});

describe("bonus & global reset state transitions and validator", () => {
  it("adds, marks used, and deletes global and bonus resets without mutating normal timers", () => {
    const base = createDefaultAppState(BASE_NOW);
    const account = createAccountFromPreset("claude", {
      id: "c-1",
      now: BASE_NOW,
    });
    account.state.short.resetsAt = "2026-12-12T15:00:00.000Z";
    const withAcc = { ...base, accounts: [account], selectedAccountId: "c-1" };

    const addedGlobal = addGlobalResetState(
      withAcc,
      {
        target: "claude",
        scope: "both",
        resetsAt: new Date("2026-12-13T07:00:00.000Z"),
        label: "Global 7d+5h",
      },
      BASE_NOW,
    );
    expect(addedGlobal.next.globalResets).toHaveLength(1);

    const addedBonus = addAccountBonusResetState(
      addedGlobal.next,
      "c-1",
      {
        kind: "voucher",
        mode: "on-demand",
        scope: "both",
        expiresAt: new Date("2026-12-14T00:00:00.000Z"),
        label: "Promo voucher",
      },
      BASE_NOW,
    );
    expect(addedBonus.entry).not.toBeNull();
    const bonusId = addedBonus.entry!.id;

    const usedState = markBonusResetUsedState(
      addedBonus.next,
      "c-1",
      bonusId,
      BASE_NOW,
    );
    expect(usedState.accounts[0]?.bonusResets?.[0]?.usedAt).toBe(
      BASE_NOW.toISOString(),
    );
    // Normal short timer stays completely intact (non-destructive).
    expect(usedState.accounts[0]?.state.short.resetsAt).toBe(
      "2026-12-12T15:00:00.000Z",
    );

    const validated = validateAndNormalizeState(
      JSON.stringify(usedState),
      BASE_NOW,
    );
    expect(validated.recoveredFromCorruption).toBe(false);
    expect(validated.state.globalResets).toHaveLength(1);
    expect(validated.state.accounts[0]?.bonusResets).toHaveLength(1);

    const deletedBonus = deleteAccountBonusResetState(usedState, "c-1", bonusId);
    expect(deletedBonus.accounts[0]?.bonusResets).toHaveLength(0);

    const deletedGlobal = deleteGlobalResetState(
      deletedBonus,
      addedGlobal.event!.id,
    );
    expect(deletedGlobal.globalResets).toHaveLength(0);
  });

  it("auto-deletes expired or used entries strictly older than 24 hours while keeping recent ones", () => {
    const expired25hAgo = new Date(
      BASE_NOW.getTime() - 25 * 60 * 60 * 1000,
    ).toISOString();
    const expired23hAgo = new Date(
      BASE_NOW.getTime() - 23 * 60 * 60 * 1000,
    ).toISOString();

    const prunedBonus = pruneExpiredBonusResets(
      [
        {
          id: "old-expired",
          kind: "voucher",
          mode: "scheduled",
          scope: "both",
          scheduledAt: expired25hAgo,
          expiresAt: null,
          label: "Old",
          usedAt: null,
          createdAt: expired25hAgo,
        },
        {
          id: "recent-expired",
          kind: "voucher",
          mode: "scheduled",
          scope: "both",
          scheduledAt: expired23hAgo,
          expiresAt: null,
          label: "Recent",
          usedAt: null,
          createdAt: expired23hAgo,
        },
        {
          id: "old-used",
          kind: "banked",
          mode: "on-demand",
          scope: "short",
          scheduledAt: null,
          expiresAt: null,
          label: "Used long ago",
          usedAt: expired25hAgo,
          createdAt: expired25hAgo,
        },
      ],
      BASE_NOW,
    );

    expect(prunedBonus.map((b) => b.id)).toEqual(["recent-expired"]);

    const prunedGlobal = pruneExpiredGlobalResets(
      [
        {
          id: "g-old",
          target: "all",
          scope: "both",
          resetsAt: expired25hAgo,
          label: null,
          createdAt: expired25hAgo,
        },
        {
          id: "g-recent",
          target: "all",
          scope: "both",
          resetsAt: expired23hAgo,
          label: null,
          createdAt: expired23hAgo,
        },
      ],
      BASE_NOW,
    );
    expect(prunedGlobal.map((g) => g.id)).toEqual(["g-recent"]);
  });

  it("signals limitReached when an account already has MAX_ACCOUNT_BONUS_RESETS active entries", () => {
    const base = createDefaultAppState(BASE_NOW);
    const account = createAccountFromPreset("claude", {
      id: "c-1",
      now: BASE_NOW,
    });
    let state: AppStateV1 = { ...base, accounts: [account], selectedAccountId: "c-1" };

    for (let i = 0; i < MAX_ACCOUNT_BONUS_RESETS; i++) {
      const res = addAccountBonusResetState(
        state,
        "c-1",
        {
          kind: "voucher",
          mode: "on-demand",
          scope: "both",
          label: `V${i + 1}`,
        },
        BASE_NOW,
      );
      expect(res.limitReached).toBe(false);
      state = res.next;
    }

    const overflow = addAccountBonusResetState(
      state,
      "c-1",
      {
        kind: "voucher",
        mode: "on-demand",
        scope: "both",
        label: "Overflow",
      },
      BASE_NOW,
    );
    expect(overflow.limitReached).toBe(true);
    expect(overflow.entry).toBeNull();
    expect(overflow.next.accounts[0]?.bonusResets).toHaveLength(
      MAX_ACCOUNT_BONUS_RESETS,
    );
  });
});
