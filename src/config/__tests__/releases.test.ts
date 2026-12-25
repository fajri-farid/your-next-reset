import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CURRENT_VERSION, RELEASES } from "../releases";

describe("release metadata consistency", () => {
  it("matches package.json version and marks exactly one latest release", () => {
    const pkgPath = path.resolve(process.cwd(), "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
      version: string;
    };

    expect(CURRENT_VERSION).toBe(pkg.version);
    expect(RELEASES[0]?.version).toBe(CURRENT_VERSION);
    expect(RELEASES[0]?.isLatest).toBe(true);
    expect(RELEASES.filter((r) => r.isLatest)).toHaveLength(1);
  });

  it("provides both EN and ID notes and a matching CHANGELOG.md heading", () => {
    const changelogPath = path.resolve(process.cwd(), "CHANGELOG.md");
    const changelog = fs.readFileSync(changelogPath, "utf8");

    for (const release of RELEASES) {
      const enCount =
        release.en.added.length +
        (release.en.improved?.length ?? 0) +
        (release.en.fixed?.length ?? 0);
      const idCount =
        release.id.added.length +
        (release.id.improved?.length ?? 0) +
        (release.id.fixed?.length ?? 0);

      expect(release.en.summary.trim().length).toBeGreaterThan(0);
      expect(release.id.summary.trim().length).toBeGreaterThan(0);
      expect(enCount).toBeGreaterThan(0);
      expect(idCount).toBeGreaterThan(0);
      expect(changelog).toContain(`## [${release.version}]`);
    }
  });
});
