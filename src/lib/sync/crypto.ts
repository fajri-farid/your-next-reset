import type { AppStateV1 } from "@/features/accounts/types";
import { validateAndNormalizeState } from "@/lib/storage/validator";
import type { SyncCredentials } from "./types";

const ROOM_ID_BYTES = 16; // 128 bits of entropy
const SECRET_KEY_BYTES = 32; // 256-bit AES-GCM key
const IV_BYTES = 12; // 96-bit recommended AES-GCM nonce
export const MAX_CIPHERTEXT_LENGTH = 65536; // Matches Firestore Security Rules 64 KB limit

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto?.subtle === "undefined") {
    throw new Error("Web Crypto API is unavailable in this environment.");
  }
  return globalThis.crypto.subtle;
}

/**
 * Encodes raw bytes to URL-safe Base64 (RFC 4648 Section 5, without padding).
 */
export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * Decodes URL-safe Base64 (with or without padding) back into a `Uint8Array`.
 * Returns `null` if the input contains invalid characters.
 */
export function base64UrlToBytes(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+={0,2}$/.test(input)) {
    return null;
  }
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  try {
    const binary = atob(normalized + padding);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function importAesKey(secretKey: string): Promise<CryptoKey> {
  const keyBytes = base64UrlToBytes(secretKey);
  if (!keyBytes || keyBytes.byteLength !== SECRET_KEY_BYTES) {
    throw new Error("Invalid sync encryption key length.");
  }
  return getSubtleCrypto().importKey(
    "raw",
    toArrayBuffer(keyBytes),
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
}

/**
 * Generates fresh high-entropy credentials (`roomId` + `secretKey`) for a new Live Sync Room.
 */
export function generateSyncCredentials(): SyncCredentials {
  const roomBytes = new Uint8Array(ROOM_ID_BYTES);
  const keyBytes = new Uint8Array(SECRET_KEY_BYTES);
  globalThis.crypto.getRandomValues(roomBytes);
  globalThis.crypto.getRandomValues(keyBytes);

  return {
    roomId: bytesToBase64Url(roomBytes),
    secretKey: bytesToBase64Url(keyBytes),
  };
}

/**
 * Computes a one-way SHA-256 hash of `secretKey` used by Firestore Security Rules
 * to authorize updates without ever transmitting `secretKey` to the server.
 */
export async function computeWriteHash(secretKey: string): Promise<string> {
  const encoded = new TextEncoder().encode(secretKey);
  const digest = await getSubtleCrypto().digest("SHA-256", toArrayBuffer(encoded));
  return bytesToBase64Url(new Uint8Array(digest));
}

/**
 * Encrypts an `AppStateV1` snapshot using `AES-256-GCM` with a fresh random 96-bit IV.
 * Throws if the resulting ciphertext exceeds the 64 KB Firestore rule limit.
 */
export async function encryptStatePayload(
  state: AppStateV1,
  secretKey: string,
): Promise<{ ciphertext: string; iv: string }> {
  const cryptoKey = await importAesKey(secretKey);
  const ivBytes = new Uint8Array(IV_BYTES);
  globalThis.crypto.getRandomValues(ivBytes);

  const plaintext = new TextEncoder().encode(JSON.stringify(state));
  const encryptedBuffer = await getSubtleCrypto().encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(ivBytes) },
    cryptoKey,
    toArrayBuffer(plaintext),
  );

  const ciphertext = bytesToBase64Url(new Uint8Array(encryptedBuffer));
  if (ciphertext.length > MAX_CIPHERTEXT_LENGTH) {
    throw new Error("Encrypted sync payload exceeds the 64 KB limit.");
  }

  return {
    ciphertext,
    iv: bytesToBase64Url(ivBytes),
  };
}

/**
 * Decrypts an `AES-256-GCM` payload and validates the resulting JSON as untrusted input
 * through `validateAndNormalizeState`. Returns `null` if decryption or schema validation fails.
 */
export async function decryptStatePayload(
  ciphertext: string,
  iv: string,
  secretKey: string,
): Promise<AppStateV1 | null> {
  if (!ciphertext || ciphertext.length > MAX_CIPHERTEXT_LENGTH) {
    return null;
  }
  const cipherBytes = base64UrlToBytes(ciphertext);
  const ivBytes = base64UrlToBytes(iv);
  if (!cipherBytes || !ivBytes || ivBytes.byteLength !== IV_BYTES) {
    return null;
  }

  try {
    const cryptoKey = await importAesKey(secretKey);
    const decryptedBuffer = await getSubtleCrypto().decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(ivBytes) },
      cryptoKey,
      toArrayBuffer(cipherBytes),
    );
    const json = new TextDecoder().decode(decryptedBuffer);
    const normalized = validateAndNormalizeState(json);
    if (normalized.recoveredFromCorruption) {
      return null;
    }
    return normalized.state;
  } catch {
    return null;
  }
}
