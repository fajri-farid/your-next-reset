import type { AppStateV1 } from "@/features/accounts/types";
import {
  computeWriteHash,
  decryptStatePayload,
  encryptStatePayload,
} from "./crypto";
import { getFirebaseServices } from "./firebase-client";
import type { SyncCredentials } from "./types";

const SYNC_COLLECTION = "syncRooms";
const ROOM_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days auto-expiry via Firestore TTL

export interface RoomFetchResult {
  exists: boolean;
  state: AppStateV1 | null;
  updatedAtMs: number | null;
  decryptFailed: boolean;
}

export interface RoomSubscriptionCallbacks {
  onRemoteState: (state: AppStateV1, updatedAtMs: number) => void;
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
      decryptFailed: true,
    };
  }

  return {
    exists: true,
    state,
    updatedAtMs,
    decryptFailed: false,
  };
}

/**
 * Encrypts `state` client-side (`AES-256-GCM`) and writes it to `syncRooms/{roomId}`
 * with a fresh IV, one-way `writeHash`, and 90-day `expiresAt` timestamp.
 */
export async function writeEncryptedRoom(
  credentials: SyncCredentials,
  state: AppStateV1,
  deviceId: string,
): Promise<number> {
  const [{ db }, { doc, setDoc, Timestamp }, encrypted, writeHash] =
    await Promise.all([
      getFirebaseServices(),
      import("firebase/firestore"),
      encryptStatePayload(state, credentials.secretKey),
      computeWriteHash(credentials.secretKey),
    ]);

  const updatedAtMs = Date.now();
  await setDoc(doc(db, SYNC_COLLECTION, credentials.roomId), {
    schemaVersion: 1,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    writeHash,
    updatedAtMs,
    updatedByDeviceId: deviceId,
    expiresAt: Timestamp.fromMillis(updatedAtMs + ROOM_TTL_MS),
  });

  return updatedAtMs;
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

      void decryptStatePayload(ciphertext, iv, credentials.secretKey).then(
        (decrypted) => {
          if (cancelled) return;
          if (!decrypted) {
            callbacks.onDecryptError();
            return;
          }
          callbacks.onRemoteState(decrypted, updatedAtMs);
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
