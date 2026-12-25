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

function bootServiceWorker(options: {
  mirror?: unknown;
  renewal?: unknown;
  idbFails?: boolean;
  windows?: FakeClient[];
  fetchMock?: ReturnType<typeof vi.fn>;
  subscribeMock?: ReturnType<typeof vi.fn>;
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
  const fetchMock = options.fetchMock ?? vi.fn(async () => new Response("{}", { status: 200 }));
  const subscribeMock = options.subscribeMock ?? vi.fn();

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
    fetch: fetchMock,
    atob,
    Uint8Array,
    URL,
    Promise,
    Object,
    Array,
    String,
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

  return {
    dispatch,
    skipWaiting,
    claim,
    showNotification,
    openWindow,
    fetchMock,
    subscribeMock,
    kvStore,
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
});
