/*
 * YourNextReset service worker.
 *
 * Responsibilities:
 * - Cache the local-first app shell (`/`, `/pocket`) and hashed static assets so
 *   installed and visited copies keep opening reliably when offline (network-first
 *   for HTML documents so new releases appear immediately while online).
 * - Show notifications posted by the page (iOS and Android only display notifications
 *   that come from a service worker).
 * - Receive Web Push messages scheduled by the server and render them locally. Payloads
 *   contain only random ids; display names are read from an IndexedDB mirror written by
 *   the app, so account labels never leave the device.
 * - Renew rotated Web Push subscriptions on `pushsubscriptionchange` using local-only
 *   IndexedDB renewal context so background alerts do not silently stop.
 *
 * Invariant: every `push` event MUST end in `showNotification`. iOS revokes push
 * subscriptions that receive messages without showing a notification.
 */

const DB_NAME = "nextreset-push";
const STORE = "kv";
const MIRROR_KEY = "mirror";
const RENEWAL_KEY = "renewal";
const ICON = "/icons/nextreset-192.png";

const CACHE_PREFIX = "nextreset-";
const SHELL_CACHE = "nextreset-shell-v1";
const ASSET_CACHE = "nextreset-assets-v1";
const ACTIVE_CACHES = new Set([SHELL_CACHE, ASSET_CACHE]);
const SHELL_ROUTES = new Set(["/", "/pocket", "/changelog"]);
const PRECACHE_DOCUMENTS = ["/", "/pocket"];
const PRECACHE_STATIC = [
  "/manifest.webmanifest",
  "/icons/nextreset-192.png",
  "/icons/nextreset-512.png",
];
const MAX_CACHED_ASSETS = 120;
const STATIC_ASSET_PATTERN = /\/_next\/static\/[^"'\s<>\\)]+/g;

const FALLBACK = {
  appName: "YourNextReset",
  strings: {
    shortSoon: "{name} resets in 5 min",
    shortReady: "{name} is ready to use",
    weeklySoon: "{name}: weekly quota resets in 5 min",
    weeklyReady: "{name}: weekly quota is back",
    bonusExpiring: "{name}: reset voucher expires in 24 hours",
    bonusScheduled: "{name}: bonus reset is ready",
    globalSoon: "Global reset for {name} in 5 min",
    globalReady: "Global reset for {name} is live",
    sayHiPing: "Time to Say Hi to {name}",
    allAccounts: "all accounts",
    multiTitle: "{count} reset updates",
    tapToOpen: "Tap to open YourNextReset.",
  },
  accounts: {},
  providers: { claude: "Claude", chatgpt: "ChatGPT", antigravity: "Gemini Antigravity" },
  globals: {},
};

const KIND_TO_STRING = {
  "short-soon": "shortSoon",
  "short-ready": "shortReady",
  "weekly-soon": "weeklySoon",
  "weekly-ready": "weeklyReady",
  "bonus-expiring": "bonusExpiring",
  "bonus-scheduled": "bonusScheduled",
  "global-soon": "globalSoon",
  "global-ready": "globalReady",
  "say-hi-ping": "sayHiPing",
};

function isCacheableResponse(response) {
  if (!response || !response.ok || response.type !== "basic") return false;
  const cacheControl =
    response.headers && typeof response.headers.get === "function"
      ? response.headers.get("cache-control") || ""
      : "";
  return !cacheControl.toLowerCase().includes("no-store");
}

function extractStaticAssetUrls(html) {
  if (typeof html !== "string" || !html) return [];
  const matches = html.match(STATIC_ASSET_PATTERN) || [];
  return Array.from(new Set(matches)).slice(0, 60);
}

async function trimAssetCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_CACHED_ASSETS) return;
    const overflow = keys.slice(0, keys.length - MAX_CACHED_ASSETS);
    await Promise.allSettled(overflow.map((key) => cache.delete(key)));
  } catch {
    // Non-critical housekeeping; ignore cache quota quirks.
  }
}

async function precacheAppShell() {
  if (typeof caches === "undefined") return;
  try {
    const [shellCache, assetCache] = await Promise.all([
      caches.open(SHELL_CACHE),
      caches.open(ASSET_CACHE),
    ]);
    const discoveredAssets = new Set();

    await Promise.allSettled(
      PRECACHE_DOCUMENTS.map(async (route) => {
        const response = await fetch(route, { cache: "reload" });
        if (!isCacheableResponse(response)) return;
        const html = await response.clone().text().catch(() => "");
        for (const assetUrl of extractStaticAssetUrls(html)) {
          discoveredAssets.add(assetUrl);
        }
        await shellCache.put(route, response);
      }),
    );

    await Promise.allSettled(
      PRECACHE_STATIC.map(async (assetUrl) => {
        const response = await fetch(assetUrl, { cache: "reload" });
        if (!isCacheableResponse(response)) return;
        const targetCache =
          assetUrl === "/manifest.webmanifest" ? shellCache : assetCache;
        await targetCache.put(assetUrl, response);
      }),
    );

    await Promise.allSettled(
      Array.from(discoveredAssets).map(async (assetUrl) => {
        let cacheKey;
        try {
          cacheKey = new URL(assetUrl, self.location.origin).pathname;
        } catch {
          return;
        }
        const existing = await assetCache.match(cacheKey);
        if (existing) return;
        const response = await fetch(assetUrl);
        if (isCacheableResponse(response)) {
          await assetCache.put(cacheKey, response);
        }
      }),
    );
    await trimAssetCache(assetCache);
  } catch {
    // Never fail service worker installation because of a transient offline blip.
  }
}

async function cleanupLegacyCaches() {
  if (typeof caches === "undefined") return;
  try {
    const names = await caches.keys();
    await Promise.allSettled(
      names
        .filter((name) => name.startsWith(CACHE_PREFIX) && !ACTIVE_CACHES.has(name))
        .map((name) => caches.delete(name)),
    );
  } catch {
    // Ignore storage access errors during activation.
  }
}

async function networkFirstShell(request, cacheKey) {
  const shellCache =
    typeof caches !== "undefined" ? await caches.open(SHELL_CACHE) : null;
  try {
    const response = await fetch(request);
    if (shellCache && isCacheableResponse(response)) {
      await shellCache.put(cacheKey, response.clone());
    }
    return response;
  } catch (error) {
    if (shellCache) {
      const cached = await shellCache.match(cacheKey);
      if (cached) return cached;
    }
    throw error;
  }
}

async function cacheFirstAsset(request, cacheKey) {
  const assetCache =
    typeof caches !== "undefined" ? await caches.open(ASSET_CACHE) : null;
  if (assetCache) {
    const cached = await assetCache.match(cacheKey);
    if (cached) return cached;
  }
  const response = await fetch(request);
  if (assetCache && isCacheableResponse(response)) {
    await assetCache.put(cacheKey, response.clone());
    await trimAssetCache(assetCache);
  }
  return response;
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  if (event && typeof event.waitUntil === "function") {
    event.waitUntil(precacheAppShell());
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await cleanupLegacyCaches();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (typeof caches === "undefined") return;
  const request = event && event.request;
  if (!request || request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Never intercept third-party calls (Live Sync/Firebase), API routes, or `/sw.js`.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  // Skip Next.js App Router RSC payload fetches so offline links fall back cleanly to cached HTML documents.
  const isRscFetch =
    url.searchParams.has("_rsc") ||
    (request.headers &&
      typeof request.headers.get === "function" &&
      request.headers.get("rsc") === "1");
  if (isRscFetch) return;

  if (request.mode === "navigate" && SHELL_ROUTES.has(url.pathname)) {
    // Normalize query strings (e.g. `/?demo=1`) to the static document route so offline fallbacks match.
    event.respondWith(networkFirstShell(request, url.pathname));
    return;
  }

  if (url.pathname === "/manifest.webmanifest") {
    event.respondWith(networkFirstShell(request, url.pathname));
    return;
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(cacheFirstAsset(request, url.pathname));
  }
});

function readKv(key) {
  return new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open(DB_NAME, 1);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const get = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
        get.onsuccess = () => {
          db.close();
          resolve(get.result && get.result.v === 1 ? get.result : null);
        };
        get.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    };
  });
}

function writeKv(key, value) {
  return new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open(DB_NAME, 1);
    } catch {
      resolve();
      return;
    }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onerror = () => resolve();
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(value, key);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    };
  });
}

function base64UrlToUint8Array(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function pick(record, key) {
  return record && typeof record === "object" && Object.prototype.hasOwnProperty.call(record, key)
    ? record[key]
    : undefined;
}

function itemText(item, mirror) {
  const strings = { ...FALLBACK.strings, ...(mirror.strings || {}) };
  const template = strings[KIND_TO_STRING[item.kind]] || strings.shortReady;
  const providerName =
    pick(mirror.providers, item.providerId) || pick(FALLBACK.providers, item.providerId);
  let name;
  if (item.kind === "global-soon" || item.kind === "global-ready") {
    name = providerName || strings.allAccounts;
  } else {
    const account = pick(mirror.accounts, item.accountId);
    name = (account && account.label) || providerName || mirror.appName || FALLBACK.appName;
  }
  // Use a replacer function so literal `$` characters (`$&`, `$$`) in account names stay intact.
  return String(template).replace("{name}", () => String(name));
}

function globalLabel(items, mirror) {
  const global = items.find((item) => item.kind === "global-soon" || item.kind === "global-ready");
  const label = global ? pick(mirror.globals, global.refId) : null;
  return typeof label === "string" && label ? label : null;
}

function composeNotification(payload, mirror) {
  const source = mirror || FALLBACK;
  const strings = { ...FALLBACK.strings, ...(source.strings || {}) };
  const items = Array.isArray(payload && payload.items)
    ? payload.items.filter((item) => item && pick(KIND_TO_STRING, item.kind))
    : [];
  const tag = payload && typeof payload.tag === "string" ? payload.tag : "nr-alert";

  if (items.length === 0) {
    return { title: source.appName || FALLBACK.appName, body: strings.tapToOpen, tag };
  }
  if (items.length === 1) {
    return {
      title: itemText(items[0], source),
      body: globalLabel(items, source) || strings.tapToOpen,
      tag,
    };
  }
  return {
    title: String(strings.multiTitle).replace("{count}", () => String(items.length)),
    body: items.map((item) => itemText(item, source)).join("\n"),
    tag,
  };
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let payload = null;
      try {
        payload = event.data ? event.data.json() : null;
      } catch {
        payload = null;
      }
      const mirror = await readKv(MIRROR_KEY).catch(() => null);
      const { title, body, tag } = composeNotification(payload, mirror);
      await self.registration.showNotification(title, {
        body,
        tag,
        icon: ICON,
        data: { url: "/" },
      });
    })(),
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const renewal = await readKv(RENEWAL_KEY);
        if (!renewal || !renewal.roomTag || !renewal.pushRoomKey) return;

        let subscription = event.newSubscription || null;
        if (!subscription && self.registration && self.registration.pushManager) {
          const appKey =
            (event.oldSubscription &&
              event.oldSubscription.options &&
              event.oldSubscription.options.applicationServerKey) ||
            base64UrlToUint8Array(renewal.vapidPublicKey);
          if (!appKey) return;
          subscription = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appKey,
          });
        }
        const json = subscription && typeof subscription.toJSON === "function"
          ? subscription.toJSON()
          : null;
        if (!json || !json.endpoint || !json.keys || !json.keys.p256dh || !json.keys.auth) {
          return;
        }

        const res = await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomTag: renewal.roomTag,
            pushRoomKey: renewal.pushRoomKey,
            locale: renewal.locale === "id" ? "id" : "en",
            subscription: {
              endpoint: json.endpoint,
              keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
            },
          }),
        });
        if (!res.ok) return;
        const next = await res.json().catch(() => null);
        if (!next || typeof next.subId !== "string" || typeof next.subToken !== "string") {
          return;
        }

        await writeKv(RENEWAL_KEY, {
          ...renewal,
          subId: next.subId,
          subToken: next.subToken,
        });

        if (renewal.subId && renewal.subToken && renewal.subId !== next.subId) {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              subId: renewal.subId,
              subToken: renewal.subToken,
            }),
          }).catch(() => undefined);
        }
      } catch {
        // Best-effort renewal; reopening the app will reconcile the subscription as well.
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow("/");
    })(),
  );
});
