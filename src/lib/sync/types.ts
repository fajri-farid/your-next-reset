import type { AppStateV1 } from "@/features/accounts/types";

/**
 * Shared credentials for an anonymous E2EE Live Sync Room.
 * `roomId` identifies the Firestore document; `secretKey` stays local and encrypts payloads.
 */
export interface SyncCredentials {
  roomId: string;
  secretKey: string;
}

/**
 * Persisted local sync session metadata stored in the browser.
 */
export interface SyncSession extends SyncCredentials {
  deviceId: string;
  pairedAt: string;
  /** ISO `AppStateV1.updatedAt` of the last state confirmed synced with the room. */
  lastSyncedStateUpdatedAt?: string | null;
  /** Deterministic payload fingerprint of the last state confirmed synced with the room. */
  lastSyncedFingerprint?: string | null;
  /** Random 96-bit AES-GCM `iv` of the latest cloud snapshot applied or written by this browser. */
  lastSyncedCloudIv?: string | null;
  /** Epoch milliseconds (`updatedAtMs`) of the latest cloud snapshot seen or written. */
  lastCloudUpdatedAtMs?: number | null;
  /** Epoch milliseconds when this device last successfully pushed data to the room. */
  lastPushedAtMs?: number | null;
  /** Epoch milliseconds when this device last successfully synced with the room (pull or push). */
  lastSyncedAtMs?: number | null;
}

/**
 * Real transfer timestamps shown in the Live Sync panel so users can verify
 * both when this device last sent data and when it last synced with the cloud.
 */
export type SyncActivityKind = "pulled" | "pushed" | "up_to_date";

export interface SyncActivity {
  kind: SyncActivityKind;
  /** Real timestamp of the cloud snapshot (`updatedAtMs`), not a synthetic local clock tick. */
  cloudUpdatedAt: Date;
}

export interface SyncTimestamps {
  /** Last time this device successfully pushed data to Firestore (`null` if never sent). */
  lastSentAt: Date | null;
  /** Last time this device successfully synced with Firestore (`null` if not synced yet). */
  lastSyncedAt: Date | null;
}

/**
 * Current connection state of the optional Live Sync coordinator.
 */
export type SyncStatus =
  | "unconfigured"
  | "local"
  | "connecting"
  | "synced"
  | "syncing"
  | "offline"
  | "error";

/**
 * Conflict prompt shown when joining an existing room while this browser
 * already contains custom accounts.
 */
export interface PendingJoinConflict {
  credentials: SyncCredentials;
  remoteState: AppStateV1;
  localState: AppStateV1;
}

/**
 * Shape written to Firestore under `syncRooms/{roomId}`.
 * Never contains plaintext account names, URLs, or reset timestamps.
 */
export interface EncryptedRoomPayload {
  schemaVersion: 1;
  ciphertext: string;
  iv: string;
  writeHash: string;
  updatedAtMs: number;
  updatedByDeviceId: string;
}
