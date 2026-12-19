import { afterEach, describe, expect, it, vi } from "vitest";

const { mockSendNotification, MockWebPushError } = vi.hoisted(() => {
  class FakeWebPushError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number) {
      super(message);
      this.statusCode = statusCode;
    }
  }
  return {
    mockSendNotification: vi.fn(),
    MockWebPushError: FakeWebPushError,
  };
});

vi.mock("server-only", () => ({}));
vi.mock("web-push", () => ({
  sendNotification: (...args: unknown[]) => mockSendNotification(...args),
  WebPushError: MockWebPushError,
}));

import { createWebPushSender } from "../web-push-sender";

const subscription = {
  subId: "sub-1",
  roomTag: "room-1",
  tokenHash: "hash",
  endpoint: "https://web.push.apple.com/sub-1",
  keys: { p256dh: "p256", auth: "auth" },
  locale: "en" as const,
  createdAtMs: 1000,
  lastSeenAtMs: 1000,
};

const payload = {
  v: 1 as const,
  fireAtMs: 1_700_000_000_000,
  tag: "nr-1",
  items: [
    { kind: "short-ready" as const, accountId: "a1", refId: "a1", providerId: "claude" as const },
  ],
};

const vapid = {
  subject: "mailto:alerts@example.com",
  publicKey: "pub",
  privateKey: "priv",
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("createWebPushSender", () => {
  it("returns 'sent' and forwards VAPID details with urgency high", async () => {
    mockSendNotification.mockResolvedValueOnce({ statusCode: 201 });
    const sender = createWebPushSender(vapid);

    const result = await sender.send(subscription, payload, {
      ttlSeconds: 300,
      topic: "nr-short",
    });

    expect(result).toBe("sent");
    expect(mockSendNotification).toHaveBeenCalledWith(
      { endpoint: subscription.endpoint, keys: subscription.keys },
      JSON.stringify(payload),
      {
        vapidDetails: vapid,
        TTL: 300,
        urgency: "high",
        topic: "nr-short",
        timeout: 10_000,
      },
    );
  });

  it("returns 'gone' for permanent HTTP 404 and 410 WebPushErrors", async () => {
    const sender = createWebPushSender(vapid);
    for (const statusCode of [404, 410]) {
      mockSendNotification.mockRejectedValueOnce(
        new MockWebPushError(`status-${statusCode}`, statusCode),
      );
      expect(
        await sender.send(subscription, payload, { ttlSeconds: 60, topic: "nr-t" }),
      ).toBe("gone");
    }
  });

  it.each([400, 401, 403])("keeps subscriptions on HTTP %i request errors", async (status) => {
    mockSendNotification.mockRejectedValueOnce(new MockWebPushError("request rejected", status));
    expect(await createWebPushSender(vapid).send(subscription, payload, {
      ttlSeconds: 60, topic: "nr-t",
    })).toBe("failed");
  });

  it("returns 'failed' for transient WebPushErrors (429/500) and generic network errors", async () => {
    const sender = createWebPushSender(vapid);
    mockSendNotification.mockRejectedValueOnce(new MockWebPushError("rate limit", 429));
    expect(
      await sender.send(subscription, payload, { ttlSeconds: 60, topic: "nr-t" }),
    ).toBe("failed");

    mockSendNotification.mockRejectedValueOnce(new MockWebPushError("server error", 500));
    expect(
      await sender.send(subscription, payload, { ttlSeconds: 60, topic: "nr-t" }),
    ).toBe("failed");

    mockSendNotification.mockRejectedValueOnce(new Error("ECONNRESET"));
    expect(
      await sender.send(subscription, payload, { ttlSeconds: 60, topic: "nr-t" }),
    ).toBe("failed");
  });
});
