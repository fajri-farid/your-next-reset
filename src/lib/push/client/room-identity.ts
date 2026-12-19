import { bytesToBase64Url } from "@/lib/sync/crypto";

const LOCAL_PUSH_SECRET_KEY = "yournextreset.push.local-room.v1";
// Distinct labels keep the push identity unlinkable to the Live Sync `writeHash`
// (which is stored in readable room documents) and to each other.
const ROOM_TAG_LABEL = "nextreset-push-room-v1:";
const ROOM_KEY_LABEL = "nextreset-push-key-v1:";

export interface PushRoomIdentity {
  /** Public room identifier stored server-side (43-char base64url SHA-256). */
  roomTag: string;
  /** Membership proof sent on upload/subscribe; the server stores only its hash. */
  pushRoomKey: string;
}

async function sha256Base64Url(value: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return bytesToBase64Url(new Uint8Array(digest));
}

/**
 * Derives the push room identity from a room secret. Devices sharing a Live Sync
 * `secretKey` derive the same identity, so any of them can update the shared schedule
 * while the server never learns the secret itself.
 */
export async function derivePushRoomIdentity(secret: string): Promise<PushRoomIdentity> {
  const [roomTag, pushRoomKey] = await Promise.all([
    sha256Base64Url(`${ROOM_TAG_LABEL}${secret}`),
    sha256Base64Url(`${ROOM_KEY_LABEL}${secret}`),
  ]);
  return { roomTag, pushRoomKey };
}

/**
 * Returns a per-browser random secret used when Live Sync is off, so a single device
 * behaves like a one-member room.
 */
export function getOrCreateLocalPushSecret(): string {
  try {
    const existing = window.localStorage.getItem(LOCAL_PUSH_SECRET_KEY);
    if (existing && /^[A-Za-z0-9_-]{43}$/.test(existing)) return existing;
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    const created = bytesToBase64Url(bytes);
    window.localStorage.setItem(LOCAL_PUSH_SECRET_KEY, created);
    return created;
  } catch {
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    return bytesToBase64Url(bytes);
  }
}
