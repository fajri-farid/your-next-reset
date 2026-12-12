import { describe, expect, it } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import { InMemoryStorageAdapter } from "../local-storage-adapter";
import { createDefaultAppState, validateAndNormalizeState } from "../validator";

describe("StorageAdapter & validator", () => {
  it("saves and reloads valid AppStateV1 cleanly", () => {
    const adapter = new InMemoryStorageAdapter();
    const now = new Date(2026, 11, 5, 8, 0, 0);
    const acc = createAccountFromPreset("claude", {
      id: "claude-1",
      label: "Claude Work",
      now,
    });

    const state = createDefaultAppState(now);
    state.accounts = [acc];
    state.selectedAccountId = acc.id;
    state.preferences.locale = "id";
    state.preferences.sessionBufferMinutes = 15;

    adapter.save(state);
    const loaded = adapter.load();

    expect(loaded.recoveredFromCorruption).toBe(false);
    expect(loaded.state.accounts).toHaveLength(1);
    expect(loaded.state.accounts[0].label).toBe("Claude Work");
    expect(loaded.state.preferences.locale).toBe("id");
    expect(loaded.state.preferences.sessionBufferMinutes).toBe(15);
  });

  it("recovers safely from corrupted JSON without crashing", () => {
    const adapter = new InMemoryStorageAdapter("{broken json");
    const loaded = adapter.load();

    expect(loaded.recoveredFromCorruption).toBe(true);
    expect(loaded.state.accounts).toEqual([]);
    expect(loaded.state.schemaVersion).toBe(1);
  });

  it("sanitizes unsafe URLs and clamps invalid rule numbers on load", () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      selectedAccountId: "a1",
      preferences: {
        locale: "en",
        sleepTime: "99:99",
        wakeTime: "06:00",
        sessionBufferMinutes: 99,
        autoSyncWeeklyOnShortStart: true,
      },
      accounts: [
        {
          id: "a1",
          provider: "claude",
          label: "Claude Work",
          launcherUrl: "javascript:alert(1)",
          shortRule: {
            durationMinutes: 5,
            triggerMode: "triggered",
            rounding: "floor-hour",
          },
          weeklyRule: {
            enabled: true,
            durationDays: 999,
            triggerMode: "triggered",
          },
          state: { short: {}, weekly: {} },
          createdAt: "2026-12-05T00:00:00.000Z",
        },
      ],
    });

    const result = validateAndNormalizeState(raw);
    expect(result.recoveredFromCorruption).toBe(false);
    expect(result.state.accounts[0].launcherUrl).toBeNull();
    expect(result.state.accounts[0].shortRule.durationMinutes).toBe(30);
    expect(result.state.accounts[0].weeklyRule.durationDays).toBe(30);
    expect(result.state.accounts[0].workMode).toBe("relay");
    expect(result.state.accounts[0].poolName).toBeNull();
    expect(result.state.preferences.sleepTime).toBe("23:00");
    expect(result.state.preferences.sessionBufferMinutes).toBe(0);
  });

  it("validates workMode and sanitizes poolName with length and control-char bounds", () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      selectedAccountId: "a1",
      preferences: { locale: "en", sleepTime: "23:00", wakeTime: "06:00", sessionBufferMinutes: 0, autoSyncWeeklyOnShortStart: true },
      accounts: [
        {
          id: "a1",
          provider: "claude",
          label: "Claude A",
          workMode: "backup",
          poolName: "  Coding\u0007 Pool Super Long Name Exceeding Limit  ",
          shortRule: { durationMinutes: 300, triggerMode: "triggered", rounding: "floor-hour" },
          weeklyRule: { enabled: true, durationDays: 7, triggerMode: "triggered" },
          state: { short: {}, weekly: {} },
          createdAt: "2026-12-06T00:00:00.000Z",
        },
        {
          id: "a2",
          provider: "chatgpt",
          label: "ChatGPT",
          workMode: "invalid-mode",
          poolName: "   ",
          shortRule: { durationMinutes: 300, triggerMode: "triggered", rounding: "exact" },
          weeklyRule: { enabled: true, durationDays: 7, triggerMode: "triggered" },
          state: { short: {}, weekly: {} },
          createdAt: "2026-12-06T00:00:00.000Z",
        },
      ],
    });

    const result = validateAndNormalizeState(raw);
    expect(result.state.accounts[0].workMode).toBe("backup");
    expect(result.state.accounts[0].poolName).toBe("Coding Pool Super Long N");
    expect(result.state.accounts[1].workMode).toBe("relay");
    expect(result.state.accounts[1].poolName).toBeNull();
  });

  it("sanitizes and clamps optional short and weekly remaining quota snapshots", () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      selectedAccountId: "a1",
      preferences: {
        locale: "en",
        sleepTime: "23:00",
        wakeTime: "06:00",
        sessionBufferMinutes: 0,
        autoSyncWeeklyOnShortStart: true,
      },
      accounts: [
        {
          id: "a1",
          provider: "claude",
          label: "Claude A",
          shortRule: { durationMinutes: 300, triggerMode: "triggered", rounding: "floor-hour" },
          weeklyRule: { enabled: true, durationDays: 7, triggerMode: "triggered" },
          state: {
            short: {
              quota: { remainingPct: 140, updatedAt: "2026-12-12T08:00:00.000Z" },
            },
            weekly: {
              quota: { remainingPct: 24.6, updatedAt: "2026-12-12T08:00:00.000Z" },
            },
          },
          createdAt: "2026-12-12T00:00:00.000Z",
        },
        {
          id: "a2",
          provider: "chatgpt",
          label: "ChatGPT B",
          shortRule: { durationMinutes: 300, triggerMode: "triggered", rounding: "exact" },
          weeklyRule: { enabled: true, durationDays: 7, triggerMode: "triggered" },
          state: {
            short: {
              quota: { remainingPct: "bad", updatedAt: "not-a-date" },
            },
            weekly: {},
          },
          createdAt: "2026-12-12T00:00:00.000Z",
        },
      ],
    });

    const result = validateAndNormalizeState(raw);
    expect(result.recoveredFromCorruption).toBe(false);
    expect(result.state.accounts[0].state.short.quota).toEqual({
      remainingPct: 100,
      updatedAt: "2026-12-12T08:00:00.000Z",
    });
    expect(result.state.accounts[0].state.weekly.quota).toEqual({
      remainingPct: 25,
      updatedAt: "2026-12-12T08:00:00.000Z",
    });
    expect(result.state.accounts[1].state.short.quota).toBeUndefined();
    expect(result.state.accounts[1].state.weekly.quota).toBeUndefined();
  });
});
