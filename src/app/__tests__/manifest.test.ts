import { describe, expect, it } from "vitest";
import manifest from "../manifest";

describe("web app manifest", () => {
  it("exposes installable PWA metadata with Pocket and Interactive Demo shortcuts", () => {
    const data = manifest();

    expect(data.id).toBe("/");
    expect(data.start_url).toBe("/");
    expect(data.scope).toBe("/");
    expect(data.display).toBe("standalone");
    expect(data.icons?.length).toBeGreaterThanOrEqual(3);

    const shortcuts = data.shortcuts ?? [];
    expect(shortcuts).toHaveLength(2);
    expect(shortcuts[0]).toMatchObject({
      name: "Open Pocket",
      short_name: "Pocket",
      url: "/pocket",
    });
    expect(shortcuts[1]).toMatchObject({
      name: "Try Interactive Demo",
      short_name: "Try Demo",
      url: "/?demo=1",
    });

    for (const shortcut of shortcuts) {
      expect(shortcut.url.startsWith("/")).toBe(true);
      expect(shortcut.icons?.[0]).toMatchObject({
        src: "/icons/nextreset-192.png",
        sizes: "192x192",
        type: "image/png",
      });
    }
  });
});
