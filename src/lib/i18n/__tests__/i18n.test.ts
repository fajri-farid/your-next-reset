import { describe, expect, it } from "vitest";
import { en } from "../en";
import { id } from "../id";

function collectKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, val]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof val === "object" && val !== null) {
      return collectKeys(val as Record<string, unknown>, path);
    }
    return [path];
  });
}

describe("i18n EN/ID parity", () => {
  it("keeps 100% matching keys between en and id dictionaries", () => {
    const enKeys = collectKeys(en as unknown as Record<string, unknown>).sort();
    const idKeys = collectKeys(id as unknown as Record<string, unknown>).sort();
    expect(idKeys).toEqual(enKeys);
  });
});
