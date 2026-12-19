import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import { buildPushLabelMirror } from "../build-label-mirror";

describe("buildPushLabelMirror", () => {
  it("maps account ids to labels with localized notification strings", () => {
    const account = createAccountFromPreset("claude", { id: "claude-1", label: "Claude Kerja" });
    const mirror = buildPushLabelMirror({
      accounts: [account],
      globalResets: [
        {
          id: "global-1",
          target: "all",
          scope: "both",
          resetsAt: "2026-12-20T00:00:00.000Z",
          label: "Weekend",
          createdAt: "2026-12-19T00:00:00.000Z",
        },
      ],
      locale: "id",
    });

    expect(mirror.accounts["claude-1"]).toEqual({ label: "Claude Kerja", provider: "claude" });
    expect(mirror.globals["global-1"]).toBe("Weekend");
    expect(mirror.strings.shortReady).toBe("{name} siap dipakai");
    expect(Object.keys(mirror.providers)).toEqual(["claude", "chatgpt", "antigravity"]);
  });
});
