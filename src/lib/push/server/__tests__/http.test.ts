import { describe, expect, it } from "vitest";
import { MAX_PUSH_BODY_BYTES } from "@/lib/push/contract";
import { jsonResponse, readJsonBody } from "../http";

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

  it("rejects non-JSON content types with 415 unless explicitly opted out", async () => {
    const req = new Request("https://nextreset.test/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ a: 1 }),
    });
    const rejected = await readJsonBody(req);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.response.status).toBe(415);

    const optOut = await readJsonBody(
      new Request("https://nextreset.test/api/push/deliver", {
        method: "POST",
        body: JSON.stringify({ a: 1 }),
      }),
      { requireJsonContentType: false },
    );
    expect(optOut.ok).toBe(true);
  });

  it("rejects oversized payloads by Content-Length or actual UTF-8 byte length with 413", async () => {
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
});
