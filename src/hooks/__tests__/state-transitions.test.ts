import { describe, expect, it } from "vitest";
import { createDefaultAppState } from "@/lib/storage/validator";
import {
  applyPlatformResetState,
  clearWeeklyWindowState,
  deleteAccountState,
  markFreshState,
  markHitLimitState,
  quickAddPresetState,
  startShortWindowState,
  updateAccountStrategyState,
} from "../state-transitions";

describe("pure state transitions", () => {
  it("disambiguates duplicate provider presets with #2 and selects the new account", () => {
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

    expect(first.account.label).toBe("ChatGPT");
    expect(second.account.label).toBe("ChatGPT #2");
    expect(second.next.selectedAccountId).toBe(second.account.id);
    expect(second.next.accounts).toHaveLength(2);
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
});
