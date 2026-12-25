import { describe, expect, it } from "vitest";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import { projectDayResetChain } from "@/features/tracker/engine/day-projection";
import { parseSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import { evaluateRelaySignal } from "@/features/tracker/engine/relay-signal";
import { createDefaultAppState } from "@/lib/storage/validator";
import {
  applyPlatformResetState,
  applySmartQuotaBundleState,
  quickAddPresetState,
  updateWindowQuotaState,
} from "../state-transitions";

const now = new Date("2026-12-13T08:00:00Z");
const hours = (n: number) => new Date(+now + n * 3_600_000);
const first = quickAddPresetState(createDefaultAppState(now), "claude", now);
const second = quickAddPresetState(first.next, "claude", now);
const base = second.next;
const a = first.account.id;
const b = second.account.id;

describe("account availability across independent windows", () => {
  it.each(["short", "weekly"] as const)("retains fresh % after %s expires", (scope) => {
    const old = applyPlatformResetState(base, a, hours(-1), { scope, now, syncWeekly: false });
    const fresh = updateWindowQuotaState(old, a, scope, 25, { now });
    const view = deriveAccountAvailability(fresh.accounts[0], [], now);
    expect(view[scope === "short" ? "shortQuota" : "weeklyQuota"]?.remainingPct).toBe(25);
    expect(view.status).toBe("READY");
    const zero = updateWindowQuotaState(fresh, a, scope, 0, { now });
    const locked = deriveAccountAvailability(zero.accounts[0], [], now);
    expect(locked.status).toBe("HIT_LIMIT");
    expect(locked.effectiveUnlockAt).toEqual(scope === "weekly" ? null : hours(5));
    expect(zero.accounts[1]).toBe(second.account);
    expect(evaluateRelaySignal(zero.accounts, [], now, a)?.recommended.account.id).toBe(b);
  });

  it.each(["short", "weekly"] as const)("keeps current fixed %s limit for one cycle", (scope) => {
    const old = applyPlatformResetState(base, a, hours(-1), { scope, now, syncWeekly: false });
    const state = structuredClone(old);
    state.accounts[0][scope === "short" ? "shortRule" : "weeklyRule"].triggerMode = "fixed";
    const zero = updateWindowQuotaState(state, a, scope, 0, { now });
    const unlock = hours(scope === "short" ? 4 : 167);
    expect(deriveAccountAvailability(zero.accounts[0], [], now).effectiveUnlockAt).toEqual(unlock);
    expect(deriveAccountAvailability(zero.accounts[0], [], unlock).status).toBe(scope === "short" ? "ACTIVE" : "READY");
    const both = updateWindowQuotaState(zero, b, "short", 0, { now });
    expect(evaluateRelaySignal(both.accounts, [], now)?.kind).toBe("all-cooldown");
  });

  it("compares the last blocking reset per account, then picks the first unlock", () => {
    const locked = { now, markHitLimit: true };
    const one = applyPlatformResetState(base, a, hours(1), locked);
    const two = applyPlatformResetState(one, a, hours(72), { ...locked, scope: "weekly" });
    const both = applyPlatformResetState(two, b, hours(2), locked);
    expect(deriveAccountAvailability(both.accounts[0], [], now).effectiveUnlockAt).toEqual(hours(72));
    expect(evaluateRelaySignal(both.accounts, [], now)?.recommended.account.id).toBe(b);
    expect(deriveAccountAvailability(both.accounts[0], [], hours(1)).status).toBe("HIT_LIMIT");
    expect(deriveAccountAvailability(both.accounts[0], [], hours(72)).status).toBe("READY");
  });

  it("does not project sessions before a weekly unlock", () => {
    const start = new Date(2026, 11, 13, 8);
    const locked = updateWindowQuotaState(base, a, "weekly", 0, { now: start });
    expect(projectDayResetChain(locked.accounts[0], base.preferences, start).slots).toEqual([]);
    const end = new Date(2026, 11, 13, 11);
    const known = applyPlatformResetState(base, a, end, { now: start, scope: "weekly", markHitLimit: true });
    expect(projectDayResetChain(known.accounts[0], base.preferences, start).slots[0].startedAt).toEqual(end);
  });

  it("ignores disabled weekly limits", () => {
    const state = structuredClone(updateWindowQuotaState(base, a, "weekly", 0, { now }));
    state.accounts[0].weeklyRule.enabled = false;
    expect(deriveAccountAvailability(state.accounts[0], [], now).status).toBe("READY");
  });

  it("spreads weekly quota over fractional days and shows the age of stale check-ins", () => {
    const tracked = applyPlatformResetState(base, a, hours(60), { now, scope: "weekly" });
    const checked = updateWindowQuotaState(tracked, a, "weekly", 30, { now });
    const account = checked.accounts[0];

    expect(deriveAccountAvailability(account, [], now).weeklyQuotaPace).toEqual({
      kind: "daily", percent: 12, staleAgeMinutes: null,
    });
    expect(deriveAccountAvailability(account, [], hours(12)).weeklyQuotaPace).toEqual({
      kind: "daily", percent: 15, staleAgeMinutes: 720,
    });
    expect(deriveAccountAvailability(account, [], hours(36)).weeklyQuotaPace).toMatchObject({
      kind: "daily", percent: 30,
    });
    expect(deriveAccountAvailability(account, [], hours(37)).weeklyQuotaPace).toMatchObject({
      kind: "until-reset", percent: 30,
    });
    expect(deriveAccountAvailability(account, [], hours(60)).weeklyQuotaPace).toBeNull();
  });

  it("requires a known weekly reset and a positive quota check-in", () => {
    const tracked = applyPlatformResetState(base, a, hours(60), { now, scope: "weekly" });
    const balanceOnly = updateWindowQuotaState(base, a, "weekly", 30, { now });
    const empty = updateWindowQuotaState(tracked, a, "weekly", 0, { now });
    const disabled = updateWindowQuotaState(tracked, a, "weekly", 30, { now }).accounts[0];
    const disabledAccount = { ...disabled, weeklyRule: { ...disabled.weeklyRule, enabled: false } };

    for (const account of [tracked.accounts[0], balanceOnly.accounts[0], empty.accounts[0], disabledAccount]) {
      expect(deriveAccountAvailability(account, [], now).weeklyQuotaPace).toBeNull();
    }
  });

  it("uses an earlier scheduled weekly reset even if a voucher expires first", () => {
    const tracked = applyPlatformResetState(base, a, hours(72), { now, scope: "weekly" });
    const checked = updateWindowQuotaState(tracked, a, "weekly", 30, { now }).accounts[0];
    const view = deriveAccountAvailability({
      ...checked,
      bonusResets: [{
        id: "voucher", kind: "voucher", mode: "on-demand", scope: "weekly",
        scheduledAt: null, expiresAt: hours(6).toISOString(), label: null,
        usedAt: null, createdAt: now.toISOString(),
      }],
    }, [{
      id: "global", target: "all", scope: "weekly", resetsAt: hours(48).toISOString(),
      label: null, createdAt: now.toISOString(),
    }], now);

    expect(view.effectiveWeekly.isExpiryDeadline).toBe(true);
    expect(view.weeklyQuotaPace).toMatchObject({ kind: "daily", percent: 15 });

    const lockedView = deriveAccountAvailability({
      ...checked,
      state: {
        ...checked.state,
        weekly: { ...checked.state.weekly, hitLimitAt: now.toISOString() },
      },
      bonusResets: [{
        id: "voucher", kind: "voucher", mode: "on-demand", scope: "weekly",
        scheduledAt: null, expiresAt: hours(6).toISOString(), label: null,
        usedAt: null, createdAt: now.toISOString(),
      }],
    }, [{
      id: "global", target: "all", scope: "weekly", resetsAt: hours(48).toISOString(),
      label: null, createdAt: now.toISOString(),
    }], now);

    expect(lockedView.effectiveUnlockAt).toEqual(hours(48));
  });

  it("honors explicit short lock over pasted capacity", () => {
    const bundle = parseSmartQuotaPaste("20% left Resets in 2h", now)!;
    const state = applySmartQuotaBundleState(base, a, bundle, { now, forceHitLimit: true });
    const view = deriveAccountAvailability(state.accounts[0], [], now);
    expect(view.shortQuota?.remainingPct).toBe(0);
    expect(view.effectiveUnlockAt).toEqual(hours(2));
  });

  it("keeps relative durations in the named section", () => {
    const bundle = parseSmartQuotaPaste("Current session\nResets in 7h\n90% used\nWeekly limits\nResets in 2h\n100% used", now);
    expect(bundle?.short).toMatchObject({ resetsAt: hours(7), remainingPct: 10 });
    expect(bundle?.weekly).toMatchObject({ resetsAt: hours(2), remainingPct: 0 });
    expect(parseSmartQuotaPaste("Resets in 2h", now, "weekly")?.short).toBeNull();
  });

  it("releases weekly HIT_LIMIT lock when clearing weekly remaining percentage", () => {
    const locked = updateWindowQuotaState(base, a, "weekly", 0, { now });
    expect(deriveAccountAvailability(locked.accounts[0], [], now).status).toBe("HIT_LIMIT");

    const cleared = updateWindowQuotaState(locked, a, "weekly", null, { now });
    const view = deriveAccountAvailability(cleared.accounts[0], [], now);
    expect(view.weeklyQuota).toBeNull();
    expect(view.weeklyBlocked).toBe(false);
    expect(view.status).toBe("READY");
  });

  it.each(["99.5% used", "99,5% terpakai"])("converts before rounding %s", (text) => {
    expect(parseSmartQuotaPaste(text, now)?.short).toMatchObject({
      remainingPct: 1, convertedFromUsedPct: 99.5,
    });
  });
});
