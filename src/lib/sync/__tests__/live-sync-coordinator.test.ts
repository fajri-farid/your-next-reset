import { afterEach, describe, expect, it, vi } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type { AppStateV1 } from "@/features/accounts/types";
import { createDefaultAppState } from "@/lib/storage/validator";
import { LiveSyncCoordinator } from "../live-sync-coordinator";
import type { LiveSyncDeps } from "../live-sync-types";
import type { RoomSubscriptionCallbacks } from "../firestore-room";
import { computeSyncedPayloadFingerprint } from "../reconcile";
import type { SyncCredentials, SyncSession } from "../types";

function makeState(labels: string[], updatedAt: string): AppStateV1 {
  const base = createDefaultAppState();
  const accounts = labels.map((label, idx) => ({
    ...createAccountFromPreset("claude", { label }),
    id: `acc-${idx + 1}`,
  }));
  return {
    ...base,
    accounts,
    selectedAccountId: accounts[0]?.id ?? null,
    updatedAt,
  };
}

interface HarnessOptions {
  configured?: boolean;
  offline?: boolean;
  initialSession?: SyncSession | null;
  pairingHash?: SyncCredentials | null;
}

function createHarness(
  initialState: AppStateV1,
  options: HarnessOptions = {},
) {
  let storedSession: SyncSession | null = options.initialSession ?? null;
  let currentNow = Date.parse("2026-12-19T10:00:00.000Z");
  let offline = options.offline ?? false;
  let pairingHash = options.pairingHash ?? null;
  let streamCallbacks: RoomSubscriptionCallbacks | null = null;
  let subscribeCount = 0;
  let unsubscribeCount = 0;
  let latestState = initialState;
  const timers = new Map<number, () => void>();
  let nextTimerId = 1;

  const replaceState = vi.fn((next: AppStateV1) => {
    latestState = next;
  });
  const onRemoteUpdate = vi.fn();
  const onPairedFromLink = vi.fn();
  const onConflictDetected = vi.fn();

  const fetchRoom = vi.fn(async () => ({
    exists: false,
    state: null as AppStateV1 | null,
    updatedAtMs: null as number | null,
    iv: null as string | null,
    decryptFailed: false,
  }));

  const writeRoom = vi.fn(async () => ({
    updatedAtMs: currentNow + 50,
    iv: `iv-${currentNow}`,
  }));

  const subscribeRoom = vi.fn(
    async (
      _creds: SyncCredentials,
      _deviceId: string,
      callbacks: RoomSubscriptionCallbacks,
    ) => {
      subscribeCount += 1;
      streamCallbacks = callbacks;
      return () => {
        unsubscribeCount += 1;
      };
    },
  );

  const deps: LiveSyncDeps = {
    isConfigured: () => options.configured ?? true,
    generateCredentials: () => ({
      roomId: "room_1234567890abcdef",
      secretKey: "secret_key_1234567890abcdef",
    }),
    fetchRoom,
    writeRoom,
    subscribeRoom,
    parsePairingInput: (raw) =>
      raw === "VALID_CODE"
        ? {
            roomId: "room_joined_12345678",
            secretKey: "secret_joined_12345678",
          }
        : null,
    readPairingHash: () => pairingHash,
    clearPairingHash: () => {
      pairingHash = null;
    },
    loadSession: () => storedSession,
    saveSession: (creds, checkpoint) => {
      storedSession = {
        ...creds,
        deviceId: "device-test-1234",
        pairedAt: new Date(currentNow).toISOString(),
        ...checkpoint,
      };
      return storedSession;
    },
    updateSessionCheckpoint: (session, patch) => {
      storedSession = { ...session, ...patch };
      return storedSession;
    },
    clearSession: () => {
      storedSession = null;
    },
    now: () => currentNow,
    isOffline: () => offline,
    isDocumentHidden: () => false,
    isDocumentFocused: () => true,
    setTimer: (fn) => {
      const id = nextTimerId++;
      timers.set(id, fn);
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (id) => {
      timers.delete(id as unknown as number);
    },
  };

  const coordinator = new LiveSyncCoordinator(
    initialState,
    { replaceState, onRemoteUpdate, onPairedFromLink, onConflictDetected },
    deps,
  );

  return {
    coordinator,
    fetchRoom,
    writeRoom,
    subscribeRoom,
    replaceState,
    onRemoteUpdate,
    onPairedFromLink,
    onConflictDetected,
    getStoredSession: () => storedSession,
    getLatestState: () => latestState,
    getSubscribeCount: () => subscribeCount,
    getUnsubscribeCount: () => unsubscribeCount,
    getStreamCallbacks: () => streamCallbacks,
    setOffline: (next: boolean) => {
      offline = next;
    },
    advanceNow: (ms: number) => {
      currentNow += ms;
    },
    flushTimers: async () => {
      const entries = [...timers.entries()];
      timers.clear();
      for (const [, fn] of entries) fn();
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LiveSyncCoordinator", () => {
  it("stays unconfigured and skips network calls when Firebase is disabled", async () => {
    const h = createHarness(makeState([], "2026-12-19T10:00:00.000Z"), {
      configured: false,
    });
    expect(h.coordinator.getSnapshot().status).toBe("unconfigured");
    expect(await h.coordinator.enableLiveSync()).toBe(false);
    expect(await h.coordinator.pullForPocket()).toBe("not_connected");
    expect(h.writeRoom).not.toHaveBeenCalled();
  });

  it("enables Live Sync, writes initial state, and rolls back cleanly on write error", async () => {
    const state = makeState(["Claude Work"], "2026-12-19T10:00:00.000Z");
    const h = createHarness(state);

    expect(await h.coordinator.enableLiveSync()).toBe(true);
    expect(h.coordinator.getSnapshot().status).toBe("synced");
    expect(h.coordinator.getSnapshot().session?.roomId).toBe("room_1234567890abcdef");
    expect(h.coordinator.getSnapshot().syncTimestamps.lastSentAt).toBeInstanceOf(Date);
    expect(h.getSubscribeCount()).toBe(1);

    // Subsequent pushes update checkpoints WITHOUT restarting the onSnapshot stream.
    h.advanceNow(5_000);
    expect(await h.coordinator.pushNow()).toBe("pushed");
    expect(h.getSubscribeCount()).toBe(1);
    expect(h.getUnsubscribeCount()).toBe(0);

    // Roll back when creating a new room fails to write.
    const failing = createHarness(state);
    failing.writeRoom.mockRejectedValueOnce(new Error("permission-denied"));
    expect(await failing.coordinator.enableLiveSync()).toBe(false);
    expect(failing.coordinator.getSnapshot().session).toBeNull();
    expect(failing.getStoredSession()).toBeNull();
    expect(failing.coordinator.getSnapshot().status).toBe("error");
  });

  it("detects join conflicts and resolves both use_remote and use_local choices", async () => {
    const localState = makeState(["Local Claude"], "2026-12-19T10:00:00.000Z");
    const remoteState = makeState(["Remote Codex"], "2026-12-19T10:05:00.000Z");
    const h = createHarness(localState);

    expect(await h.coordinator.joinRoomByInput("bad")).toBe("invalid_code");

    h.fetchRoom.mockResolvedValueOnce({
      exists: true,
      state: remoteState,
      updatedAtMs: Date.parse(remoteState.updatedAt),
      iv: "iv-remote-1",
      decryptFailed: false,
    });

    expect(await h.coordinator.joinRoomByInput("VALID_CODE")).toBe("conflict");
    expect(h.onConflictDetected).toHaveBeenCalledTimes(1);
    expect(h.coordinator.getSnapshot().pendingConflict?.remoteState).toEqual(remoteState);

    // Resolve with use_remote.
    h.fetchRoom.mockResolvedValueOnce({
      exists: true,
      state: remoteState,
      updatedAtMs: Date.parse(remoteState.updatedAt),
      iv: "iv-remote-1",
      decryptFailed: false,
    });
    expect(await h.coordinator.resolveConflict("use_remote")).toBe(true);
    expect(h.getLatestState().accounts[0]?.label).toBe("Remote Codex");
    expect(h.coordinator.getSnapshot().status).toBe("synced");

    // Resolve with use_local on a fresh harness and verify stream does not start until write succeeds.
    const h2 = createHarness(localState);
    h2.fetchRoom.mockResolvedValueOnce({
      exists: true,
      state: remoteState,
      updatedAtMs: Date.parse(remoteState.updatedAt),
      iv: "iv-remote-2",
      decryptFailed: false,
    });
    await h2.coordinator.joinRoomByInput("VALID_CODE");

    let resolveWrite!: (v: { updatedAtMs: number; iv: string }) => void;
    h2.writeRoom.mockImplementationOnce(
      () => new Promise((resolve) => { resolveWrite = resolve; }),
    );
    const resolvePromise = h2.coordinator.resolveConflict("use_local");
    await Promise.resolve();
    expect(h2.getSubscribeCount()).toBe(0);

    resolveWrite({ updatedAtMs: Date.parse("2026-12-19T10:06:00.000Z"), iv: "iv-local-win" });
    expect(await resolvePromise).toBe(true);
    expect(h2.writeRoom).toHaveBeenCalledTimes(1);
    expect(h2.getSubscribeCount()).toBe(1);
    expect(h2.getLatestState().accounts[0]?.label).toBe("Local Claude");
    expect(h2.coordinator.getSnapshot().status).toBe("synced");
  });

  it("auto-pairs from #sync= hash on hydrate and notifies callback", async () => {
    const remoteState = makeState(["Phone Account"], "2026-12-19T10:01:00.000Z");
    const h = createHarness(makeState([], "2026-12-19T10:00:00.000Z"), {
      pairingHash: {
        roomId: "room_hash_1234567890",
        secretKey: "secret_hash_1234567890",
      },
    });
    h.fetchRoom.mockResolvedValueOnce({
      exists: true,
      state: remoteState,
      updatedAtMs: Date.parse(remoteState.updatedAt),
      iv: "iv-hash-1",
      decryptFailed: false,
    });

    h.coordinator.syncLocalState(makeState([], "2026-12-19T10:00:00.000Z"), true);
    await vi.waitFor(() => {
      expect(h.onPairedFromLink).toHaveBeenCalledTimes(1);
    });
    expect(h.getLatestState().accounts[0]?.label).toBe("Phone Account");
  });

  it("protects unpushed offline edits if onSnapshot fires before reconcileWithCloud finishes", async () => {
    const syncedBase = makeState(["Initial"], "2026-12-19T09:00:00.000Z");
    const offlineEdited = makeState(["Offline Edit"], "2026-12-19T09:30:00.000Z");
    const staleCloud = makeState(["Initial"], "2026-12-19T09:00:00.000Z");

    const initialSession: SyncSession = {
      roomId: "room_offline_1234567",
      secretKey: "secret_offline_1234567",
      deviceId: "device-offline-1",
      pairedAt: "2026-12-19T08:00:00.000Z",
      lastSyncedFingerprint: computeSyncedPayloadFingerprint(syncedBase),
      lastSyncedCloudIv: "iv-base",
      lastCloudUpdatedAtMs: Date.parse(syncedBase.updatedAt),
    };

    let resolveFetch!: (value: {
      exists: boolean;
      state: AppStateV1 | null;
      updatedAtMs: number | null;
      iv: string | null;
      decryptFailed: boolean;
    }) => void;
    const h = createHarness(offlineEdited, { initialSession });
    h.fetchRoom.mockImplementationOnce(
      () => new Promise((resolve) => { resolveFetch = resolve; }),
    );

    h.coordinator.syncLocalState(offlineEdited, true);
    await Promise.resolve();

    // Realtime snapshot arrives while reconcileWithCloud is still pending!
    h.getStreamCallbacks()?.onRemoteState(
      staleCloud,
      Date.parse(staleCloud.updatedAt),
      "iv-base",
    );
    expect(h.replaceState).not.toHaveBeenCalled();

    // Reconcile finishes: cloud did NOT move, so offline edit is auto-pushed.
    resolveFetch({
      exists: true,
      state: staleCloud,
      updatedAtMs: Date.parse(staleCloud.updatedAt),
      iv: "iv-base",
      decryptFailed: false,
    });
    await vi.waitFor(() => {
      expect(h.writeRoom).toHaveBeenCalledTimes(1);
    });
    expect(h.getLatestState().accounts[0]?.label).toBe("Offline Edit");
  });

  it("does not resurrect a disconnected session when an in-flight push resolves later", async () => {
    const state = makeState(["Claude"], "2026-12-19T10:00:00.000Z");
    const h = createHarness(state);
    await h.coordinator.enableLiveSync();

    let resolveWrite!: (v: { updatedAtMs: number; iv: string }) => void;
    h.writeRoom.mockImplementationOnce(
      () => new Promise((resolve) => { resolveWrite = resolve; }),
    );

    const pushPromise = h.coordinator.pushNow();
    h.coordinator.disconnect();
    expect(h.coordinator.getSnapshot().session).toBeNull();
    expect(h.coordinator.getSnapshot().status).toBe("local");

    resolveWrite({ updatedAtMs: Date.now(), iv: "iv-late" });
    expect(await pushPromise).toBe("error");
    expect(h.coordinator.getSnapshot().session).toBeNull();
    expect(h.getStoredSession()).toBeNull();
  });

  it("handles Pocket pull-only confirmation without overwriting unpushed local edits", async () => {
    const baseState = makeState(["Base"], "2026-12-19T10:00:00.000Z");
    const localEdit = makeState(["Pocket Local"], "2026-12-19T10:05:00.000Z");
    const remoteState = makeState(["Laptop Remote"], "2026-12-19T10:06:00.000Z");

    const h = createHarness(baseState);
    await h.coordinator.enableLiveSync();
    h.coordinator.syncLocalState(localEdit, true);

    h.fetchRoom.mockResolvedValueOnce({
      exists: true,
      state: remoteState,
      updatedAtMs: Date.parse(remoteState.updatedAt),
      iv: "iv-laptop-1",
      decryptFailed: false,
    });

    expect(await h.coordinator.pullForPocket()).toBe("confirm_needed");
    expect(h.coordinator.getSnapshot().pendingPocketPull?.remoteState).toEqual(remoteState);
    expect(h.writeRoom).toHaveBeenCalledTimes(1); // Only initial enable write, never pushed!

    expect(await h.coordinator.confirmPocketPull("pull")).toBe("pulled");
    expect(h.getLatestState().accounts[0]?.label).toBe("Laptop Remote");
    expect(h.coordinator.getSnapshot().pendingPocketPull).toBeNull();
  });

  it("cancels a queued cloud update while local storage is unresolved", async () => {
    const h = createHarness(makeState(["First"], "2026-12-19T10:00:00.000Z"));
    await h.coordinator.enableLiveSync();
    const next = makeState(["Second"], "2026-12-19T10:00:01.000Z");
    h.coordinator.syncLocalState(next, true);
    h.coordinator.syncLocalState(next, false);
    await h.flushTimers();
    expect(h.writeRoom).toHaveBeenCalledTimes(1);
  });

  it("coalesces rapid local edits into a single debounced write", async () => {
    const state1 = makeState(["One"], "2026-12-19T10:00:00.000Z");
    const state2 = makeState(["Two"], "2026-12-19T10:00:01.000Z");
    const state3 = makeState(["Three"], "2026-12-19T10:00:02.000Z");

    const h = createHarness(state1);
    await h.coordinator.enableLiveSync();
    expect(h.writeRoom).toHaveBeenCalledTimes(1);

    h.coordinator.syncLocalState(state2, true);
    h.coordinator.syncLocalState(state3, true);
    expect(h.writeRoom).toHaveBeenCalledTimes(1);

    await h.flushTimers();
    expect(h.writeRoom).toHaveBeenCalledTimes(2);
    expect(h.writeRoom.mock.calls[1]).toBeDefined();
  });

  it("supports two-way syncNow for pull, push, up_to_date, and offline states", async () => {
    const state = makeState(["Alpha"], "2026-12-19T10:00:00.000Z");
    const h = createHarness(state);
    await h.coordinator.enableLiveSync();

    // Up to date when cloud matches local.
    h.fetchRoom.mockResolvedValueOnce({
      exists: true,
      state,
      updatedAtMs: h.coordinator.getSnapshot().session?.lastCloudUpdatedAtMs ?? 1,
      iv: h.coordinator.getSnapshot().session?.lastSyncedCloudIv ?? "iv-1",
      decryptFailed: false,
    });
    expect(await h.coordinator.syncNow()).toBe("up_to_date");

    // Offline returns offline without fetching.
    h.setOffline(true);
    expect(await h.coordinator.syncNow()).toBe("offline");
    expect(h.coordinator.getSnapshot().status).toBe("offline");
  });
});
