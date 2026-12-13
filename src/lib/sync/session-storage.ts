import { formatPairingCode, parsePairingInput } from "./pairing-link";
import type { SyncCredentials, SyncSession } from "./types";

export const SYNC_SESSION_STORAGE_KEY = "yournextreset.sync.session.v1";
const SYNC_DEVICE_ID_STORAGE_KEY = "yournextreset.sync.device.v1";

function createDeviceId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `dev_${globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Returns a stable random device identifier for this browser to ignore echo writes
 * from Firestore `onSnapshot` listeners.
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "dev_ssr_placeholder";
  try {
    const existing = window.localStorage.getItem(SYNC_DEVICE_ID_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = createDeviceId();
    window.localStorage.setItem(SYNC_DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return createDeviceId();
  }
}

/**
 * Loads and validates the active Live Sync session from `localStorage`.
 * Returns `null` when no session exists or stored credentials fail validation.
 */
export function loadSyncSession(): SyncSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SYNC_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;

    const record = parsed as Record<string, unknown>;
    if (typeof record.roomId !== "string" || typeof record.secretKey !== "string") {
      return null;
    }

    const valid = parsePairingInput(
      formatPairingCode({ roomId: record.roomId, secretKey: record.secretKey }),
    );
    if (!valid) return null;

    return {
      roomId: valid.roomId,
      secretKey: valid.secretKey,
      deviceId:
        typeof record.deviceId === "string" && record.deviceId.length >= 8
          ? record.deviceId
          : getOrCreateDeviceId(),
      pairedAt:
        typeof record.pairedAt === "string"
          ? record.pairedAt
          : new Date().toISOString(),
      lastSyncedStateUpdatedAt:
        typeof record.lastSyncedStateUpdatedAt === "string"
          ? record.lastSyncedStateUpdatedAt
          : null,
      lastSyncedFingerprint:
        typeof record.lastSyncedFingerprint === "string" &&
        record.lastSyncedFingerprint.length > 0
          ? record.lastSyncedFingerprint
          : null,
      lastSyncedCloudIv:
        typeof record.lastSyncedCloudIv === "string" &&
        record.lastSyncedCloudIv.length > 0
          ? record.lastSyncedCloudIv
          : null,
      lastCloudUpdatedAtMs:
        typeof record.lastCloudUpdatedAtMs === "number" &&
        Number.isFinite(record.lastCloudUpdatedAtMs)
          ? record.lastCloudUpdatedAtMs
          : null,
      lastPushedAtMs:
        typeof record.lastPushedAtMs === "number" &&
        Number.isFinite(record.lastPushedAtMs)
          ? record.lastPushedAtMs
          : null,
      lastSyncedAtMs:
        typeof record.lastSyncedAtMs === "number" &&
        Number.isFinite(record.lastSyncedAtMs)
          ? record.lastSyncedAtMs
          : null,
    };
  } catch {
    return null;
  }
}

/**
 * Persists a validated Live Sync session into `localStorage`.
 */
export function saveSyncSession(
  credentials: SyncCredentials,
  checkpoint?: {
    lastSyncedStateUpdatedAt?: string | null;
    lastSyncedFingerprint?: string | null;
    lastSyncedCloudIv?: string | null;
    lastCloudUpdatedAtMs?: number | null;
    lastPushedAtMs?: number | null;
    lastSyncedAtMs?: number | null;
  },
): SyncSession {
  const session: SyncSession = {
    roomId: credentials.roomId,
    secretKey: credentials.secretKey,
    deviceId: getOrCreateDeviceId(),
    pairedAt: new Date().toISOString(),
    lastSyncedStateUpdatedAt: checkpoint?.lastSyncedStateUpdatedAt ?? null,
    lastSyncedFingerprint: checkpoint?.lastSyncedFingerprint ?? null,
    lastSyncedCloudIv: checkpoint?.lastSyncedCloudIv ?? null,
    lastCloudUpdatedAtMs: checkpoint?.lastCloudUpdatedAtMs ?? null,
    lastPushedAtMs: checkpoint?.lastPushedAtMs ?? null,
    lastSyncedAtMs: checkpoint?.lastSyncedAtMs ?? null,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        SYNC_SESSION_STORAGE_KEY,
        JSON.stringify(session),
      );
    } catch {
      // Ignore storage quota / privacy mode errors gracefully.
    }
  }
  return session;
}

/**
 * Updates the persisted sync checkpoint (`lastSyncedStateUpdatedAt`, `lastSyncedFingerprint`,
 * `lastSyncedCloudIv`, `lastCloudUpdatedAtMs`, `lastPushedAtMs`, and `lastSyncedAtMs`) so
 * reloads and sibling tabs preserve transfer history and detect unpushed edits accurately.
 */
export function updateSyncSessionCheckpoint(
  session: SyncSession,
  patch: {
    lastSyncedStateUpdatedAt: string;
    lastSyncedFingerprint?: string | null;
    lastSyncedCloudIv?: string | null;
    lastCloudUpdatedAtMs: number;
    lastPushedAtMs?: number | null;
    lastSyncedAtMs?: number | null;
  },
): SyncSession {
  const updated: SyncSession = {
    ...session,
    lastSyncedStateUpdatedAt: patch.lastSyncedStateUpdatedAt,
    lastSyncedFingerprint:
      patch.lastSyncedFingerprint !== undefined
        ? patch.lastSyncedFingerprint
        : session.lastSyncedFingerprint ?? null,
    lastSyncedCloudIv:
      patch.lastSyncedCloudIv !== undefined
        ? patch.lastSyncedCloudIv
        : session.lastSyncedCloudIv ?? null,
    lastCloudUpdatedAtMs: patch.lastCloudUpdatedAtMs,
    lastPushedAtMs:
      patch.lastPushedAtMs !== undefined
        ? patch.lastPushedAtMs
        : session.lastPushedAtMs ?? null,
    lastSyncedAtMs:
      patch.lastSyncedAtMs !== undefined
        ? patch.lastSyncedAtMs
        : session.lastSyncedAtMs ?? null,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        SYNC_SESSION_STORAGE_KEY,
        JSON.stringify(updated),
      );
    } catch {
      // Ignore storage quota / privacy mode errors gracefully.
    }
  }
  return updated;
}

/**
 * Clears the local Live Sync session without deleting the user's local tracker accounts.
 */
export function clearSyncSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SYNC_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted environments.
  }
}
