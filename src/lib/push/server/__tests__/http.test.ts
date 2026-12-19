import { describe, expect, it, vi } from "vitest";
import { MAX_PUSH_BODY_BYTES } from "@/lib/push/contract";
import { jsonResponse, logPushRouteError, readJsonBody } from "../http";

describe("push server http helpers", () => {
  it("builds uncacheable JSON responses", async () => {
    const res = jsonResponse(201, { ok: true });
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true });
  });

  it("parses valid JSON requests and returns raw bytes", async () => {
    const raw = JSON.stringify({ hello: "world" });
    const req = new Request("https://nextreset.test/api/push/schedule", {
      method: "PUT",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: raw,
    });
    const res = await readJsonBody(req);
    expect(res).toEqual({ ok: true, raw, json: { hello: "world" } });
  });

  it("rejects non-JSON and spoofed MIME types with 415 unless explicitly opted out", async () => {
    const plainReq = new Request("https://nextreset.test/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ a: 1 }),
    });
    const rejected = await readJsonBody(plainReq);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.response.status).toBe(415);

    // CORS-simple header attempting substring bypass must be rejected.
    const spoofedReq = new Request("https://nextreset.test/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "text/plain; x=application/json" },
      body: JSON.stringify({ a: 1 }),
    });
    const spoofed = await readJsonBody(spoofedReq);
    expect(spoofed.ok).toBe(false);
    if (!spoofed.ok) expect(spoofed.response.status).toBe(415);

    const optOut = await readJsonBody(
      new Request("https://nextreset.test/api/push/deliver", {
        method: "POST",
        body: JSON.stringify({ a: 1 }),
      }),
      { requireJsonContentType: false },
    );
    expect(optOut.ok).toBe(true);
  });

  it("rejects oversized payloads by Content-Length or streaming UTF-8 byte cap with 413", async () => {
    const declaredHuge = new Request("https://nextreset.test/api/push/schedule", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(MAX_PUSH_BODY_BYTES + 1),
      },
      body: "{}",
    });
    const res1 = await readJsonBody(declaredHuge);
    expect(res1.ok).toBe(false);
    if (!res1.ok) expect(res1.response.status).toBe(413);

    // Multi-byte UTF-8 payload exceeding MAX_PUSH_BODY_BYTES without declared Content-Length.
    const hugeBody = JSON.stringify({ data: "é".repeat(MAX_PUSH_BODY_BYTES) });
    const actualHuge = new Request("https://nextreset.test/api/push/schedule", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: hugeBody,
    });
    const res2 = await readJsonBody(actualHuge);
    expect(res2.ok).toBe(false);
    if (!res2.ok) expect(res2.response.status).toBe(413);

    // Unbounded chunked stream cancels early as soon as cumulative bytes exceed limit.
    let chunksPulled = 0;
    let cancelled = false;
    const chunkSize = Math.ceil(MAX_PUSH_BODY_BYTES / 2);
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksPulled += 1;
        controller.enqueue(new Uint8Array(chunkSize).fill(65));
      },
      cancel() {
        cancelled = true;
      },
    });
    const streamingReq = new Request("https://nextreset.test/api/push/schedule", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: stream,
      // Node's undici Request requires duplex: "half" for streaming bodies.
      ...({ duplex: "half" } as RequestInit),
    });
    const res3 = await readJsonBody(streamingReq);
    expect(res3.ok).toBe(false);
    if (!res3.ok) expect(res3.response.status).toBe(413);
    expect(cancelled).toBe(true);
    expect(chunksPulled).toBeLessThanOrEqual(4);
  });

  it("rejects malformed JSON with 400", async () => {
    const req = new Request("https://nextreset.test/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    const res = await readJsonBody(req);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.response.status).toBe(400);
      expect(await res.response.json()).toEqual({ error: "invalid_json" });
    }
  });

  it("rejects invalid UTF-8 inside JSON strings", async () => {
    const result = await readJsonBody(new Request("https://nextreset.test", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: new Uint8Array([34, 255, 34]),
    }));
    expect(result).toMatchObject({ ok: false, response: { status: 400 } });
  });

  it("redacts URLs when logging internal push route errors", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logPushRouteError(
      "deliver:POST",
      new Error("Bearer sensitive-value sending to https://web.push.apple.com/secret-token-123"),
    );
    expect(spy).toHaveBeenCalledTimes(1);
    const logged = String(spy.mock.calls[0]?.[0] ?? "");
    expect(logged).toContain("[push:deliver:POST]");
    expect(logged).not.toContain("sensitive-value");
    expect(logged).not.toContain("secret-token-123");
    spy.mockRestore();
  });
});
