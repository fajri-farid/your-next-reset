import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type { SavedSayHiPlanRecord } from "@/features/accounts/types";
import {
  deleteSayHiPlanState,
  mergeLegacySayHiPlansState,
  pruneExpiredSayHiPlansState,
  saveSayHiPlanState,
} from "@/hooks/say-hi-plan-transitions";
import { createDefaultAppState } from "@/lib/storage/validator";
import {
  collectPlannedSayHiActions,
  deserializeSayHiPlan,
  isSayHiActionSatisfied,
  MAX_SAVED_SAY_HI_PLANS,
  resolveDisplayAccountLabels,
  serializeSayHiPlan,
} from "../engine/saved-plans";

const BASE = new Date("2026-12-25T10:00:00.000Z");
const plusHours = (hours: number) =>
  new Date(BASE.getTime() + hours * 3_600_000);

function makePlan(id: string, overrides?: { workInHours?: number; pingInHours?: number; accountId?: string; label?: string }) {
  const workAt = plusHours(overrides?.workInHours ?? 8);
  const pingAt = plusHours(overrides?.pingInHours ?? 4);
  const resetAt = plusHours((overrides?.pingInHours ?? 4) + 5);
  return {
    id,
    workAt,
    savedAt: BASE,
    rows: [
      {
        account: {
          id: overrides?.accountId ?? "acc-claude",
          label: overrides?.label ?? "Claude Work",
          provider: "claude" as const,
        },
        kind: "say-hi" as const,
        pingAt,
        resetAt,
        unlockAt: null,
        targetResetAt: resetAt,
      },
    ],
  };
}

describe("saved Say Hi plans engine and transitions", () => {
  it("round-trips serialized and deserialized plans cleanly", () => {
    const plan = makePlan("plan-1");
    const serialized = serializeSayHiPlan(plan);
    const restored = deserializeSayHiPlan(serialized);
    expect(restored).toEqual(plan);
  });

  it("detects when a live account already covers workAt", () => {
    const account = createAccountFromPreset("claude", {
      id: "acc-claude",
      label: "Claude Work",
      now: BASE,
    });
    const workAt = plusHours(8);

    // READY account still needs Say Hi
    expect(isSayHiActionSatisfied(account, [], workAt, BASE)).toBe(false);

    // Running window ending BEFORE workAt is not enough
    account.state.short.startedAt = BASE.toISOString();
    account.state.short.resetsAt = plusHours(5).toISOString();
    expect(isSayHiActionSatisfied(account, [], workAt, BASE)).toBe(false);

    // Running window ending AT or AFTER workAt satisfies Say Hi
    account.state.short.resetsAt = plusHours(9).toISOString();
    expect(isSayHiActionSatisfied(account, [], workAt, BASE)).toBe(true);

    // Blocked account does NOT satisfy Say Hi
    account.state.short.hitLimitAt = BASE.toISOString();
    expect(isSayHiActionSatisfied(account, [], workAt, BASE)).toBe(false);
  });

  it("collects, sorts, deduplicates, and enriches upcoming Say Hi actions", () => {
    const claude = createAccountFromPreset("claude", {
      id: "acc-claude",
      label: "Claude Renamed",
      now: BASE,
    });
    const chatgpt = createAccountFromPreset("chatgpt", {
      id: "acc-gpt",
      label: "ChatGPT Main",
      now: BASE,
    });

    const planLate: SavedSayHiPlanRecord = serializeSayHiPlan(
      makePlan("p-late", { workInHours: 10, pingInHours: 5, accountId: claude.id, label: "Old Label" }),
    );
    const planDupSameMinute: SavedSayHiPlanRecord = serializeSayHiPlan(
      makePlan("p-dup", { workInHours: 11, pingInHours: 5, accountId: claude.id, label: "Old Label" }),
    );
    const planDue: SavedSayHiPlanRecord = serializeSayHiPlan(
      makePlan("p-due", { workInHours: 4, pingInHours: -1, accountId: chatgpt.id, label: "ChatGPT Main" }),
    );
    const planExpired: SavedSayHiPlanRecord = serializeSayHiPlan(
      makePlan("p-expired", { workInHours: -1, pingInHours: -5, accountId: claude.id }),
    );

    const actions = collectPlannedSayHiActions({
      sayHiPlans: [planLate, planDupSameMinute, planDue, planExpired],
      accounts: [claude, chatgpt],
      now: BASE,
    });

    expect(actions).toHaveLength(2);
    expect(actions[0]).toMatchObject({
      accountId: chatgpt.id,
      accountLabel: "ChatGPT Main",
      isDueNow: true,
      canStartNow: true,
      isSatisfied: false,
    });
    expect(actions[1]).toMatchObject({
      accountId: claude.id,
      accountLabel: "Claude Renamed",
      isDueNow: false,
      canStartNow: true,
      isSatisfied: false,
    });
  });

  it("saves, deletes, prunes, enforces plan limit, and migrates legacy plans safely", () => {
    let state = createDefaultAppState(BASE);
    for (let i = 0; i < MAX_SAVED_SAY_HI_PLANS; i += 1) {
      const outcome = saveSayHiPlanState(state, makePlan(`plan-${i}`), BASE);
      expect(outcome.saved).not.toBeNull();
      expect(outcome.limitReached).toBe(false);
      state = outcome.next;
    }
    expect(state.sayHiPlans).toHaveLength(MAX_SAVED_SAY_HI_PLANS);

    const overflow = saveSayHiPlanState(state, makePlan("plan-extra"), BASE);
    expect(overflow.saved).toBeNull();
    expect(overflow.limitReached).toBe(true);

    const afterDelete = deleteSayHiPlanState(state, "plan-0", BASE);
    expect(afterDelete.sayHiPlans).toHaveLength(MAX_SAVED_SAY_HI_PLANS - 1);

    const pruned = pruneExpiredSayHiPlansState(afterDelete, plusHours(9));
    expect(pruned.changed).toBe(true);
    expect(pruned.next.sayHiPlans).toBeUndefined();

    const migrated = mergeLegacySayHiPlansState(
      pruned.next,
      [makePlan("legacy-1", { workInHours: 12 }), makePlan("legacy-expired", { workInHours: -1 })],
      BASE,
    );
    expect(migrated.migratedIds).toEqual(["legacy-1", "legacy-expired"]);
    expect(migrated.next.sayHiPlans?.map((p) => p.id)).toEqual(["legacy-1"]);
  });

  it("disambiguates duplicate account labels with numbered suffixes", () => {
    const first = createAccountFromPreset("claude", { id: "c1", label: "Claude", now: BASE });
    const second = createAccountFromPreset("claude", { id: "c2", label: "Claude", now: BASE });
    const gpt = createAccountFromPreset("chatgpt", { id: "g1", label: "ChatGPT", now: BASE });

    const labels = resolveDisplayAccountLabels([first, second, gpt]);
    expect(labels.get("c1")).toBe("Claude (1)");
    expect(labels.get("c2")).toBe("Claude (2)");
    expect(labels.get("g1")).toBe("ChatGPT");
  });
});
