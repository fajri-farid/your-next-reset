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
  idbFails?: boolean;
  windows?: FakeClient[];
} = {}) {
  const listeners = new Map<string, (event: unknown) => void>();
  const skipWaiting = vi.fn();
  const claim = vi.fn(async () => undefined);
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => undefined);
  const windows = options.windows ?? [];

  const indexedDB = {
    open: vi.fn(() => {
      if (options.idbFails) throw new Error("IDB disabled");
      const req: Record<string, unknown> = {};
      queueMicrotask(() => {
        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore: vi.fn(),
          close: vi.fn(),
          transaction: () => ({
            objectStore: () => ({
              get: () => {
                const getReq: Record<string, unknown> = {};
                queueMicrotask(() => {
                  getReq.result = options.mirror;
                  (getReq.onsuccess as (() => void) | undefined)?.();
                });
                return getReq;
              },
            }),
          }),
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
    registration: { showNotification },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      listeners.set(type, handler);
    },
  };

  vm.runInNewContext(SW_SOURCE, {
    self: selfObj,
    indexedDB,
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

  return { dispatch, skipWaiting, claim, showNotification, openWindow };
}

describe("public/sw.js", () => {
  it("activates immediately via skipWaiting and clients.claim", async () => {
    const sw = bootServiceWorker();
    await sw.dispatch("install");
    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);

    await sw.dispatch("activate");
    expect(sw.claim).toHaveBeenCalledTimes(1);
  });

  it("renders single and multi-item notifications using IndexedDB label mirror", async () => {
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
        accounts: { "acc-1": { label: "Claude Kerja" } },
        providers: { claude: "Claude" },
        globals: { "glob-1": "Promo Akhir Pekan" },
      },
    });

    // Single account notice resolved locally from mirror.
    await sw.dispatch("push", {
      data: {
        json: () => ({
          tag: "nr-1",
          items: [{ kind: "short-ready", accountId: "acc-1", refId: "acc-1", providerId: "claude" }],
        }),
      },
    });
    expect(sw.showNotification).toHaveBeenLastCalledWith("Claude Kerja siap dipakai", {
      body: "Ketuk untuk membuka.",
      tag: "nr-1",
      icon: "/icons/nextreset-192.png",
      data: { url: "/" },
    });

    // Multi-item notice coalesces into a single grouped notification.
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
      body: "Claude Kerja siap dipakai\nGlobal reset Claude aktif",
      tag: "nr-multi",
      icon: "/icons/nextreset-192.png",
      data: { url: "/" },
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
