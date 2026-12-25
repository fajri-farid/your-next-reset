import { describe, expect, it } from "vitest";
import { collectPlannedSayHiActions } from "@/features/planner/engine/saved-plans";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import { evaluateRelaySignal } from "@/features/tracker/engine/relay-signal";
import { validateAndNormalizeState } from "@/lib/storage/validator";
import { createDemoAppState } from "../engine/demo-state";

const NOW = new Date("2026-12-26T08:00:00.000Z");

describe("createDemoAppState", () => {
  it("builds a valid AppStateV1 that passes strict storage validation cleanly", () => {
    const demo = createDemoAppState(NOW, "en");
    const validated = validateAndNormalizeState(JSON.stringify(demo), NOW);

    expect(validated.recoveredFromCorruption).toBe(false);
    expect(validated.state.accounts).toHaveLength(3);
    expect(validated.state.globalResets).toHaveLength(1);
    expect(validated.state.sayHiPlans).toHaveLength(1);
    expect(validated.state.selectedAccountId).toBe("demo-claude-work");
    // Launcher URLs stay cleared so demo exploration never opens external tabs.
    expect(validated.state.accounts.every((acc) => acc.launcherUrl === null)).toBe(
      true,
    );
  });

  it("showcases HIT_LIMIT + earlier Global Reset, READY Relay handoff, RESET_SOON, weekly pace, and Say Hi plan", () => {
    const demo = createDemoAppState(NOW, "id");
    const [work, personal, chatgpt] = demo.accounts;

    const workView = deriveAccountAvailability(work, demo.globalResets, NOW);
    const personalView = deriveAccountAvailability(personal, demo.globalResets, NOW);
    const chatgptView = deriveAccountAvailability(chatgpt, demo.globalResets, NOW);

    expect(workView.status).toBe("HIT_LIMIT");
    expect(workView.effectiveShort.source).toBe("global");
    expect(workView.effectiveShort.isEarlierThanNormal).toBe(true);
    expect(workView.weeklyQuotaPace).not.toBeNull();

    expect(personalView.status).toBe("READY");
    expect(chatgptView.status).toBe("RESET_SOON");

    const relay = evaluateRelaySignal(demo.accounts, demo.globalResets, NOW, work.id);
    expect(relay?.kind).toBe("switch");
    expect(relay?.recommended.account.id).toBe(personal.id);

    const sayHiActions = collectPlannedSayHiActions({
      sayHiPlans: demo.sayHiPlans,
      accounts: demo.accounts,
      globalResets: demo.globalResets,
      now: NOW,
    });
    expect(sayHiActions.length).toBeGreaterThanOrEqual(1);
    expect(demo.preferences.locale).toBe("id");
    expect(demo.globalResets?.[0].label).toContain("Global reset");
  });
});
