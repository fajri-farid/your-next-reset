/**
 * Local-only copy of display names and notification text for the service worker.
 *
 * Push payloads carry only random ids, so account labels never reach the server. The
 * service worker cannot read `localStorage`, so the app mirrors this small record into
 * IndexedDB (`nextreset-push` → `kv` → `mirror`), which `public/sw.js` reads on `push`.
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

const DB_NAME = "nextreset-push";
const STORE = "kv";
const MIRROR_KEY = "mirror";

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

/** Writes the mirror; failures are ignored because the service worker has text fallbacks. */
export async function writePushLabelMirror(mirror: PushLabelMirror): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(mirror, MIRROR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Storage may be unavailable in private mode; notifications fall back to provider names.
  }
}
