import { afterEach, describe, expect, it, vi } from "vitest";
import { unregisterPushSubscription } from "../push-api";

describe("push HTTP client", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const send = () => unregisterPushSubscription({ subId: "test", subToken: "test" });

  it("honors bounded rate-limit delays and refuses redirects", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, {
      status: 429, headers: { "Retry-After": "18" },
    }));
    vi.stubGlobal("fetch", fetch);
    expect(await send()).toEqual({ ok: false, reason: "limited", retryMs: 18000 });
    expect(fetch).toHaveBeenCalledWith("/api/push/subscribe", expect.objectContaining({
      signal: expect.any(AbortSignal), redirect: "error",
    }));
  });

  it("handles a timeout without leaking network errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("Timeout", "TimeoutError")));
    expect(await send()).toEqual({ ok: false, reason: "error" });
  });
});
