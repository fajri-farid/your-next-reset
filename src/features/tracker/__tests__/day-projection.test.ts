import { describe, expect, it } from "vitest";
import {
  createAccountFromPreset,
  DEFAULT_USER_PREFERENCES,
} from "@/features/accounts/presets";
import { projectDayResetChain } from "../engine/day-projection";

describe("projectDayResetChain (auto-reflow, buffer, sleep cutoff, drift)", () => {
  it("projects full-day reset chain and respects sleep cutoff", () => {
    const now = new Date(2026, 11, 4, 8, 0, 0);
    const acc = createAccountFromPreset("antigravity", { id: "ag-1", now });
    acc.state.short.startedAt = new Date(2026, 11, 4, 6, 0, 0).toISOString();
    acc.state.short.resetsAt = new Date(2026, 11, 4, 11, 0, 0).toISOString();

    const chain = projectDayResetChain(acc, DEFAULT_USER_PREFERENCES, now);

    // 06:00->11:00 (active), 11:00->16:00, 16:00->21:00, 21:00->02:00 (after-sleep)
    expect(chain.slots).toHaveLength(4);
    expect(chain.slots[0].state).toBe("active");
    expect(chain.slots[1].state).toBe("projected");
    expect(chain.slots[2].state).toBe("projected");
    expect(chain.slots[3].state).toBe("after-sleep");
    expect(chain.drift.sessionsBeforeSleep).toBe(3);
    expect(chain.drift.hasAfterSleepOverflow).toBe(true);
  });

  it("auto-reflows remaining slots with realistic buffer and reports schedule drift", () => {
    const now = new Date(2026, 11, 4, 12, 30, 0);
    const acc = createAccountFromPreset("antigravity", { id: "ag-2", now });
    acc.state.short.todayCompletedSlots = [
      {
        startedAt: new Date(2026, 11, 4, 6, 0, 0).toISOString(),
        endedAt: new Date(2026, 11, 4, 11, 0, 0).toISOString(),
      },
    ];
    acc.state.short.plannedStartAt = new Date(2026, 11, 4, 11, 0, 0).toISOString();
    acc.state.short.startedAt = new Date(2026, 11, 4, 12, 20, 0).toISOString();
    acc.state.short.resetsAt = new Date(2026, 11, 4, 17, 20, 0).toISOString();

    const chain = projectDayResetChain(
      acc,
      { ...DEFAULT_USER_PREFERENCES, sessionBufferMinutes: 15 },
      now,
    );

    expect(chain.drift.isDrifted).toBe(true);
    expect(chain.drift.driftMinutes).toBe(80);
    expect(chain.drift.recoversTomorrowMorning).toBe(true);
    // Slot 3 starts at 17:20 + 15m = 17:35 -> ends 22:35 (still fits before 23:00!)
    expect(chain.slots[2].startedAt.getHours()).toBe(17);
    expect(chain.slots[2].startedAt.getMinutes()).toBe(35);
    expect(chain.slots[2].resetsAt.getHours()).toBe(22);
    expect(chain.slots[2].resetsAt.getMinutes()).toBe(35);
    expect(chain.slots[2].state).toBe("projected");
    expect(chain.drift.sessionsBeforeSleep).toBe(3);
  });

  it("supports night-owl sleepTime past midnight", () => {
    const now = new Date(2026, 11, 4, 21, 0, 0);
    const acc = createAccountFromPreset("chatgpt", { id: "gpt-1", now });
    acc.state.short.startedAt = new Date(2026, 11, 4, 18, 0, 0).toISOString();
    acc.state.short.resetsAt = new Date(2026, 11, 4, 23, 0, 0).toISOString();

    const chain = projectDayResetChain(
      acc,
      { ...DEFAULT_USER_PREFERENCES, wakeTime: "08:00", sleepTime: "04:30" },
      now,
    );

    // 18:00->23:00 (active), 23:00->04:00 (fits before 04:30 next day!), 04:00->09:00 (after-sleep)
    expect(chain.slots[1].state).toBe("projected");
    expect(chain.slots[1].resetsAt.getDate()).toBe(5);
    expect(chain.slots[1].resetsAt.getHours()).toBe(4);
    expect(chain.slots[2].state).toBe("after-sleep");
  });

  it("does not flag drift on the first session or for minor < 15m differences", () => {
    const now = new Date(2026, 11, 5, 1, 0, 0);
    const acc = createAccountFromPreset("claude", { id: "c-1", now });
    acc.state.short.plannedStartAt = new Date(2026, 11, 5, 0, 52, 0).toISOString();
    acc.state.short.startedAt = new Date(2026, 11, 5, 1, 0, 0).toISOString();
    acc.state.short.resetsAt = new Date(2026, 11, 5, 6, 0, 0).toISOString();

    const chain = projectDayResetChain(acc, DEFAULT_USER_PREFERENCES, now);
    expect(chain.drift.isDrifted).toBe(false);
    expect(chain.drift.driftMinutes).toBe(0);
  });

  it("ignores completed slots from previous days and long >= 6h breaks", () => {
    const now = new Date(2026, 11, 5, 20, 30, 0);
    const acc = createAccountFromPreset("claude", { id: "c-2", now });
    acc.state.short.todayCompletedSlots = [
      {
        startedAt: new Date(2026, 11, 4, 22, 0, 0).toISOString(),
        endedAt: new Date(2026, 11, 5, 3, 0, 0).toISOString(),
      },
      {
        startedAt: new Date(2026, 11, 4, 10, 0, 0).toISOString(),
        endedAt: new Date(2026, 11, 4, 15, 0, 0).toISOString(),
      },
    ];
    acc.state.short.plannedStartAt = new Date(2026, 11, 5, 3, 0, 0).toISOString();
    acc.state.short.startedAt = new Date(2026, 11, 5, 19, 30, 0).toISOString();
    acc.state.short.resetsAt = new Date(2026, 11, 6, 0, 30, 0).toISOString();

    const chain = projectDayResetChain(acc, DEFAULT_USER_PREFERENCES, now);
    // Yesterday's slot (Dec 4 15:00) is filtered out; 16.5h gap since 03:00 is not flagged as drift.
    expect(chain.slots.filter((s) => s.state === "completed")).toHaveLength(1);
    expect(chain.drift.isDrifted).toBe(false);
  });
});
