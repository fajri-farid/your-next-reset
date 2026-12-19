import { afterEach, describe, expect, it, vi } from "vitest";
import type { PushNotice } from "@/features/push/engine/push-schedule";

const { mockBatchJSON, mockCancel, MockQstashError } = vi.hoisted(() => {
  class FakeQstashError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  }
  return {
    mockBatchJSON: vi.fn(),
    mockCancel: vi.fn(),
    MockQstashError: FakeQstashError,
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@upstash/qstash", () => ({
  Client: class {
    batchJSON = mockBatchJSON;
    messages = { cancel: mockCancel };
  },
  QstashError: MockQstashError,
  QstashDailyRatelimitError: class extends MockQstashError {},
  QstashRatelimitError: class extends MockQstashError {},
}));

import {
  QSTASH_CANCEL_BATCH_SIZE,
  QSTASH_PUBLISH_BATCH_SIZE,
  createQStashScheduler,
} from "../qstash-scheduler";

function makeConfig(schedulingEnabled = true) {
  return {
    publicBaseUrl: "https://nextreset.test",
    schedulingEnabled,
    cleanupSyncRooms: false,
    cronSecret: "s".repeat(24),
    qstash: { token: "tok", currentSigningKey: "k1", nextSigningKey: "k2" },
    firebase: { projectId: "p", clientEmail: "e", privateKey: "k" },
    vapid: { publicKey: "pub", privateKey: "priv", subject: "https://nextreset.test" },
  };
}

function makeNotices(count: number): PushNotice[] {
  const base = Date.parse("2026-12-19T12:00:00.000Z");
  return Array.from({ length: count }, (_, index) => {
    const fireAtMs = base + index * 60_000;
    return {
      key: `t${fireAtMs}`,
      fireAtMs,
      items: [{ kind: "short-ready", refId: `acc-${index}`, accountId: `acc-${index}`, providerId: "claude" }],
    };
  });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("createQStashScheduler", () => {
  it("chunks publish requests at QStash batch size (100) and collects all message ids", async () => {
    const notices = makeNotices(QSTASH_PUBLISH_BATCH_SIZE + 45);
    mockBatchJSON.mockImplementation(async (batch: Array<{ body: { key: string } }>) =>
      batch.map((item) => ({ messageId: `msg_${item.body.key}` })),
    );

    const scheduler = createQStashScheduler(makeConfig(true));
    const result = await scheduler.publish({
      roomTag: "room-tag",
      version: 3,
      notices,
    });

    expect(mockBatchJSON).toHaveBeenCalledTimes(2);
    expect(mockBatchJSON.mock.calls[0]?.[0]).toHaveLength(QSTASH_PUBLISH_BATCH_SIZE);
    expect(mockBatchJSON.mock.calls[1]?.[0]).toHaveLength(45);
    expect(result.limited).toBe(false);
    expect(Object.keys(result.messageIds)).toHaveLength(notices.length);
    expect(result.messageIds[notices[notices.length - 1]!.key]).toBe(
      `msg_${notices[notices.length - 1]!.key}`,
    );
  });

  it.each([429, 503])("preserves earlier receipts on HTTP %i", async (status) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const notices = makeNotices(QSTASH_PUBLISH_BATCH_SIZE + 20);
    mockBatchJSON
      .mockImplementationOnce(async (batch: Array<{ body: { key: string } }>) =>
        batch.map((item) => ({ messageId: `msg_${item.body.key}` })),
      )
      .mockRejectedValueOnce(new MockQstashError("batch rejected", status));

    const scheduler = createQStashScheduler(makeConfig(true));
    const result = await scheduler.publish({
      roomTag: "room-tag",
      version: 1,
      notices,
    });

    expect(mockBatchJSON).toHaveBeenCalledTimes(2);
    expect(result.limited).toBe(true);
    expect(log).toHaveBeenCalledTimes(status === 429 ? 0 : 1);
    log.mockRestore();
    expect(Object.keys(result.messageIds)).toHaveLength(QSTASH_PUBLISH_BATCH_SIZE);
  });

  it("chunks cancel calls to stay within query string limits", async () => {
    const ids = Array.from(
      { length: QSTASH_CANCEL_BATCH_SIZE * 2 + 12 },
      (_, i) => `msg_${i}`,
    );
    mockCancel.mockResolvedValue({ cancelled: 1 });

    const scheduler = createQStashScheduler(makeConfig(true));
    await scheduler.cancel(ids);

    expect(mockCancel).toHaveBeenCalledTimes(3);
    expect(mockCancel.mock.calls[0]?.[0]).toHaveLength(QSTASH_CANCEL_BATCH_SIZE);
    expect(mockCancel.mock.calls[1]?.[0]).toHaveLength(QSTASH_CANCEL_BATCH_SIZE);
    expect(mockCancel.mock.calls[2]?.[0]).toHaveLength(12);
  });

  it("does nothing when scheduling is disabled", async () => {
    const scheduler = createQStashScheduler(makeConfig(false));
    const res = await scheduler.publish({
      roomTag: "room-tag",
      version: 1,
      notices: makeNotices(3),
    });
    await scheduler.cancel(["msg_1", "msg_2"]);

    expect(res).toEqual({ messageIds: {}, limited: false });
    expect(mockBatchJSON).not.toHaveBeenCalled();
    expect(mockCancel).not.toHaveBeenCalled();
  });
});
