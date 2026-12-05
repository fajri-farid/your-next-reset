import { base64UrlToBytes } from "./crypto";
import type { SyncCredentials } from "./types";

const HASH_PREFIX = "#sync=";
const MAX_PAIRING_INPUT_LENGTH = 512;
const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const SECRET_KEY_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

/**
 * Formats sync credentials as a compact copyable pairing code (`<roomId>.<secretKey>`).
 */
export function formatPairingCode(credentials: SyncCredentials): string {
  return `${credentials.roomId}.${credentials.secretKey}`;
}

/**
 * Builds a pairing URL placing credentials strictly in the `#sync=` URL fragment
 * so browsers never transmit the secret key to HTTP servers or access logs.
 */
export function buildPairingUrl(
  origin: string,
  credentials: SyncCredentials,
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  return `${cleanOrigin}/${HASH_PREFIX}${formatPairingCode(credentials)}`;
}

/**
 * Parses and strictly validates a pairing link, hash fragment, or raw pairing code.
 * Rejects malformed inputs, oversized strings, or keys that do not decode to 32 bytes.
 */
export function parsePairingInput(raw: string | null | undefined): SyncCredentials | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PAIRING_INPUT_LENGTH) {
    return null;
  }

  let token = trimmed;
  const hashIndex = trimmed.indexOf(HASH_PREFIX);
  if (hashIndex !== -1) {
    token = trimmed.slice(hashIndex + HASH_PREFIX.length);
  } else if (trimmed.startsWith("sync=")) {
    token = trimmed.slice("sync=".length);
  }

  // Strip any trailing whitespace or stray query/hash characters after the code.
  token = token.split(/[&#\s]/)[0] ?? "";
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [roomId, secretKey] = parts;
  if (!ROOM_ID_PATTERN.test(roomId) || !SECRET_KEY_PATTERN.test(secretKey)) {
    return null;
  }

  const keyBytes = base64UrlToBytes(secretKey);
  if (!keyBytes || keyBytes.byteLength !== 32) {
    return null;
  }

  return { roomId, secretKey };
}

/**
 * Reads pairing credentials from the current browser URL fragment (`#sync=...`).
 */
export function readPairingFromWindowHash(): SyncCredentials | null {
  if (typeof window === "undefined") return null;
  if (!window.location.hash.startsWith(HASH_PREFIX)) return null;
  return parsePairingInput(window.location.hash);
}

/**
 * Removes the `#sync=` fragment from the browser address bar without triggering navigation
 * so the secret key does not linger in browser history or screenshots.
 */
export function clearWindowPairingHash(): void {
  if (typeof window === "undefined") return;
  if (!window.location.hash.startsWith(HASH_PREFIX)) return;
  const cleanUrl = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, "", cleanUrl);
}
