import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

const SW_PATH = path.resolve(process.cwd(), "public", "sw.js");
const SW_SOURCE = fs.readFileSync(SW_PATH, "utf8");

interface FakeClient {
  url: string;
  focus: ReturnType<typeof vi.fn>;
}

function createFakeCaches(initial: Record<string, Record<string, Response>> = {}) {
  const buckets = new Map<string, Map<string, Response>>();
  for (const [name, entries] of Object.entries(initial)) {
    buckets.set(name, new Map(Object.entries(entries)));
  }

  const getBucket = (name: string) => {
    let bucket = buckets.get(name);
    if (!bucket) {
      bucket = new Map<string, Response>();
      buckets.set(name, bucket);
    }
    return bucket;
  };

  return {
    buckets,
    api: {
      open: vi.fn(async (name: string) => {
        const bucket = getBucket(name);
        return {
          match: vi.fn(async (key: string) => bucket.get(key)),
          put: vi.fn(async (key: string, value: Response) => {
            bucket.set(key, value);
          }),
          keys: vi.fn(async () => Array.from(bucket.keys())),
          delete: vi.fn(async (key: string) => bucket.delete(key)),
        };
      }),
      keys: vi.fn(async () => Array.from(buckets.keys())),
      delete: vi.fn(async (name: string) => buckets.delete(name)),
    },
  };
}

function makeBasicResponse(body: string, init: { status?: number; headers?: Record<string, string> } = {}) {
  const status = init.status ?? 200;
  const headers = new Headers(init.headers);
  const res = {
    ok: status >= 200 && status < 300,
    status,
    type: "basic",
    headers,
    text: async () => body,
    json: async () => JSON.parse(body),
    clone: () => makeBasicResponse(body, init),
  };
  return res as unknown as Response;
}

function bootServiceWorker(options: {
  mirror?: unknown;
  renewal?: unknown;
  idbFails?: boolean;
  windows?: FakeClient[];
  fetchMock?: ReturnType<typeof vi.fn>;
  subscribeMock?: ReturnType<typeof vi.fn>;
  initialCaches?: Record<string, Record<string, Response>>;
} = {}) {
  const listeners = new Map<string, (event: unknown) => void>();
  const kvStore = new Map<string, unknown>();
  if (options.mirror !== undefined) kvStore.set("mirror", options.mirror);
  if (options.renewal !== undefined) kvStore.set("renewal", options.renewal);

  const skipWaiting = vi.fn();
  const claim = vi.fn(async () => undefined);
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => undefined);
  const windows = options.windows ?? [];
  const fetchMock = options.fetchMock ?? vi.fn(async () => makeBasicResponse("{}"));
  const subscribeMock = options.subscribeMock ?? vi.fn();
  const fakeCaches = createFakeCaches(options.initialCaches);

  const indexedDB = {
    open: vi.fn(() => {
      if (options.idbFails) throw new Error("IDB disabled");
      const req: Record<string, unknown> = {};
      queueMicrotask(() => {
        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore: vi.fn(),
          close: vi.fn(),
          transaction: () => {
            const tx: Record<string, unknown> = {};
            tx.objectStore = () => ({
              get: (key: string) => {
                const getReq: Record<string, unknown> = {};
                queueMicrotask(() => {
                  getReq.result = kvStore.get(key);
                  (getReq.onsuccess as (() => void) | undefined)?.();
                });
                return getReq;
              },
              put: (value: unknown, key: string) => {
                kvStore.set(key, value);
                queueMicrotask(() => {
                  (tx.oncomplete as (() => void) | undefined)?.();
                });
              },
            });
            return tx;
          },
        };
        req.result = db;
        (req.onsuccess as (() => void) | undefined)?.();
      });
      return req;
    }),
  };

  const selfObj = {
    location: { origin: "https://nextreset.test" },
    skipWaiting,
    clients: {
      claim,
      matchAll: vi.fn(async () => windows),
      openWindow,
    },
    registration: {
      showNotification,
      pushManager: { subscribe: subscribeMock },
    },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      listeners.set(type, handler);
    },
  };

  vm.runInNewContext(SW_SOURCE, {
    self: selfObj,
    indexedDB,
    caches: fakeCaches.api,
    fetch: fetchMock,
    atob,
    Uint8Array,
    URL,
    Promise,
    Object,
    Array,
    String,
    Set,
  });

  const dispatch = async (type: string, event: Record<string, unknown> = {}) => {
    const promises: Promise<unknown>[] = [];
    const handler = listeners.get(type);
    expect(handler).toBeTypeOf("function");
    handler!({
      ...event,
      waitUntil: (p: Promise<unknown>) => promises.push(p),
    });
    await Promise.all(promises);
  };

  const dispatchFetch = async (request: {
    url: string;
    method?: string;
    mode?: string;
    headers?: Record<string, string>;
  }): Promise<{ handled: boolean; response?: Response }> => {
    const handler = listeners.get("fetch");
    expect(handler).toBeTypeOf("function");
    let responsePromise: Promise<Response> | null = null;
    const reqHeaders = new Headers(request.headers);
    handler!({
      request: {
        url: request.url,
        method: request.method ?? "GET",
        mode: request.mode ?? "cors",
        headers: reqHeaders,
      },
      respondWith: (p: Promise<Response>) => {
        responsePromise = p;
      },
    });
    if (!responsePromise) return { handled: false };
    return { handled: true, response: await responsePromise };
  };

  return {
    dispatch,
    dispatchFetch,
    skipWaiting,
    claim,
    showNotification,
    openWindow,
    fetchMock,
    subscribeMock,
    kvStore,
    cacheBuckets: fakeCaches.buckets,
  };
}

describe("public/sw.js", () => {
  it("activates immediately via skipWaiting and clients.claim", async () => {
    const sw = bootServiceWorker();
    await sw.dispatch("install");
    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);

    await sw.dispatch("activate");
    expect(sw.claim).toHaveBeenCalledTimes(1);
  });

  it("renders single and multi-item notifications using IndexedDB label mirror and keeps $ literal", async () => {
    const sw = bootServiceWorker({
      mirror: {
        v: 1,
        appName: "YourNextReset",
        strings: {
          shortReady: "{name} siap dipakai",
          globalReady: "Global reset {name} aktif",
          multiTitle: "{count} pembaruan reset",
          tapToOpen: "Ketuk untuk membuka.",
        },
        accounts: { "acc-1": { label: "Claude $& $$20" } },
        providers: { claude: "Claude" },
        globals: { "glob-1": "Promo Akhir Pekan" },
      },
    });

    await sw.dispatch("push", {
      data: {
        json: () => ({
          tag: "nr-1",
          items: [{ kind: "short-ready", accountId: "acc-1", refId: "acc-1", providerId: "claude" }],
        }),
      },
    });
    expect(sw.showNotification).toHaveBeenLastCalledWith("Claude $& $$20 siap dipakai", {
      body: "Ketuk untuk membuka.",
      tag: "nr-1",
      icon: "/icons/nextreset-192.png",
      data: { url: "/" },
    });

    await sw.dispatch("push", {
      data: {
        json: () => ({
          tag: "nr-multi",
          items: [
            { kind: "short-ready", accountId: "acc-1", refId: "acc-1", providerId: "claude" },
            { kind: "global-ready", refId: "glob-1", providerId: "claude" },
          ],
        }),
      },
    });
    expect(sw.showNotification).toHaveBeenLastCalledWith("2 pembaruan reset", {
      body: "Claude $& $$20 siap dipakai\nGlobal reset Claude aktif",
      tag: "nr-multi",
      icon: "/icons/nextreset-192.png",
      data: { url: "/" },
    });

    await sw.dispatch("push", {
      data: {
        json: () => ({
          tag: "nr-say-hi",
          items: [{ kind: "say-hi-ping", accountId: "acc-1", refId: "plan-1", providerId: "claude" }],
        }),
      },
    });
    expect(sw.showNotification).toHaveBeenLastCalledWith("Time to Say Hi to Claude $& $$20", {
      body: "Ketuk untuk membuka.",
      tag: "nr-say-hi",
      icon: "/icons/nextreset-192.png",
      data: { url: "/" },
    });
  });

  it("re-registers rotated subscriptions on pushsubscriptionchange and unsubscribes the old token", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ subId: "sub-new", subToken: "tok-new" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));

    const subscribeMock = vi.fn(async () => ({
      toJSON: () => ({
        endpoint: "https://web.push.apple.com/rotated",
        keys: { p256dh: "p256-rot", auth: "auth-rot" },
      }),
    }));

    const sw = bootServiceWorker({
      renewal: {
        v: 1,
        roomTag: "room-tag-1",
        pushRoomKey: "room-key-1",
        locale: "id",
        vapidPublicKey: Buffer.from("vapid-test-key").toString("base64url"),
        subId: "sub-old",
        subToken: "tok-old",
      },
      fetchMock,
      subscribeMock,
    });

    await sw.dispatch("pushsubscriptionchange", {});

    expect(subscribeMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/push/subscribe");
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      roomTag: "room-tag-1",
      pushRoomKey: "room-key-1",
      locale: "id",
      subscription: {
        endpoint: "https://web.push.apple.com/rotated",
        keys: { p256dh: "p256-rot", auth: "auth-rot" },
      },
    });
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("DELETE");
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      subId: "sub-old",
      subToken: "tok-old",
    });
    expect(sw.kvStore.get("renewal")).toMatchObject({
      subId: "sub-new",
      subToken: "tok-new",
    });
  });

  it("always displays a fallback notification when payload is malformed or IndexedDB fails", async () => {
    const sw = bootServiceWorker({ idbFails: true });
    await sw.dispatch("push", {
      data: {
        json: () => {
          throw new Error("corrupt");
        },
      },
    });
    expect(sw.showNotification).toHaveBeenCalledWith("YourNextReset", {
      body: "Tap to open YourNextReset.",
      tag: "nr-alert",
      icon: "/icons/nextreset-192.png",
      data: { url: "/" },
    });
  });

  it("focuses an existing same-origin window on notificationclick or opens a new tab", async () => {
    const focus = vi.fn(async () => undefined);
    const withWindow = bootServiceWorker({
      windows: [{ url: "https://nextreset.test/pocket", focus }],
    });
    const close = vi.fn();
    await withWindow.dispatch("notificationclick", { notification: { close } });
    expect(close).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(withWindow.openWindow).not.toHaveBeenCalled();

    const empty = bootServiceWorker({ windows: [] });
    await empty.dispatch("notificationclick", { notification: { close: vi.fn() } });
    expect(empty.openWindow).toHaveBeenCalledWith("/");
  });

  it("precaches app shell documents + hashed static assets on install and cleans legacy caches on activate", async () => {
    const fetchMock = vi.fn(async (input: string) => {
      if (input === "/") {
        return makeBasicResponse(
          '<html><script src="/_next/static/chunks/app-123.js?dpl=dpl_1"></script><script>self.__next_f.push([1,"\\"/_next/static/css/main.css\\""])</script></html>',
        );
      }
      if (input === "/pocket") {
        return makeBasicResponse(
          '<html><script src="/_next/static/chunks/pocket-456.js"></script></html>',
        );
      }
      return makeBasicResponse(`asset:${input}`);
    });

    const sw = bootServiceWorker({
      fetchMock,
      initialCaches: {
        "nextreset-shell-v0": { "/": makeBasicResponse("old") },
        "third-party-cache": { "/x": makeBasicResponse("keep") },
      },
    });

    await sw.dispatch("install");
    expect(sw.cacheBuckets.get("nextreset-shell-v1")?.has("/")).toBe(true);
    expect(sw.cacheBuckets.get("nextreset-shell-v1")?.has("/pocket")).toBe(true);
    expect(sw.cacheBuckets.get("nextreset-shell-v1")?.has("/manifest.webmanifest")).toBe(true);
    expect(sw.cacheBuckets.get("nextreset-assets-v1")?.has("/_next/static/chunks/app-123.js")).toBe(true);
    expect(sw.cacheBuckets.get("nextreset-assets-v1")?.has("/_next/static/css/main.css")).toBe(true);
    expect(sw.cacheBuckets.get("nextreset-assets-v1")?.has("/_next/static/chunks/pocket-456.js")).toBe(true);
    expect(sw.cacheBuckets.get("nextreset-assets-v1")?.has("/icons/nextreset-192.png")).toBe(true);

    await sw.dispatch("activate");
    expect(sw.cacheBuckets.has("nextreset-shell-v0")).toBe(false);
    expect(sw.cacheBuckets.has("third-party-cache")).toBe(true);
  });

  it("uses network-first for app navigations with offline fallback, cache-first for static assets, and bypasses API/RSC/cross-origin", async () => {
    const fetchMock = vi.fn(async (req: { url: string } | string) => {
      const targetUrl = typeof req === "string" ? req : req.url;
      if (targetUrl.includes("/pocket")) {
        throw new Error("offline");
      }
      return makeBasicResponse(`fresh:${targetUrl}`);
    });

    const sw = bootServiceWorker({
      fetchMock,
      initialCaches: {
        "nextreset-shell-v1": {
          "/": makeBasicResponse("cached-home"),
          "/pocket": makeBasicResponse("cached-pocket"),
        },
        "nextreset-assets-v1": {
          "/_next/static/chunks/cached.js": makeBasicResponse("cached-js"),
        },
      },
    });

    // Online navigation returns fresh network HTML and updates cache.
    const onlineHome = await sw.dispatchFetch({
      url: "https://nextreset.test/?demo=1",
      mode: "navigate",
    });
    expect(onlineHome.handled).toBe(true);
    expect(await onlineHome.response?.text()).toBe("fresh:https://nextreset.test/?demo=1");
    expect(await sw.cacheBuckets.get("nextreset-shell-v1")?.get("/")?.text()).toBe(
      "fresh:https://nextreset.test/?demo=1",
    );

    // Offline navigation (including `?demo=1`) falls back to the cached `/pocket` document.
    const offlinePocket = await sw.dispatchFetch({
      url: "https://nextreset.test/pocket?demo=1",
      mode: "navigate",
    });
    expect(offlinePocket.handled).toBe(true);
    expect(await offlinePocket.response?.text()).toBe("cached-pocket");

    // Static hashed asset serves from cache without hitting the network.
    const callsBeforeAsset = fetchMock.mock.calls.length;
    const cachedAsset = await sw.dispatchFetch({
      url: "https://nextreset.test/_next/static/chunks/cached.js",
    });
    expect(cachedAsset.handled).toBe(true);
    expect(await cachedAsset.response?.text()).toBe("cached-js");
    expect(fetchMock.mock.calls.length).toBe(callsBeforeAsset);

    // API routes, Next.js RSC fetches, `/sw.js`, POST requests, and cross-origin URLs are never intercepted.
    expect((await sw.dispatchFetch({ url: "https://nextreset.test/api/push/subscribe" })).handled).toBe(false);
    expect((await sw.dispatchFetch({ url: "https://nextreset.test/sw.js" })).handled).toBe(false);
    expect((await sw.dispatchFetch({ url: "https://nextreset.test/pocket?_rsc=abc" })).handled).toBe(false);
    expect((await sw.dispatchFetch({ url: "https://nextreset.test/pocket", headers: { rsc: "1" } })).handled).toBe(false);
    expect((await sw.dispatchFetch({ url: "https://nextreset.test/", method: "POST", mode: "navigate" })).handled).toBe(false);
    expect((await sw.dispatchFetch({ url: "https://firestore.googleapis.com/v1/projects/demo" })).handled).toBe(false);
  });
});
