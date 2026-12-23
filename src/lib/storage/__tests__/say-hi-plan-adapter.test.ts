import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import { LocalSayHiPlanAdapter, type SavedSayHiPlan } from "../say-hi-plan-adapter";

const savedAt = new Date("2026-12-25T02:00:00.000Z");
const workAt = new Date("2026-12-25T04:00:00.000Z");
const resetAt = new Date("2026-12-25T05:00:00.000Z");

function fixture() {
  const data: Record<string, string> = {};
  Object.defineProperties(data, {
    getItem: { value: (key: string) => data[key] ?? null },
    setItem: { value: (key: string, value: string) => { data[key] = value; } },
    removeItem: { value: (key: string) => { delete data[key]; } },
  });
  const adapter = () => new LocalSayHiPlanAdapter(() => data as unknown as Storage);
  const account = createAccountFromPreset("claude", { now: savedAt, id: "qa-claude" });
  const plan: SavedSayHiPlan = {
    id: "saved1", savedAt, workAt, rows: [{
      account, kind: "say-hi-now", pingAt: savedAt, resetAt, unlockAt: null,
      targetResetAt: resetAt, adjustment: "rounding", staggerMissed: true,
    }],
  };
  return { data, adapter, plan };
}

describe("saved Say Hi plans", () => {
  it("reloads a saved plan with its original dates and only the account display fields", () => {
    const { data, adapter, plan } = fixture();
    expect(adapter().save(plan)).toBe(true);
    expect(adapter().load()?.[0]).toMatchObject({
      workAt, savedAt, rows: [{ pingAt: savedAt, resetAt, staggerMissed: true, account: { id: "qa-claude", provider: "claude" } }],
    });
    const raw = Object.values(data)[0];
    expect(raw).not.toContain("launcherUrl");
    expect(raw).not.toContain("weeklyRule");
  });

  it("can save and delete one plan without replacing other plans or tracker data", () => {
    const { data, adapter, plan } = fixture();
    data["unrelated-tracker"] = "existing";
    expect(adapter().save(plan)).toBe(true);
    expect(adapter().save(plan)).toBe(false);
    expect(adapter().save({ ...plan, id: "saved2" })).toBe(true);
    expect(adapter().remove(plan.id)).toBe(true);
    expect(adapter().load()?.map(({ id }) => id)).toEqual(["saved2"]);
    expect(data["unrelated-tracker"]).toBe("existing");
  });

  it("skips corrupt snapshots and reports unavailable storage without throwing", () => {
    const { data, adapter, plan } = fixture();
    adapter().save(plan);
    const key = Object.keys(data)[0];
    data[key] = data[key].replace(resetAt.toISOString(), "impossible date");
    expect(adapter().load()).toEqual([]);
    const blocked = new LocalSayHiPlanAdapter(() => { throw new Error("unavailable"); });
    expect(blocked.load()).toBeNull();
    expect(blocked.save(plan)).toBe(false);
    expect(blocked.remove(plan.id)).toBe(false);
  });

  it("keeps a plan after Say Hi and deletes it when work starts without touching tracker data", () => {
    const { data, adapter, plan } = fixture();
    const store = adapter();
    data["unrelated-tracker"] = "existing";
    store.save(plan);
    const later = new Date(+workAt + 3_600_000);
    store.save({ ...plan, id: "later", workAt: later });
    expect(store.pruneExpired(new Date(+workAt - 1))?.map(({ id }) => id)).toEqual([plan.id, "later"]);
    expect(store.pruneExpired(workAt)?.map(({ id }) => id)).toEqual(["later"]);
    expect(adapter().load()?.map(({ id }) => id)).toEqual(["later"]);
    expect(data["unrelated-tracker"]).toBe("existing");
  });
});
