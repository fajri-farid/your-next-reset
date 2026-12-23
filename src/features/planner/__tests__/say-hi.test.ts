import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type { AccountConfig, GlobalResetEvent } from "@/features/accounts/types";
import { planSayHi } from "../engine/say-hi";

const at = (hour: number, minute = 0, day = 25) => new Date(2026, 11, day, hour, minute);
const workAt = at(22);

function account(id: string, provider: AccountConfig["provider"] = "chatgpt", durationMinutes = 180) {
  const entry = createAccountFromPreset(provider, { id, now: at(12) });
  return { ...entry, shortRule: { durationMinutes, rounding: "exact", triggerMode: "triggered" } } satisfies AccountConfig;
}

function plan(accounts: AccountConfig[], options: Partial<Parameters<typeof planSayHi>[0]> = {}) {
  return planSayHi({
    accounts, now: at(12), workAt, timeLeftMinutes: 60, staggerMinutes: 30,
    independentIds: new Set(), accountTargets: new Map(), ...options,
  });
}

function start(entry: AccountConfig, resetAt: Date, startedAt = at(15)) {
  entry.state.short.startedAt = startedAt.toISOString();
  entry.state.short.resetsAt = resetAt.toISOString();
}

describe("Say Hi strategy", () => {
  it("uses a separate target per provider and orders same-provider actions chronologically", () => {
    const rows = plan([account("gpt1"), account("gpt2"), account("agi", "antigravity", 300)]);
    expect(rows.map((row) => [row.account.id, row.pingAt, row.resetAt])).toEqual([
      ["agi", at(18), at(23)],
      ["gpt2", at(19, 30), at(22, 30)],
      ["gpt1", at(20), at(23)],
    ]);
  });

  it("uses custom account targets and allows same-provider accounts to plan independently", () => {
    const rows = plan([account("gpt1"), account("gpt2"), account("agi", "antigravity", 300)], {
      independentIds: new Set(["gpt2"]), accountTargets: new Map([["agi", 30]]),
    });
    expect(rows.map((row) => [row.account.id, row.resetAt])).toEqual([
      ["agi", at(22, 30)], ["gpt1", at(23)], ["gpt2", at(23)],
    ]);
  });

  it("uses the running reset as the same-provider anchor and leaves the account untouched", () => {
    const active = account("gpt1", "chatgpt", 240);
    start(active, at(22, 40), at(18, 40));
    const original = structuredClone(active);
    const rows = plan([active, account("gpt2")], { now: at(19, 45) });
    expect(rows[0]).toMatchObject({ kind: "say-hi-now", pingAt: at(19, 45), resetAt: at(22, 45) });
    expect(rows[1]).toMatchObject({ kind: "active", resetAt: at(22, 40), pingAt: null });
    expect(active).toEqual(original);
    expect(plan([active, account("gpt2")], { now: at(19) })[0]).toMatchObject({
      targetResetAt: at(22, 10), pingAt: at(19, 10), resetAt: at(22, 10),
    });
  });

  it("never suggests a past ping or a second ping before the current window resets", () => {
    const active = account("gpt1");
    start(active, at(21), at(18));
    const rows = plan([active], { now: at(20, 15) });
    expect(rows[0]).toMatchObject({ kind: "say-hi", pingAt: at(21), resetAt: at(0, 0, 26) });
    expect(plan([account("gpt2")], { now: at(20, 15) })[0]).toMatchObject({
      kind: "say-hi-now", pingAt: at(20, 15), resetAt: at(23, 15), adjustment: "timing",
    });
  });

  it.each([["floor-hour", at(18)], ["ceil-hour", at(17, 30)]] as const)("uses an achievable reset for %s rounding", (rounding, pingAt) => {
    const entry: AccountConfig = account("rounded", "chatgpt", 300);
    entry.shortRule.rounding = rounding;
    expect(plan([entry], { timeLeftMinutes: 30 })[0]).toMatchObject({
      pingAt, resetAt: at(23), targetResetAt: at(22, 30), adjustment: "rounding",
    });
  });

  it("keeps two rounded Claude resets apart when the intended half-hour reset is unavailable", () => {
    const claude = (id: string) => createAccountFromPreset("claude", { id, now: at(6) });
    const rows = plan([claude("main"), claude("second")], { now: at(6), workAt: at(12) });
    expect(rows[0]).toMatchObject({
      account: { id: "second" }, targetResetAt: at(12, 30), pingAt: at(7, 30), resetAt: at(12), adjustment: "rounding",
    });
    expect(rows[0].staggerMissed).toBeUndefined();
    expect(rows[1]).toMatchObject({ account: { id: "main" }, pingAt: at(8), resetAt: at(13) });
  });

  it("flags a missed stagger if the earlier rounded window can no longer be started", () => {
    const claude = (id: string) => createAccountFromPreset("claude", { id, now: at(8) });
    const rows = plan([claude("main"), claude("second")], { now: at(8), workAt: at(12) });
    expect(rows[1]).toMatchObject({
      account: { id: "second" }, targetResetAt: at(12, 30), resetAt: at(13), staggerMissed: true,
    });
  });

  it("honors a recorded weekly block and projects fixed resets without recommending Say Hi", () => {
    const blocked = account("blocked");
    blocked.weeklyRule.enabled = true;
    blocked.state.weekly.resetsAt = at(2, 0, 26).toISOString();
    blocked.state.weekly.hitLimitAt = at(12).toISOString();
    const fixed: AccountConfig = account("fixed", "antigravity", 300);
    fixed.shortRule.triggerMode = "fixed";
    start(fixed, at(16), at(11));
    const rows = plan([blocked, fixed]);
    expect(rows[0]).toMatchObject({ kind: "blocked", block: "weekly", unlockAt: at(2, 0, 26), pingAt: null });
    expect(rows[1]).toMatchObject({ kind: "fixed", resetAt: at(2, 0, 26), pingAt: null });
  });

  it("uses a scheduled weekly reset but never treats voucher expiration as an unlock", () => {
    const blocked = account("blocked");
    blocked.weeklyRule.enabled = true;
    blocked.state.weekly.resetsAt = at(2, 0, 26).toISOString();
    blocked.state.weekly.hitLimitAt = at(12).toISOString();
    blocked.bonusResets = [{
      id: "voucher", kind: "voucher", mode: "on-demand", scope: "weekly", scheduledAt: null,
      expiresAt: at(16).toISOString(), label: null, usedAt: null, createdAt: at(12).toISOString(),
    }];
    const weeklyReset: GlobalResetEvent = {
      id: "scheduled", target: "chatgpt", scope: "weekly", label: null,
      resetsAt: at(20, 15).toISOString(), createdAt: at(12).toISOString(),
    };
    expect(plan([blocked])[0].kind).toBe("blocked");
    expect(plan([blocked], { globalResets: [weeklyReset] })[0]).toMatchObject({
      kind: "say-hi", pingAt: at(20, 15), resetAt: at(23, 15),
    });
  });

  it("supports a planned session crossing midnight and ignores a past work start", () => {
    expect(plan([account("gpt")], { workAt: at(23, 30) })[0]).toMatchObject({
      pingAt: at(21, 30), resetAt: at(0, 30, 26),
    });
    expect(plan([account("gpt")], { now: at(23) })).toEqual([]);
  });
});
