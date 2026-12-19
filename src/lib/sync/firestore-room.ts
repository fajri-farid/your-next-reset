import type { AppStateV1 } from "@/features/accounts/types";
import {
  computeWriteHash,
  decryptStatePayload,
  encryptStatePayload,
} from "./crypto";
import { getFirebaseServices } from "./firebase-client";
import type { SyncCredentials } from "./types";

const SYNC_COLLECTION = "syncRooms";
const SYNC_AUTH_COLLECTION = "syncRoomAuth";
const ROOM_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days auto-expiry via Firestore TTL

function isPermissionDeniedError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "permission-denied"
  );
}

export interface RoomFetchResult {
  exists: boolean;
  state: AppStateV1 | null;
  updatedAtMs: number | null;
  /** Random 96-bit AES-GCM nonce identifying this exact encrypted cloud write. */
  iv: string | null;
  decryptFailed: boolean;
}

export interface RoomWriteResult {
  updatedAtMs: number;
  /** Fresh 96-bit AES-GCM nonce generated for this write. */
  iv: string;
}

export interface RoomSubscriptionCallbacks {
  onRemoteState: (
    state: AppStateV1,
    updatedAtMs: number,
    iv: string,
  ) => void;
  onDecryptError: () => void;
  onConnectionError: (error: Error) => void;
}

/**
 * Fetches and decrypts the current snapshot stored in `syncRooms/{roomId}`.
 */
export async function fetchEncryptedRoom(
  credentials: SyncCredentials,
): Promise<RoomFetchResult> {
  const [{ db }, { doc, getDoc }] = await Promise.all([
    getFirebaseServices(),
    import("firebase/firestore"),
  ]);

  const snap = await getDoc(doc(db, SYNC_COLLECTION, credentials.roomId));
  if (!snap.exists()) {
    return {
      exists: false,
      state: null,
      updatedAtMs: null,
      iv: null,
      decryptFailed: false,
    };
  }

  const data = snap.data();
  const ciphertext = typeof data.ciphertext === "string" ? data.ciphertext : "";
  const iv = typeof data.iv === "string" ? data.iv : "";
  const updatedAtMs =
    typeof data.updatedAtMs === "number" ? data.updatedAtMs : Date.now();

  const state = await decryptStatePayload(ciphertext, iv, credentials.secretKey);
  if (!state) {
    return {
      exists: true,
      state: null,
      updatedAtMs,
      iv: iv || null,
      decryptFailed: true,
    };
  }

  return {
    exists: true,
    state,
    updatedAtMs,
    iv,
    decryptFailed: false,
  };
}

/**
 * Encrypts `state` client-side (`AES-256-GCM`) and writes it atomically to
 * `syncRooms/{roomId}` + write-only `syncRoomAuth/{roomId}` with a fresh IV,
 * one-way `writeHash`, and 90-day `expiresAt` timestamp.
 *
 * Storing `writeHash` exclusively in `syncRoomAuth/{roomId}` prevents anyone who
 * only has read access to `roomId` from reading `writeHash` and overwriting the room.
 * If a self-hosted Firebase project has not published the split rules yet
 * (`permission-denied`), falls back cleanly to the legacy single-document payload.
 *
 * Passes `minUpdatedAtMs` so a device whose clock lags behind another device by a few
 * seconds never writes a regressing `updatedAtMs` integer into the room document.
 */
export async function writeEncryptedRoom(
  credentials: SyncCredentials,
  state: AppStateV1,
  deviceId: string,
  minUpdatedAtMs?: number | null,
): Promise<RoomWriteResult> {
  const [{ db }, { doc, setDoc, Timestamp, writeBatch }, encrypted, writeHash] =
    await Promise.all([
      getFirebaseServices(),
      import("firebase/firestore"),
      encryptStatePayload(state, credentials.secretKey),
      computeWriteHash(credentials.secretKey),
    ]);

  const nowMs = Date.now();
  const updatedAtMs =
    typeof minUpdatedAtMs === "number" && Number.isFinite(minUpdatedAtMs)
      ? Math.max(nowMs, Math.trunc(minUpdatedAtMs) + 1)
      : nowMs;
  // A remote logical clock may be days ahead of the local wall clock.
  const expiresAt = Timestamp.fromMillis(nowMs + ROOM_TTL_MS);

  const roomPayload = {
    schemaVersion: 1,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    updatedAtMs,
    updatedByDeviceId: deviceId,
    expiresAt,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, SYNC_AUTH_COLLECTION, credentials.roomId), {
    writeHash,
    lastIv: encrypted.iv,
    proof: `${encrypted.iv}:${writeHash}`,
    expiresAt,
  });
  batch.set(doc(db, SYNC_COLLECTION, credentials.roomId), roomPayload);

  try {
    await batch.commit();
  } catch (error) {
    if (!isPermissionDeniedError(error)) {
      throw error;
    }
    // Backward-compatible fallback for Firebase deployments still running legacy
    // single-collection `syncRooms` rules (rejected by hardened rules automatically).
    await setDoc(doc(db, SYNC_COLLECTION, credentials.roomId), {
      ...roomPayload,
      writeHash,
    });
  }

  return { updatedAtMs, iv: encrypted.iv };
}

/**
 * Subscribes to real-time updates on `syncRooms/{roomId}` via Firestore `onSnapshot`.
 * Automatically ignores echo writes originating from the same `deviceId`.
 */
export async function subscribeToEncryptedRoom(
  credentials: SyncCredentials,
  deviceId: string,
  callbacks: RoomSubscriptionCallbacks,
): Promise<() => void> {
  const [{ db }, { doc, onSnapshot }] = await Promise.all([
    getFirebaseServices(),
    import("firebase/firestore"),
  ]);

  let cancelled = false;
  let decryptSeq = 0;

  const unsubscribe = onSnapshot(
    doc(db, SYNC_COLLECTION, credentials.roomId),
    (snapshot) => {
      if (cancelled || !snapshot.exists()) return;
      // Skip unconfirmed local optimistic writes emitted by the Firestore SDK.
      if (snapshot.metadata.hasPendingWrites) return;
      const data = snapshot.data();

      // Ignore our own writes echoed back by Firestore to prevent sync loops.
      if (data.updatedByDeviceId === deviceId) return;

      const ciphertext = typeof data.ciphertext === "string" ? data.ciphertext : "";
      const iv = typeof data.iv === "string" ? data.iv : "";
      const updatedAtMs =
        typeof data.updatedAtMs === "number" ? data.updatedAtMs : Date.now();
      const seq = ++decryptSeq;

      void decryptStatePayload(ciphertext, iv, credentials.secretKey).then(
        (decrypted) => {
          // Drop stale out-of-order decrypt completions if a newer snapshot arrived first.
          if (cancelled || seq !== decryptSeq) return;
          if (!decrypted) {
            callbacks.onDecryptError();
            return;
          }
          callbacks.onRemoteState(decrypted, updatedAtMs, iv);
        },
      );
    },
    (error) => {
      if (cancelled) return;
      callbacks.onConnectionError(error);
    },
  );

  return () => {
    cancelled = true;
    unsubscribe();
  };
}
