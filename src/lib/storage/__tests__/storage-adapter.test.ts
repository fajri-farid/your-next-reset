import { afterEach, describe, expect, it, vi } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import { InMemoryStorageAdapter, LocalStorageAdapter, STORAGE_KEY_V1 } from "../local-storage-adapter";
import { createDefaultAppState, validateAndNormalizeState } from "../validator";

describe("browser storage", () => {
  const legacy = "nextreset:state:v1";
  function setup(raw: string) {
    const data = new Map([[legacy, raw], [STORAGE_KEY_V1, raw]]);
    vi.stubGlobal("window", { localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    } });
    return { data, adapter: new LocalStorageAdapter() };
  }

  afterEach(() => { vi.unstubAllGlobals(); });

  it.each(["", "{broken", '{"schemaVersion":2}', '{"schemaVersion":1,"accounts":[null]}'])("preserves unreadable data %s", (raw) => {
    const { adapter, data } = setup(raw);
    adapter.savePreferences({ locale: "id" });
    expect(data.get(STORAGE_KEY_V1)).toBe(raw);
  });

  it("changes language without truncating existing accounts", () => {
    const now = new Date();
    const accounts = Array.from({ length: 21 }, (_, i) =>
      createAccountFromPreset("claude", { id: String(i), now }),
    );
    const { adapter, data } = setup(JSON.stringify({ ...createDefaultAppState(now), accounts }));
    adapter.savePreferences({ locale: "id" });
    expect(adapter.load().state.preferences.locale).toBe("id");
    expect(adapter.load().state.accounts).toHaveLength(21);
    expect(JSON.parse(data.get(STORAGE_KEY_V1)!).accounts).toHaveLength(21);
  });

  it("refuses a stale write after another tab updates storage", () => {
    const { data, adapter } = setup(JSON.stringify(createDefaultAppState()));
    const { state } = adapter.load();
    const other = JSON.stringify({ ...state, updatedAt: "2026-10-02T12:00:00Z" });
    data.set(STORAGE_KEY_V1, other);
    expect(adapter.save(state)).toBe("conflict");
    expect(data.get(STORAGE_KEY_V1)).toBe(other);
  });

  it("allows a retry after a failed write without advancing the snapshot", () => {
    const { adapter } = setup(JSON.stringify(createDefaultAppState()));
    const { state } = adapter.load();
    const write = vi.spyOn(window.localStorage, "setItem").mockImplementationOnce(() => {
      throw new Error("quota");
    });
    expect(adapter.save(state)).toBe("unavailable");
    write.mockRestore();
    expect(adapter.save(state)).toBeNull();
  });

  it("requires explicit replacement of unreadable data", () => {
    const { data, adapter } = setup("{broken");
    const { state } = adapter.load();
    expect(adapter.save(state)).toBe("corrupt");
    expect(data.get(STORAGE_KEY_V1)).toBe("{broken");
    expect(adapter.save(state, true)).toBeNull();
  });

  it("rejects oversized backups without importing a partial list", () => {
    const raw = JSON.stringify({ schemaVersion: 1, accounts: Array(101).fill({}) });
    expect(validateAndNormalizeState(raw).recoveredFromCorruption).toBe(true);
  });

  it("clears the fallback only for the default namespace", () => {
    const { adapter, data } = setup(JSON.stringify(createDefaultAppState()));
    new LocalStorageAdapter("other").clear();
    expect(data.size).toBe(2);
    adapter.clear();
    expect(data.size).toBe(0);
  });
});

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

  it("sanitizes synced sayHiPlans and prunes expired or malformed entries", () => {
    const now = new Date("2026-12-25T10:00:00.000Z");
    const raw = JSON.stringify({
      schemaVersion: 1,
      selectedAccountId: null,
      preferences: {
        locale: "en",
        sleepTime: "23:00",
        wakeTime: "06:00",
        sessionBufferMinutes: 0,
        autoSyncWeeklyOnShortStart: true,
      },
      accounts: [],
      sayHiPlans: [
        {
          id: "plan-valid-1",
          workAt: "2026-12-25T18:00:00.000Z",
          savedAt: "2026-12-25T09:30:00.000Z",
          rows: [
            {
              account: { id: "a1", label: "  Claude\u0007 Work  ", provider: "claude" },
              kind: "say-hi",
              pingAt: "2026-12-25T14:00:00.000Z",
              resetAt: "2026-12-25T19:00:00.000Z",
              unlockAt: null,
              targetResetAt: "2026-12-25T19:00:00.000Z",
            },
          ],
        },
        {
          id: "plan-expired",
          workAt: "2026-12-25T09:00:00.000Z",
          savedAt: "2026-12-25T08:00:00.000Z",
          rows: [
            {
              account: { id: "a1", label: "Claude", provider: "claude" },
              kind: "say-hi",
              pingAt: "2026-12-25T05:00:00.000Z",
              resetAt: "2026-12-25T10:00:00.000Z",
              unlockAt: null,
              targetResetAt: "2026-12-25T10:00:00.000Z",
            },
          ],
        },
        {
          id: "bad id!",
          workAt: "2026-12-25T18:00:00.000Z",
          savedAt: "2026-12-25T09:30:00.000Z",
          rows: [],
        },
      ],
    });

    const result = validateAndNormalizeState(raw, now);
    expect(result.recoveredFromCorruption).toBe(false);
    expect(result.state.sayHiPlans).toHaveLength(1);
    expect(result.state.sayHiPlans?.[0].id).toBe("plan-valid-1");
    expect(result.state.sayHiPlans?.[0].rows[0].account.label).toBe("Claude Work");
  });
});
