import { describe, expect, it } from "vitest";
import { createAccountFromPreset, PROVIDER_PRESETS } from "../presets";

describe("account presets", () => {
  it("provides sensible editable defaults for Claude, ChatGPT, and Antigravity", () => {
    expect(PROVIDER_PRESETS.claude.shortRule.durationMinutes).toBe(300);
    expect(PROVIDER_PRESETS.claude.shortRule.rounding).toBe("floor-hour");
    expect(PROVIDER_PRESETS.chatgpt.shortRule.durationMinutes).toBe(300);
    expect(PROVIDER_PRESETS.antigravity.shortRule.durationMinutes).toBe(300);
    expect(PROVIDER_PRESETS.antigravity.launcherUrl).toBeNull();
  });

  it("creates isolated account instances with sanitized launcher URLs", () => {
    const now = new Date(2026, 11, 4, 8, 0, 0);
    const acc = createAccountFromPreset("claude", {
      id: "claude-work",
      label: "  Claude Work  ",
      launcherUrl: "javascript:alert(1)",
      now,
    });

    expect(acc.id).toBe("claude-work");
    expect(acc.label).toBe("Claude Work");
    expect(acc.launcherUrl).toBeNull();
    expect(acc.state.short.resetsAt).toBeNull();
    expect(acc.createdAt).toBe(now.toISOString());
  });
});
