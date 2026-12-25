import { describe, expect, it } from "vitest";
import {
  createAccountFromPreset,
  PROVIDER_PRESETS,
  suggestNextAccountLabel,
} from "../presets";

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

  it("numbers sequential accounts per provider without duplicating existing or legacy labels", () => {
    expect(suggestNextAccountLabel("claude", [])).toBe("Claude");
    expect(
      suggestNextAccountLabel("claude", [
        { provider: "chatgpt", label: "ChatGPT" },
      ]),
    ).toBe("Claude");

    // 2nd and 3rd accounts on the same provider increment cleanly.
    expect(
      suggestNextAccountLabel("claude", [
        { provider: "claude", label: "Claude" },
      ]),
    ).toBe("Claude 2");
    expect(
      suggestNextAccountLabel("claude", [
        { provider: "claude", label: "Claude" },
        { provider: "claude", label: "Claude 2" },
      ]),
    ).toBe("Claude 3");

    // Custom-named same-provider accounts still count toward the suggested number.
    expect(
      suggestNextAccountLabel("claude", [
        { provider: "claude", label: "Claude Work" },
        { provider: "claude", label: "Claude Personal" },
      ]),
    ).toBe("Claude 3");

    // Avoids case-insensitive collisions, deleted-first collisions, and legacy `#N` names.
    expect(
      suggestNextAccountLabel("claude", [
        { provider: "claude", label: "claude 2" },
      ]),
    ).toBe("Claude 3");
    expect(
      suggestNextAccountLabel("chatgpt", [
        { provider: "chatgpt", label: "ChatGPT #2" },
      ]),
    ).toBe("ChatGPT 3");
    expect(
      suggestNextAccountLabel("antigravity", [
        { provider: "chatgpt", label: "Antigravity" },
      ]),
    ).toBe("Antigravity 2");
  });
});
