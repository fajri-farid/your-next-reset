import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type { GlobalResetEvent } from "@/features/accounts/types";
import { evaluateRelaySignal } from "../engine/relay-signal";

describe("evaluateRelaySignal (multi-account headroom & handoff engine)", () => {
  const now = new Date("2026-12-12T10:00:00Z");

  it("returns null when fewer than 2 accounts exist", () => {
    const single = createAccountFromPreset("claude", { id: "a1", now });
    expect(evaluateRelaySignal([single], [], now)).toBeNull();
  });

  it("triggers a switch signal when an active account drops to <=20% left and another is READY", () => {
    const work = createAccountFromPreset("claude", {
      id: "work",
      label: "Claude Work",
      now,
    });
    work.state.short.startedAt = "2026-12-12T08:00:00Z";
    work.state.short.resetsAt = "2026-12-12T13:00:00Z";
    work.state.short.quota = {
      remainingPct: 15,
      updatedAt: "2026-12-12T09:50:00Z",
    };

    const personal = createAccountFromPreset("claude", {
      id: "personal",
      label: "Claude Personal",
      now,
    });

    const signal = evaluateRelaySignal([work, personal], [], now, "work");
    expect(signal?.kind).toBe("switch");
    expect(signal?.recommended.account.id).toBe("personal");
    expect(signal?.constrainedAccount?.account.id).toBe("work");
    expect(signal?.constrainedAccount?.lowScope).toBe("short");
  });

  it("triggers a switch signal when weekly 7d quota is critically low (<=15%) and prefers healthier active account", () => {
    const primary = createAccountFromPreset("claude", {
      id: "a1",
      label: "Claude #1",
      now,
    });
    primary.state.short.startedAt = "2026-12-12T08:00:00Z";
    primary.state.short.resetsAt = "2026-12-12T13:00:00Z";
    primary.state.short.quota = { remainingPct: 60, updatedAt: now.toISOString() };
    primary.state.weekly.startedAt = "2026-12-06T08:00:00Z";
    primary.state.weekly.resetsAt = "2026-12-13T08:00:00Z";
    primary.state.weekly.quota = { remainingPct: 10, updatedAt: now.toISOString() };

    const secondary = createAccountFromPreset("chatgpt", {
      id: "a2",
      label: "ChatGPT",
      now,
    });
    secondary.state.short.startedAt = "2026-12-12T09:00:00Z";
    secondary.state.short.resetsAt = "2026-12-12T14:00:00Z";
    secondary.state.short.quota = { remainingPct: 75, updatedAt: now.toISOString() };

    const signal = evaluateRelaySignal([primary, secondary], [], now);
    expect(signal?.kind).toBe("switch");
    expect(signal?.recommended.account.id).toBe("a2");
    expect(signal?.constrainedAccount?.lowScope).toBe("weekly");
  });

  it("keeps backup accounts behind healthy primary accounts until needed", () => {
    const backup = createAccountFromPreset("claude", {
      id: "backup",
      label: "Claude Backup",
      workMode: "backup",
      now,
    });
    const activePrimary = createAccountFromPreset("claude", {
      id: "main",
      label: "Claude Main",
      workMode: "relay",
      now,
    });
    activePrimary.state.short.startedAt = "2026-12-12T08:00:00Z";
    activePrimary.state.short.resetsAt = "2026-12-12T13:00:00Z";
    activePrimary.state.short.quota = {
      remainingPct: 60,
      updatedAt: now.toISOString(),
    };

    const signal = evaluateRelaySignal([backup, activePrimary], [], now);
    expect(signal?.kind).toBe("best");
    expect(signal?.recommended.account.id).toBe("main");
  });

  it("picks earliest unlock (including global resets) when all accounts are on cooldown", () => {
    const a1 = createAccountFromPreset("claude", {
      id: "a1",
      label: "Claude A",
      now,
    });
    a1.state.short.startedAt = "2026-12-12T08:00:00Z";
    a1.state.short.resetsAt = "2026-12-12T13:00:00Z";
    a1.state.short.hitLimitAt = "2026-12-12T09:30:00Z";

    const a2 = createAccountFromPreset("chatgpt", {
      id: "a2",
      label: "ChatGPT B",
      now,
    });
    a2.state.short.startedAt = "2026-12-12T09:00:00Z";
    a2.state.short.resetsAt = "2026-12-12T14:00:00Z";
    a2.state.short.hitLimitAt = "2026-12-12T09:45:00Z";

    const globalResets: GlobalResetEvent[] = [
      {
        id: "g1",
        target: "chatgpt",
        scope: "short",
        resetsAt: "2026-12-12T11:30:00Z",
        label: "Early global reset",
        createdAt: "2026-12-12T08:00:00Z",
      },
    ];

    const signal = evaluateRelaySignal([a1, a2], globalResets, now);
    expect(signal?.kind).toBe("all-cooldown");
    expect(signal?.recommended.account.id).toBe("a2");
    expect(signal?.recommended.effectiveUnlockAt?.toISOString()).toBe(
      "2026-12-12T11:30:00.000Z",
    );
  });

  it("keeps recommending a healthy active primary account instead of triggering a fresh READY clock early", () => {
    const active = createAccountFromPreset("claude", {
      id: "active",
      label: "Claude Work",
      now,
    });
    active.state.short.startedAt = "2026-12-12T08:00:00Z";
    active.state.short.resetsAt = "2026-12-12T13:00:00Z";
    active.state.short.quota = { remainingPct: 80, updatedAt: now.toISOString() };

    const fresh = createAccountFromPreset("claude", {
      id: "fresh",
      label: "Claude Personal",
      now,
    });

    const signal = evaluateRelaySignal([fresh, active], [], now);
    expect(signal?.kind).toBe("best");
    expect(signal?.recommended.account.id).toBe("active");
  });

  it("suppresses noisy banners when all accounts are identically READY with no quota recorded", () => {
    const a1 = createAccountFromPreset("claude", { id: "a1", now });
    const a2 = createAccountFromPreset("chatgpt", { id: "a2", now });
    expect(evaluateRelaySignal([a1, a2], [], now)).toBeNull();
  });
});
