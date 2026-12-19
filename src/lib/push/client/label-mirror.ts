/**
 * Local-only copy of display names, notification text, and background push renewal
 * metadata for the service worker.
 *
 * Push payloads carry only random ids, so account labels never reach the server. The
 * service worker cannot read `localStorage`, so the app mirrors these small records into
 * IndexedDB (`nextreset-push` → `kv`), which `public/sw.js` reads on `push` and
 * `pushsubscriptionchange`.
 */
export interface PushLabelMirror {
  v: 1;
  locale: "en" | "id";
  appName: string;
  strings: Record<string, string>;
  accounts: Record<string, { label: string; provider: string }>;
  providers: Record<string, string>;
  globals: Record<string, string | null>;
}

/** Local-only context allowing `public/sw.js` to re-register rotated browser push tokens. */
export interface PushRenewalContext {
  v: 1;
  roomTag: string;
  pushRoomKey: string;
  locale: "en" | "id";
  vapidPublicKey: string;
  subId: string;
  subToken: string;
}

const DB_NAME = "nextreset-push";
const STORE = "kv";
const MIRROR_KEY = "mirror";
const RENEWAL_KEY = "renewal";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function putKv(key: string, value: unknown): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Storage may be unavailable in private mode; fallbacks keep the app usable.
  }
}

async function deleteKv(key: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

/** Writes the label mirror; failures are ignored because the service worker has text fallbacks. */
export function writePushLabelMirror(mirror: PushLabelMirror): Promise<void> {
  return putKv(MIRROR_KEY, mirror);
}

/** Stores renewal metadata so `public/sw.js` can recover from background subscription rotation. */
export function writePushRenewalContext(context: PushRenewalContext): Promise<void> {
  return putKv(RENEWAL_KEY, context);
}

/** Removes background renewal metadata when the user turns off push notifications. */
export function clearPushRenewalContext(): Promise<void> {
  return deleteKv(RENEWAL_KEY);
}
