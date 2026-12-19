import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/push/cleanup/route";
import { POST as deliver } from "@/app/api/push/deliver/route";
import { PUT } from "@/app/api/push/schedule/route";
import { DELETE, POST } from "@/app/api/push/subscribe/route";
import { limitPushRequests } from "../request-limit";
import { randomToken, sha256Base64Url } from "../hash";
import { createQStashScheduler } from "../qstash-scheduler";
import { getPushRuntime } from "../runtime";
import { createFakeSender, createMemoryRepo } from "./fakes";

vi.mock("server-only", () => ({}));
vi.mock("../runtime", () => ({ getPushRuntime: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("bounds bursts separately per method and releases the limit the next minute", () => {
  for (let i = 0; i < 30; i++) expect(limitPushRequests("POST", 0)).toBeNull();
  expect(limitPushRequests("POST", 1000)?.status).toBe(429);
  expect(limitPushRequests("DELETE", 1000)).toBeNull();
  expect(limitPushRequests("POST", 60000)).toBeNull();
});

/** Exercise SDK serialization and signature verification without outbound traffic. */
it("queues a delayed batch, authenticates its exact callback, delivers once and unsubscribes", async () => {
  const { repo, subs } = createMemoryRepo();
  const { sender, sent } = createFakeSender();
  const config = {
    publicBaseUrl: "https://nextreset.test",
    schedulingEnabled: true, cleanupSyncRooms: false, cronSecret: randomToken(),
    qstash: { token: randomToken(), currentSigningKey: randomToken(), nextSigningKey: randomToken() },
    firebase: { projectId: "", clientEmail: "", privateKey: "" },
    vapid: { publicKey: "", privateKey: "", subject: "" },
  };
  const fetchBatch = vi.fn(async (_url: string, init: RequestInit) => {
    expect(init.method).toBe("POST");
    return Response.json([{ messageId: "queued" }]);
  });
  vi.stubGlobal("fetch", fetchBatch);
  vi.mocked(getPushRuntime).mockReturnValue({
    repo, sender, config, scheduler: createQStashScheduler(config),
  });
  const request = (method: string, data: unknown) => new Request(config.publicBaseUrl, {
    method, body: JSON.stringify(data), headers: { "Content-Type": "application/json" },
  });
  const room = { roomTag: randomToken(), pushRoomKey: randomToken() };
  const registered = await POST(request("POST", {
    ...room, locale: "id", subscription: {
      endpoint: "https://web.push.apple.com/test",
      keys: { p256dh: randomToken(65), auth: randomToken(16) },
    },
  }));
  expect(registered.status).toBe(200);
  const now = Date.now();
  const fireAtMs = now + 60001;
  const key = "t" + fireAtMs;
  const items = [{ kind: "short-ready", accountId: "a", refId: "a", providerId: "claude" }];
  const scheduled = await PUT(request("PUT", {
    ...room, stateUpdatedAtMs: now, notices: [{ fireAtMs, key, items }],
  }));
  expect(await scheduled.json()).toEqual({ active: true, limited: false, version: 1 });
  const [batch] = JSON.parse(String(fetchBatch.mock.calls[0][1].body));
  expect(batch.destination).toBe(config.publicBaseUrl + "/api/push/deliver");
  expect(Number(batch.headers["upstash-not-before"])).toBe(Math.ceil(fireAtMs / 1000));
  expect(JSON.parse(batch.body)).toEqual({ roomTag: room.roomTag, key, version: 1 });

  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { iss: "Upstash", sub: batch.destination, body: sha256Base64Url(batch.body),
    exp: Math.floor(now / 1000) + 300 };
  const unsigned = encode({ alg: "HS256" }) + "." + encode(claims);
  const mac = createHmac("sha256", config.qstash.nextSigningKey).update(unsigned).digest("base64url");
  const callback = (body: string) => deliver(new Request(batch.destination, {
    method: "POST", body, headers: { "upstash-signature": unsigned + "." + mac },
  }));
  vi.spyOn(Date, "now").mockReturnValue(fireAtMs);
  expect((await callback(batch.body + " ")).status).toBe(401);
  expect(await (await callback(batch.body)).json()).toEqual({ outcome: "sent" });
  expect(await (await callback(batch.body)).json()).toEqual({ outcome: "already_sent" });
  expect(sent).toHaveLength(1);
  expect((await GET(new Request(config.publicBaseUrl))).status).toBe(401);
  const cron = await GET(new Request(config.publicBaseUrl, {
    headers: { authorization: "Bearer " + config.cronSecret },
  }));
  expect(await cron.json()).toMatchObject({ noticesPruned: 1 });
  expect((await DELETE(request("DELETE", await registered.json()))).status).toBe(200);
  expect(subs.size).toBe(0);
});
