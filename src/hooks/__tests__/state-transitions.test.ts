import { describe, expect, it } from "vitest";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import { createDefaultAppState } from "@/lib/storage/validator";
import {
  addAccountState,
  applyPlatformResetState,
  applySmartQuotaBundleState,
  clearWeeklyWindowState,
  deleteAccountState,
  markFreshState,
  markHitLimitState,
  quickAddPresetState,
  startShortWindowState,
  updateAccountStrategyState,
  updateWindowQuotaState,
} from "../state-transitions";

describe("pure state transitions", () => {
  it("disambiguates duplicate provider presets with sequential numbers and selects the new account", () => {
    const base = createDefaultAppState(new Date("2026-12-05T08:00:00Z"));
    const first = quickAddPresetState(
      base,
      "chatgpt",
      new Date("2026-12-05T08:00:00Z"),
    );
    const second = quickAddPresetState(
      first.next,
      "chatgpt",
      new Date("2026-12-05T08:01:00Z"),
    );
    const afterDeleteFirst = deleteAccountState(second.next, first.account.id);
    const third = quickAddPresetState(
      afterDeleteFirst,
      "chatgpt",
      new Date("2026-12-05T08:02:00Z"),
    );

    expect(first.account.label).toBe("ChatGPT");
    expect(second.account.label).toBe("ChatGPT 2");
    expect(second.next.selectedAccountId).toBe(second.account.id);
    expect(second.next.accounts).toHaveLength(2);
    // Deleting the first account must not cause a duplicate "ChatGPT 2" label.
    expect(third.account.label).toBe("ChatGPT 3");
  });

  it("auto-numbers blank labels in addAccountState while respecting custom names", () => {
    const now = new Date("2026-12-05T08:00:00Z");
    const first = quickAddPresetState(createDefaultAppState(now), "claude", now);

    const blankSecond = addAccountState(
      first.next,
      {
        provider: "claude",
        label: "   ",
        launcherUrl: PROVIDER_PRESETS.claude.launcherUrl,
        shortRule: PROVIDER_PRESETS.claude.shortRule,
        weeklyRule: PROVIDER_PRESETS.claude.weeklyRule,
      },
      now,
    );
    expect(blankSecond.account.label).toBe("Claude 2");

    const customThird = addAccountState(
      blankSecond.next,
      {
        provider: "claude",
        label: "Claude Team",
        launcherUrl: PROVIDER_PRESETS.claude.launcherUrl,
        shortRule: PROVIDER_PRESETS.claude.shortRule,
        weeklyRule: PROVIDER_PRESETS.claude.weeklyRule,
      },
      now,
    );
    expect(customThird.account.label).toBe("Claude Team");
  });

  it("auto-syncs the 7-day window on first short start and clears cleanly", () => {
    const now = new Date("2026-12-05T08:00:00Z");
    const added = quickAddPresetState(createDefaultAppState(now), "claude", now);
    const started = startShortWindowState(added.next, added.account.id, now, {
      now,
    });

    expect(started.result?.weeklySynced).toBe(true);
    expect(started.next.accounts[0]?.state.weekly.resetsAt).toBeTruthy();

    const cleared = clearWeeklyWindowState(started.next, added.account.id);
    expect(cleared.accounts[0]?.state.weekly.resetsAt).toBeNull();
    expect(cleared.accounts[0]?.state.short.resetsAt).toBeTruthy();
  });

  it("supports direct weekly reset overrides, hit-limit locking, fresh reset, and delete fallback", () => {
    const now = new Date("2026-12-05T08:00:00Z");
    const first = quickAddPresetState(createDefaultAppState(now), "claude", now);
    const second = quickAddPresetState(first.next, "chatgpt", now);

    const weeklyTarget = new Date("2026-12-10T10:00:00Z");
    const withWeekly = applyPlatformResetState(
      second.next,
      second.account.id,
      weeklyTarget,
      { scope: "weekly", now },
    );
    expect(withWeekly.accounts[1]?.state.weekly.resetsAt).toBe(
      weeklyTarget.toISOString(),
    );

    const hit = markHitLimitState(withWeekly, second.account.id, now);
    expect(hit.accounts[1]?.state.short.hitLimitAt).toBe(now.toISOString());

    const fresh = markFreshState(hit, second.account.id);
    expect(fresh.accounts[1]?.state.short.resetsAt).toBeNull();

    const deleted = deleteAccountState(fresh, second.account.id);
    expect(deleted.accounts).toHaveLength(1);
    expect(deleted.selectedAccountId).toBe(first.account.id);
  });

  it("updates account workMode and poolName cleanly via updateAccountStrategyState", () => {
    const now = new Date("2026-12-06T08:00:00Z");
    const added = quickAddPresetState(createDefaultAppState(now), "claude", now);

    const updated = updateAccountStrategyState(added.next, added.account.id, {
      workMode: "parallel",
      poolName: "  Coding  ",
    });
    expect(updated.accounts[0]?.workMode).toBe("parallel");
    expect(updated.accounts[0]?.poolName).toBe("Coding");

    const clearedPool = updateAccountStrategyState(updated, added.account.id, {
      poolName: "   ",
    });
    expect(clearedPool.accounts[0]?.workMode).toBe("parallel");
    expect(clearedPool.accounts[0]?.poolName).toBeNull();
  });

  it("updates 5h/7d remaining quota, syncs 0% with HIT_LIMIT, and clears quota on Mark Fresh", () => {
    const now = new Date("2026-12-12T09:00:00Z");
    const added = quickAddPresetState(createDefaultAppState(now), "claude", now);
    const accId = added.account.id;

    // Setting 45% on short and 30% on weekly
    const withShort = updateWindowQuotaState(added.next, accId, "short", 45, {
      now,
    });
    const withBoth = updateWindowQuotaState(withShort, accId, "weekly", 30, {
      now,
    });
    expect(withBoth.accounts[0]?.state.short.quota?.remainingPct).toBe(45);
    expect(withBoth.accounts[0]?.state.weekly.quota?.remainingPct).toBe(30);

    // Setting 0% on short automatically marks HIT_LIMIT and initializes reset window
    const hitZero = updateWindowQuotaState(withBoth, accId, "short", 0, { now });
    expect(hitZero.accounts[0]?.state.short.quota?.remainingPct).toBe(0);
    expect(hitZero.accounts[0]?.state.short.hitLimitAt).toBe(now.toISOString());
    expect(hitZero.accounts[0]?.state.short.resetsAt).toBeTruthy();

    // Raising back to 25% clears HIT_LIMIT cleanly
    const raised = updateWindowQuotaState(hitZero, accId, "short", 25, { now });
    expect(raised.accounts[0]?.state.short.hitLimitAt).toBeNull();
    expect(raised.accounts[0]?.state.short.quota?.remainingPct).toBe(25);

    // Mark Fresh clears short quota while preserving weekly quota
    const fresh = markFreshState(raised, accId);
    expect(fresh.accounts[0]?.state.short.quota).toBeUndefined();
    expect(fresh.accounts[0]?.state.weekly.quota?.remainingPct).toBe(30);

    // Clear weekly removes weekly quota too
    const weeklyCleared = clearWeeklyWindowState(fresh, accId);
    expect(weeklyCleared.accounts[0]?.state.weekly.quota).toBeUndefined();
  });

  it("applies dual-window Smart Paste quota bundles atomically", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    const added = quickAddPresetState(createDefaultAppState(now), "claude", now);
    const accId = added.account.id;

    const next = applySmartQuotaBundleState(
      added.next,
      accId,
      {
        short: {
          resetsAt: new Date("2026-12-12T12:15:00Z"),
          remainingPct: 36,
          convertedFromUsedPct: 64,
          suggestHitLimit: false,
        },
        weekly: {
          resetsAt: new Date("2026-12-17T10:00:00Z"),
          remainingPct: 22,
          convertedFromUsedPct: 78,
          suggestHitLimit: false,
        },
      },
      { now },
    );

    const acc = next.accounts[0];
    expect(acc?.state.short.resetsAt).toBe("2026-12-12T12:15:00.000Z");
    expect(acc?.state.short.quota?.remainingPct).toBe(36);
    expect(acc?.state.weekly.resetsAt).toBe("2026-12-17T10:00:00.000Z");
    expect(acc?.state.weekly.quota?.remainingPct).toBe(22);
  });

  it("preserves standalone 7d quota on first short start and clears stale 0% when un-limiting via platform reset", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    const added = quickAddPresetState(createDefaultAppState(now), "claude", now);
    const accId = added.account.id;

    const withStandaloneWeekly = updateWindowQuotaState(
      added.next,
      accId,
      "weekly",
      40,
      { now },
    );
    const started = startShortWindowState(withStandaloneWeekly, accId, now, {
      now,
    });
    expect(started.next.accounts[0]?.state.weekly.quota?.remainingPct).toBe(40);

    // Hit limit sets 0%, then pasting a fresh non-limit reset clears the stale 0%.
    const limited = markHitLimitState(started.next, accId, now);
    expect(limited.accounts[0]?.state.short.quota?.remainingPct).toBe(0);

    const refreshedReset = applyPlatformResetState(
      limited,
      accId,
      new Date("2026-12-12T14:00:00Z"),
      { scope: "short", markHitLimit: false, now },
    );
    expect(refreshedReset.accounts[0]?.state.short.hitLimitAt).toBeNull();
    expect(refreshedReset.accounts[0]?.state.short.quota).toBeUndefined();
  });
});
