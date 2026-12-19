import { afterEach, describe, expect, it, vi } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type { AppStateV1 } from "@/features/accounts/types";
import { createDefaultAppState } from "@/lib/storage/validator";
import { encryptStatePayload, generateSyncCredentials } from "../crypto";

const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn();
const mockBatchSet = vi.fn();
const mockBatchCommit = vi.fn();
const mockWriteBatch = vi.fn(() => ({
  set: mockBatchSet,
  commit: mockBatchCommit,
}));
const mockOnSnapshot = vi.fn();
const mockDoc = vi.fn((_db: unknown, col: string, id: string) => ({ col, id }));
const mockFromMillis = vi.fn((ms: number) => ({ toMillis: () => ms }));

vi.mock("../firebase-client", () => ({
  getFirebaseServices: vi.fn(async () => ({ db: { kind: "mock-db" } })),
}));

vi.mock("firebase/firestore", () => ({
  doc: (...args: unknown[]) => mockDoc(...(args as [unknown, string, string])),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  writeBatch: () => mockWriteBatch(),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
  Timestamp: { fromMillis: (ms: number) => mockFromMillis(ms) },
}));

import {
  fetchEncryptedRoom,
  subscribeToEncryptedRoom,
  writeEncryptedRoom,
} from "../firestore-room";

function makeState(label: string): AppStateV1 {
  const base = createDefaultAppState();
  const acc = { ...createAccountFromPreset("claude", { label }), id: "acc-1" };
  return { ...base, accounts: [acc], selectedAccountId: acc.id };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("firestore-room", () => {
  it("returns exists: false when room document is absent", async () => {
    const creds = generateSyncCredentials();
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });

    const res = await fetchEncryptedRoom(creds);
    expect(res).toEqual({
      exists: false,
      state: null,
      updatedAtMs: null,
      iv: null,
      decryptFailed: false,
    });
  });

  it("encrypts and writes room + private auth doc atomically with monotonic updatedAtMs and 90-day TTL", async () => {
    const creds = generateSyncCredentials();
    const state = makeState("Claude Pro");
    mockBatchCommit.mockResolvedValueOnce(undefined);

    const start = Date.now();
    const futureMin = start + 3 * 86400000;
    const written = await writeEncryptedRoom(creds, state, "dev-1", futureMin);

    expect(written.updatedAtMs).toBe(Math.trunc(futureMin) + 1);
    expect(written.iv.length).toBeGreaterThan(10);
    expect(mockBatchCommit).toHaveBeenCalledTimes(1);
    expect(mockSetDoc).not.toHaveBeenCalled();

    const [authRef, authPayload] = mockBatchSet.mock.calls[0] as [
      { col: string; id: string },
      Record<string, unknown>,
    ];
    const [roomRef, roomPayload] = mockBatchSet.mock.calls[1] as [
      { col: string; id: string },
      Record<string, unknown>,
    ];

    expect(authRef).toEqual({ col: "syncRoomAuth", id: creds.roomId });
    expect(typeof authPayload.writeHash).toBe("string");
    expect(authPayload.lastIv).toBe(written.iv);
    expect(authPayload.proof).toBe(`${written.iv}:${authPayload.writeHash}`);
    expect(roomPayload).not.toHaveProperty("proof");

    expect(roomRef).toEqual({ col: "syncRooms", id: creds.roomId });
    expect(roomPayload.schemaVersion).toBe(1);
    expect(roomPayload.updatedByDeviceId).toBe("dev-1");
    expect(roomPayload.updatedAtMs).toBe(written.updatedAtMs);
    // `writeHash` must NOT be stored on the readable `syncRooms` document.
    expect("writeHash" in roomPayload).toBe(false);
    const expires = mockFromMillis.mock.calls[0][0];
    expect(expires).toBeGreaterThanOrEqual(start + 90 * 86400000);
    expect(expires).toBeLessThanOrEqual(Date.now() + 90 * 86400000);

    // Verify fetchEncryptedRoom round-trips the exact ciphertext.
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => roomPayload,
    });
    const fetched = await fetchEncryptedRoom(creds);
    expect(fetched.exists).toBe(true);
    expect(fetched.decryptFailed).toBe(false);
    expect(fetched.state?.accounts[0]?.label).toBe("Claude Pro");
    expect(fetched.iv).toBe(written.iv);
  });

  it("falls back to legacy single-doc write only on permission-denied for pre-split rules", async () => {
    const creds = generateSyncCredentials();
    const state = makeState("Legacy Host");
    mockBatchCommit.mockRejectedValueOnce(
      Object.assign(new Error("Missing or insufficient permissions"), {
        code: "permission-denied",
      }),
    );
    mockSetDoc.mockResolvedValueOnce(undefined);

    await writeEncryptedRoom(creds, state, "dev-legacy");
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    const [ref, payload] = mockSetDoc.mock.calls[0] as [
      { col: string; id: string },
      Record<string, unknown>,
    ];
    expect(ref).toEqual({ col: "syncRooms", id: creds.roomId });
    expect(typeof payload.writeHash).toBe("string");

    // Non-permission errors must propagate without attempting fallback.
    mockBatchCommit.mockRejectedValueOnce(
      Object.assign(new Error("Service unavailable"), { code: "unavailable" }),
    );
    await expect(writeEncryptedRoom(creds, state, "dev-legacy")).rejects.toThrow(
      "Service unavailable",
    );
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
  });

  it("flags decryptFailed when room ciphertext cannot be decrypted with the key", async () => {
    const creds = generateSyncCredentials();
    const otherCreds = generateSyncCredentials();
    const encrypted = await encryptStatePayload(
      makeState("Secret"),
      otherCreds.secretKey,
    );
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        updatedAtMs: 123456,
      }),
    });

    const fetched = await fetchEncryptedRoom(creds);
    expect(fetched.exists).toBe(true);
    expect(fetched.decryptFailed).toBe(true);
    expect(fetched.state).toBeNull();
  });

  it("filters own device echoes, pending writes, and decrypts remote snapshots", async () => {
    const creds = generateSyncCredentials();
    const remoteState = makeState("Remote Device");
    const encrypted = await encryptStatePayload(remoteState, creds.secretKey);

    let onNext!: (snap: unknown) => void;
    let onErr!: (err: Error) => void;
    const rawUnsub = vi.fn();
    mockOnSnapshot.mockImplementationOnce((_ref, next, err) => {
      onNext = next;
      onErr = err;
      return rawUnsub;
    });

    const onRemoteState = vi.fn();
    const onDecryptError = vi.fn();
    const onConnectionError = vi.fn();
    const unsub = await subscribeToEncryptedRoom(creds, "device-self", {
      onRemoteState,
      onDecryptError,
      onConnectionError,
    });

    // Ignored: local pending write.
    onNext({
      exists: () => true,
      metadata: { hasPendingWrites: true },
      data: () => ({
        updatedByDeviceId: "device-other",
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        updatedAtMs: 1000,
      }),
    });

    // Ignored: same device echo.
    onNext({
      exists: () => true,
      metadata: { hasPendingWrites: false },
      data: () => ({
        updatedByDeviceId: "device-self",
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        updatedAtMs: 1000,
      }),
    });

    // Accepted: remote device snapshot.
    onNext({
      exists: () => true,
      metadata: { hasPendingWrites: false },
      data: () => ({
        updatedByDeviceId: "device-other",
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        updatedAtMs: 2000,
      }),
    });

    await vi.waitFor(() => {
      expect(onRemoteState).toHaveBeenCalledTimes(1);
    });
    expect(onRemoteState.mock.calls[0]?.[0].accounts[0]?.label).toBe("Remote Device");
    expect(onRemoteState.mock.calls[0]?.[1]).toBe(2000);

    // Invalid ciphertext reports onDecryptError.
    onNext({
      exists: () => true,
      metadata: { hasPendingWrites: false },
      data: () => ({
        updatedByDeviceId: "device-other",
        ciphertext: "not-valid-b64",
        iv: "bad-iv",
        updatedAtMs: 3000,
      }),
    });
    await vi.waitFor(() => {
      expect(onDecryptError).toHaveBeenCalledTimes(1);
    });

    // Connection error forwards callback.
    onErr(new Error("offline"));
    expect(onConnectionError).toHaveBeenCalledTimes(1);

    unsub();
    expect(rawUnsub).toHaveBeenCalledTimes(1);
  });
});
