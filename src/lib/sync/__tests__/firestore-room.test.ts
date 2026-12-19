import { afterEach, describe, expect, it, vi } from "vitest";
import { createAccountFromPreset } from "@/features/accounts/presets";
import type { AppStateV1 } from "@/features/accounts/types";
import { createDefaultAppState } from "@/lib/storage/validator";
import { encryptStatePayload, generateSyncCredentials } from "../crypto";

const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn();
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

  it("encrypts and writes room payload with monotonic updatedAtMs and 90-day TTL", async () => {
    const creds = generateSyncCredentials();
    const state = makeState("Claude Pro");
    mockSetDoc.mockResolvedValueOnce(undefined);

    const futureMin = Date.now() + 60_000;
    const written = await writeEncryptedRoom(creds, state, "dev-1", futureMin);

    expect(written.updatedAtMs).toBe(Math.trunc(futureMin) + 1);
    expect(written.iv.length).toBeGreaterThan(10);

    const [, payload] = mockSetDoc.mock.calls[0] as [
      unknown,
      Record<string, unknown>,
    ];
    expect(payload.schemaVersion).toBe(1);
    expect(payload.updatedByDeviceId).toBe("dev-1");
    expect(payload.updatedAtMs).toBe(written.updatedAtMs);
    expect(typeof payload.writeHash).toBe("string");
    expect(mockFromMillis).toHaveBeenCalledWith(
      written.updatedAtMs + 90 * 24 * 60 * 60 * 1000,
    );

    // Verify fetchEncryptedRoom round-trips the exact ciphertext.
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => payload,
    });
    const fetched = await fetchEncryptedRoom(creds);
    expect(fetched.exists).toBe(true);
    expect(fetched.decryptFailed).toBe(false);
    expect(fetched.state?.accounts[0]?.label).toBe("Claude Pro");
    expect(fetched.iv).toBe(written.iv);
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
