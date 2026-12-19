/*
 * YourNextReset service worker.
 *
 * Responsibilities (no offline caching):
 * - Show notifications posted by the page (iOS and Android only display notifications
 *   that come from a service worker).
 * - Receive Web Push messages scheduled by the server and render them locally. Payloads
 *   contain only random ids; display names are read from an IndexedDB mirror written by
 *   the app, so account labels never leave the device.
 *
 * Invariant: every `push` event MUST end in `showNotification`. iOS revokes push
 * subscriptions that receive messages without showing a notification.
 */

const DB_NAME = "nextreset-push";
const STORE = "kv";
const MIRROR_KEY = "mirror";
const ICON = "/icons/nextreset-192.png";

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
};

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function readMirror() {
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
        const get = db.transaction(STORE, "readonly").objectStore(STORE).get(MIRROR_KEY);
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
  return String(template).replace("{name}", String(name));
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
    title: String(strings.multiTitle).replace("{count}", String(items.length)),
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
      const mirror = await readMirror().catch(() => null);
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
