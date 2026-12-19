import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/push/cleanup/route";
import { POST as deliver } from "@/app/api/push/deliver/route";
import { PUT } from "@/app/api/push/schedule/route";
import { DELETE, POST } from "@/app/api/push/subscribe/route";
import { randomToken, sha256Base64Url } from "../hash";
import { createQStashScheduler } from "../qstash-scheduler";
import { limitPushRequests } from "../request-limit";
import { getPushRuntime } from "../runtime";
import { createFakeSender, createMemoryRepo } from "./fakes";

vi.mock("server-only", () => ({}));
vi.mock("../runtime", async () => {
  const actual = await vi.importActual<typeof import("../runtime")>("../runtime");
  return {
    ...actual,
    getPushRuntime: vi.fn(),
  };
});

function createTestConfig() {
  return {
    publicBaseUrl: "https://nextreset.test",
    schedulingEnabled: true,
    cleanupSyncRooms: false,
    cronSecret: randomToken(),
    qstash: {
      token: randomToken(),
      currentSigningKey: randomToken(),
      nextSigningKey: randomToken(),
    },
    firebase: { projectId: "", clientEmail: "", privateKey: "" },
    vapid: { publicKey: "", privateKey: "", subject: "" },
  };
}

function signQStashBody(body: string, destination: string, key: string, nowMs: number) {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = {
    iss: "Upstash",
    sub: destination,
    body: sha256Base64Url(body),
    exp: Math.floor(nowMs / 1000) + 300,
  };
  const unsigned = `${encode({ alg: "HS256" })}.${encode(claims)}`;
  const mac = createHmac("sha256", key).update(unsigned).digest("base64url");
  return `${unsigned}.${mac}`;
}

function jsonReq(url: string, method: string, data: unknown) {
  return new Request(url, {
    method,
    body: JSON.stringify(data),
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("push API routes", () => {
  it("bounds bursts separately per method and releases the limit the next minute", () => {
    for (let i = 0; i < 30; i++) expect(limitPushRequests("POST", 0)).toBeNull();
    expect(limitPushRequests("POST", 1000)?.status).toBe(429);
    expect(limitPushRequests("DELETE", 1000)).toBeNull();
    expect(limitPushRequests("POST", 60000)).toBeNull();
  });

  it("returns 503 push_not_configured across all 4 routes when push runtime is absent", async () => {
    vi.mocked(getPushRuntime).mockReturnValue(null);
    const url = "https://nextreset.test/api/push";

    expect((await POST(jsonReq(url, "POST", {}))).status).toBe(503);
    expect((await DELETE(jsonReq(url, "DELETE", {}))).status).toBe(503);
    expect((await PUT(jsonReq(url, "PUT", {}))).status).toBe(503);
    expect((await deliver(jsonReq(url, "POST", {}))).status).toBe(503);
    expect((await GET(new Request(url))).status).toBe(503);
  });

  it("rejects bad Content-Type (415) and schema-invalid bodies (400) on subscribe & schedule", async () => {
    const { repo } = createMemoryRepo();
    const { sender } = createFakeSender();
    const config = createTestConfig();
    vi.mocked(getPushRuntime).mockReturnValue({
      repo,
      sender,
      config,
      scheduler: createQStashScheduler(config),
    });

    const plainTextReq = (method: string) =>
      new Request(config.publicBaseUrl, {
        method,
        body: "{}",
        headers: { "Content-Type": "text/plain" },
      });

    expect((await POST(plainTextReq("POST"))).status).toBe(415);
    expect((await DELETE(plainTextReq("DELETE"))).status).toBe(415);
    expect((await PUT(plainTextReq("PUT"))).status).toBe(415);

    expect((await POST(jsonReq(config.publicBaseUrl, "POST", { bad: true }))).status).toBe(400);
    expect((await DELETE(jsonReq(config.publicBaseUrl, "DELETE", { bad: true }))).status).toBe(400);
    expect((await PUT(jsonReq(config.publicBaseUrl, "PUT", { bad: true }))).status).toBe(400);
  });

  it("rejects missing/invalid QStash signature (401) and ignores signed malformed deliver payloads (200)", async () => {
    const { repo } = createMemoryRepo();
    const { sender } = createFakeSender();
    const config = createTestConfig();
    vi.mocked(getPushRuntime).mockReturnValue({
      repo,
      sender,
      config,
      scheduler: createQStashScheduler(config),
    });

    const destination = `${config.publicBaseUrl}/api/push/deliver`;
    expect((await deliver(new Request(destination, { method: "POST", body: "{}" }))).status).toBe(401);

    const malformed = JSON.stringify({ unexpected: true });
    const validSig = signQStashBody(
      malformed,
      destination,
      config.qstash.currentSigningKey,
      Date.now(),
    );
    const res = await deliver(
      new Request(destination, {
        method: "POST",
        body: malformed,
        headers: { "upstash-signature": validSig },
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ outcome: "ignored" });
  });

  it("returns 500 error codes cleanly when repository calls throw", async () => {
    const { repo } = createMemoryRepo();
    const { sender } = createFakeSender();
    const config = createTestConfig();
    const boomRepo = {
      ...repo,
      getOrCreateRoom: vi.fn(async () => {
        throw new Error("db down");
      }),
      getSubscription: vi.fn(async () => {
        throw new Error("db down");
      }),
      getRoom: vi.fn(async () => {
        throw new Error("db down");
      }),
      updateRoom: vi.fn(async () => {
        throw new Error("db down");
      }),
      listRooms: vi.fn(async () => {
        throw new Error("db down");
      }),
      deleteStaleSubscriptions: vi.fn(async () => {
        throw new Error("db down");
      }),
    };
    vi.mocked(getPushRuntime).mockReturnValue({
      repo: boomRepo,
      sender,
      config,
      scheduler: createQStashScheduler(config),
    });

    const room = { roomTag: randomToken(), pushRoomKey: randomToken() };
    const subRes = await POST(
      jsonReq(config.publicBaseUrl, "POST", {
        ...room,
        locale: "en",
        subscription: {
          endpoint: "https://web.push.apple.com/fail",
          keys: { p256dh: randomToken(65), auth: randomToken(16) },
        },
      }),
    );
    expect(subRes.status).toBe(500);
    expect(await subRes.json()).toEqual({ error: "subscribe_failed" });

    const delRes = await DELETE(
      jsonReq(config.publicBaseUrl, "DELETE", {
        subId: randomToken(),
        subToken: randomToken(),
      }),
    );
    expect(delRes.status).toBe(500);
    expect(await delRes.json()).toEqual({ error: "unsubscribe_failed" });

    const schedRes = await PUT(
      jsonReq(config.publicBaseUrl, "PUT", {
        ...room,
        stateUpdatedAtMs: Date.now(),
        notices: [],
      }),
    );
    expect(schedRes.status).toBe(500);
    expect(await schedRes.json()).toEqual({ error: "schedule_failed" });

    const destination = `${config.publicBaseUrl}/api/push/deliver`;
    const deliverBody = JSON.stringify({
      roomTag: room.roomTag,
      key: `t${Date.now()}`,
      version: 1,
    });
    const deliverRes = await deliver(
      new Request(destination, {
        method: "POST",
        body: deliverBody,
        headers: {
          "upstash-signature": signQStashBody(
            deliverBody,
            destination,
            config.qstash.currentSigningKey,
            Date.now(),
          ),
        },
      }),
    );
    expect(deliverRes.status).toBe(500);
    expect(await deliverRes.json()).toEqual({ error: "deliver_failed" });

    const cronRes = await GET(
      new Request(config.publicBaseUrl, {
        headers: { authorization: `Bearer ${config.cronSecret}` },
      }),
    );
    expect(cronRes.status).toBe(500);
    expect(await cronRes.json()).toEqual({ error: "maintenance_failed" });
  });

  /** Exercise SDK serialization and signature verification without outbound traffic. */
  it("queues a delayed batch, authenticates its exact callback, delivers once and unsubscribes", async () => {
    const { repo, subs } = createMemoryRepo();
    const { sender, sent } = createFakeSender();
    const config = createTestConfig();
    const fetchBatch = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.method).toBe("POST");
      return Response.json([{ messageId: "queued" }]);
    });
    vi.stubGlobal("fetch", fetchBatch);
    vi.mocked(getPushRuntime).mockReturnValue({
      repo,
      sender,
      config,
      scheduler: createQStashScheduler(config),
    });

    const room = { roomTag: randomToken(), pushRoomKey: randomToken() };
    const registered = await POST(
      jsonReq(config.publicBaseUrl, "POST", {
        ...room,
        locale: "id",
        subscription: {
          endpoint: "https://web.push.apple.com/test",
          keys: { p256dh: randomToken(65), auth: randomToken(16) },
        },
      }),
    );
    expect(registered.status).toBe(200);
    const now = Date.now();
    const fireAtMs = now + 60001;
    const key = "t" + fireAtMs;
    const items = [
      { kind: "short-ready", accountId: "a", refId: "a", providerId: "claude" },
    ];
    const scheduled = await PUT(
      jsonReq(config.publicBaseUrl, "PUT", {
        ...room,
        stateUpdatedAtMs: now,
        notices: [{ fireAtMs, key, items }],
      }),
    );
    expect(await scheduled.json()).toEqual({
      active: true,
      limited: false,
      version: 1,
    });
    const [batch] = JSON.parse(String(fetchBatch.mock.calls[0][1].body));
    expect(batch.destination).toBe(config.publicBaseUrl + "/api/push/deliver");
    expect(Number(batch.headers["upstash-not-before"])).toBe(
      Math.ceil(fireAtMs / 1000),
    );
    expect(JSON.parse(batch.body)).toEqual({
      roomTag: room.roomTag,
      key,
      version: 1,
    });

    const sig = signQStashBody(
      batch.body,
      batch.destination,
      config.qstash.nextSigningKey,
      now,
    );
    const callback = (body: string) =>
      deliver(
        new Request(batch.destination, {
          method: "POST",
          body,
          headers: { "upstash-signature": sig },
        }),
      );
    vi.spyOn(Date, "now").mockReturnValue(fireAtMs);
    expect((await callback(batch.body + " ")).status).toBe(401);
    expect(await (await callback(batch.body)).json()).toEqual({
      outcome: "sent",
    });
    expect(await (await callback(batch.body)).json()).toEqual({
      outcome: "already_sent",
    });
    expect(sent).toHaveLength(1);
    expect((await GET(new Request(config.publicBaseUrl))).status).toBe(401);
    const cron = await GET(
      new Request(config.publicBaseUrl, {
        headers: { authorization: "Bearer " + config.cronSecret },
      }),
    );
    expect(await cron.json()).toMatchObject({ noticesPruned: 1 });
    expect((await DELETE(jsonReq(config.publicBaseUrl, "DELETE", await registered.json()))).status).toBe(200);
    expect(subs.size).toBe(0);
  });
});
