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
