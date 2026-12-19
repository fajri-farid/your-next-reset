import { describe, expect, it } from "vitest";
import type { PushNotice } from "@/features/push/engine/push-schedule";
import type { SubscribeRequest } from "@/lib/push/contract";
import { deliverRoomNotice } from "../deliver-service";
import { runDailyMaintenance } from "../maintenance-service";
import { PUBLISH_WINDOW_MS, uploadRoomSchedule } from "../schedule-service";
import { subscribeDevice, unsubscribeDevice } from "../subscription-service";
import { createFakeScheduler, createFakeSender, createMemoryRepo } from "./fakes";

const NOW = Date.parse("2026-12-19T08:00:00.000Z");
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const TAG = "R".repeat(43);
const ROOM_KEY = "K".repeat(43);

function subscribeInput(endpoint = "https://web.push.apple.com/a"): SubscribeRequest {
  return {
    roomTag: TAG,
    pushRoomKey: ROOM_KEY,
    locale: "en",
    subscription: { endpoint, keys: { p256dh: "P".repeat(87), auth: "A".repeat(22) } },
  };
}

function notice(offsetMs: number, refId = "acc-1"): PushNotice {
  const fireAtMs = NOW + offsetMs;
  return {
    key: `t${fireAtMs}`,
    fireAtMs,
    items: [{ kind: "short-ready", refId, accountId: refId, providerId: "claude" }],
  };
}

function scheduleInput(notices: PushNotice[], stateUpdatedAtMs = NOW) {
  return { roomTag: TAG, pushRoomKey: ROOM_KEY, stateUpdatedAtMs, notices };
}

describe("subscription service", () => {
  it("creates the room on first subscribe and rejects a different room key", async () => {
    const { repo, subs } = createMemoryRepo();
    const first = await subscribeDevice(repo, subscribeInput(), NOW);
    expect(first.status).toBe(200);
    expect(subs.size).toBe(1);

    const intruder = await subscribeDevice(repo, { ...subscribeInput(), pushRoomKey: "X".repeat(43) }, NOW);
    expect(intruder.status).toBe(403);
  });

  it("replaces a re-subscription from the same endpoint instead of duplicating it", async () => {
    const { repo, subs } = createMemoryRepo();
    await subscribeDevice(repo, subscribeInput(), NOW);
    await subscribeDevice(repo, subscribeInput(), NOW + 1);
    expect(subs.size).toBe(1);
  });

  it("stores only a token hash and requires the token to unsubscribe", async () => {
    const { repo, subs } = createMemoryRepo();
    const result = await subscribeDevice(repo, subscribeInput(), NOW);
    const { subId, subToken } = result.body as { subId: string; subToken: string };
    expect(subs.get(subId)?.tokenHash).not.toBe(subToken);

    expect((await unsubscribeDevice(repo, { subId, subToken: "w".repeat(43) })).status).toBe(403);
    expect((await unsubscribeDevice(repo, { subId, subToken })).status).toBe(200);
    expect(subs.size).toBe(0);
  });
});

describe("schedule upload", () => {
  it("answers inactive when the room has no subscribers", async () => {
    const { repo } = createMemoryRepo();
    const { scheduler } = createFakeScheduler();
    const result = await uploadRoomSchedule({ repo, scheduler }, scheduleInput([notice(HOUR)]), NOW);
    expect(result.body).toEqual({ active: false });
  });

  it("bumps the version, publishes only notices inside the delay window, and cancels old messages", async () => {
    const { repo, rooms } = createMemoryRepo();
    const fake = createFakeScheduler();
    await subscribeDevice(repo, subscribeInput(), NOW);

    const first = await uploadRoomSchedule(
      { repo, scheduler: fake.scheduler },
      scheduleInput([notice(HOUR), notice(PUBLISH_WINDOW_MS + HOUR)]),
      NOW,
    );
    expect(first.body).toMatchObject({ active: true, version: 1 });
    expect(fake.published[0].keys).toEqual([`t${NOW + HOUR}`]);
    expect(rooms.get(TAG)?.notices.map((n) => n.published)).toEqual([true, false]);

    await uploadRoomSchedule({ repo, scheduler: fake.scheduler }, scheduleInput([notice(2 * HOUR)]), NOW);
    expect(rooms.get(TAG)?.scheduleVersion).toBe(2);
    expect(fake.cancelled).toEqual(["msg_1"]);
  });

  it("keeps the version for an identical schedule and rejects older state", async () => {
    const { repo, rooms } = createMemoryRepo();
    const fake = createFakeScheduler();
    await subscribeDevice(repo, subscribeInput(), NOW);
    const deps = { repo, scheduler: fake.scheduler };

    await uploadRoomSchedule(deps, scheduleInput([notice(HOUR)]), NOW);
    await uploadRoomSchedule(deps, scheduleInput([notice(HOUR)]), NOW);
    expect(rooms.get(TAG)?.scheduleVersion).toBe(1);
    expect(rooms.get(TAG)?.scheduleBudget?.count).toBe(1);
    expect(fake.published).toHaveLength(1);

    await uploadRoomSchedule(deps, scheduleInput([notice(HOUR)], NOW + 2), NOW + 2);
    expect((await uploadRoomSchedule(deps, scheduleInput([notice(2 * HOUR)], NOW + 1), NOW + 3)).status).toBe(409);
    const stale = await uploadRoomSchedule(deps, scheduleInput([notice(3 * HOUR)], NOW - 1), NOW);
    expect(stale.status).toBe(409);
  });

  it("shares the schedule budget across workers and restores it next minute", async () => {
    const { repo, rooms } = createMemoryRepo();
    const fake = createFakeScheduler();
    await subscribeDevice(repo, subscribeInput(), NOW);
    const room = rooms.get(TAG)!;
    room.scheduleBudget = { minute: Math.floor(NOW / 60_000), count: 120 };
    const input = scheduleInput([notice(HOUR)]);
    const deps = { repo, scheduler: fake.scheduler };
    expect((await uploadRoomSchedule(deps, input, NOW)).status).toBe(429);
    expect(fake.published).toHaveLength(0);
    expect((await uploadRoomSchedule(deps, input, NOW + 60_000)).status).toBe(200);
    expect(fake.published).toHaveLength(1);
  });

  it("reports limited when the scheduler quota is exhausted", async () => {
    const { repo } = createMemoryRepo();
    const fake = createFakeScheduler({ limited: true });
    await subscribeDevice(repo, subscribeInput(), NOW);
    const result = await uploadRoomSchedule({ repo, scheduler: fake.scheduler }, scheduleInput([notice(HOUR)]), NOW);
    expect(result.body).toMatchObject({ active: true, limited: true });
  });
});

describe("delivery", () => {
  async function setup(outcomes: Record<string, "sent" | "gone" | "failed"> = {}) {
    const memory = createMemoryRepo();
    const fake = createFakeScheduler();
    await subscribeDevice(memory.repo, subscribeInput("https://web.push.apple.com/a"), NOW);
    await subscribeDevice(memory.repo, subscribeInput("https://fcm.googleapis.com/b"), NOW);
    await uploadRoomSchedule(
      { repo: memory.repo, scheduler: fake.scheduler },
      scheduleInput([notice(HOUR)]),
      NOW,
    );
    const sender = createFakeSender(outcomes);
    return { ...memory, ...sender };
  }

  it("sends to every room subscriber once and marks the notice sent", async () => {
    const { repo, sender, sent, rooms } = await setup();
    const message = { roomTag: TAG, key: `t${NOW + HOUR}`, version: 1 };
    expect(await deliverRoomNotice({ repo, sender }, message, NOW + HOUR)).toEqual({ status: 200, outcome: "sent" });
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ tag: `nr-t${NOW + HOUR}`, ttl: 3600 });
    expect(rooms.get(TAG)?.notices[0].sent).toBe(true);

    expect((await deliverRoomNotice({ repo, sender }, message, NOW + HOUR)).outcome).toBe("already_sent");
    expect(sent).toHaveLength(2);
  });

  it("claims a concurrent callback once and retries only failed devices", async () => {
    const endpoint = "https://web.push.apple.com/a";
    const failures: Record<string, "failed"> = { [endpoint]: "failed" };
    const deps = await setup(failures);
    const message = { roomTag: TAG, key: notice(HOUR).key, version: 1 };
    await Promise.all([1, 2].map(() => deliverRoomNotice(deps, message, NOW + HOUR)));
    expect(deps.sent).toHaveLength(2);
    delete failures[endpoint];
    expect((await deliverRoomNotice(deps, message, NOW + HOUR + 5000)).outcome).toBe("sent");
    expect(deps.sent.slice(2)).toEqual([{ endpoint, tag: "nr-" + message.key, ttl: 3595 }]);
  });

  it("expires five-minute reminders before the ready notification", async () => {
    const deps = await setup();
    const room = deps.rooms.get(TAG)!;
    room.notices[0].items[0].kind = "short-soon";
    const message = { roomTag: TAG, key: notice(HOUR).key, version: 1 };
    expect((await deliverRoomNotice(deps, message, NOW + HOUR + 300000)).outcome).toBe("stale");
    expect(deps.sent).toHaveLength(0);
  });

  it("rejects early and expired callbacks", async () => {
    const deps = await setup();
    const message = { roomTag: TAG, key: notice(HOUR).key, version: 1 };
    expect((await deliverRoomNotice(deps, message, NOW)).status).toBe(500);
    expect((await deliverRoomNotice(deps, message, NOW + 2 * HOUR)).outcome).toBe("stale");
    expect(deps.sent).toHaveLength(0);
  });

  it("ignores messages from an older schedule version", async () => {
    const { repo, sender, sent } = await setup();
    const result = await deliverRoomNotice({ repo, sender }, { roomTag: TAG, key: `t${NOW + HOUR}`, version: 7 }, NOW);
    expect(result.outcome).toBe("stale");
    expect(sent).toHaveLength(0);
  });

  it("deletes gone subscriptions and retries when every send failed", async () => {
    const gone = await setup({ "https://web.push.apple.com/a": "gone" });
    const message = { roomTag: TAG, key: `t${NOW + HOUR}`, version: 1 };
    await deliverRoomNotice({ repo: gone.repo, sender: gone.sender }, message, NOW + HOUR);
    expect(gone.subs.size).toBe(1);

    const failing = await setup({
      "https://web.push.apple.com/a": "failed",
      "https://fcm.googleapis.com/b": "failed",
    });
    const result = await deliverRoomNotice({ repo: failing.repo, sender: failing.sender }, message, NOW + HOUR);
    expect(result).toEqual({ status: 500, outcome: "retry" });
    expect(failing.rooms.get(TAG)?.notices[0].sent).toBe(false);
  });
});

describe("daily maintenance", () => {
  it("publishes notices that entered the window, prunes old ones, and removes idle rooms", async () => {
    const { repo, rooms, subs } = createMemoryRepo();
    const fake = createFakeScheduler();
    await subscribeDevice(repo, subscribeInput(), NOW);
    await uploadRoomSchedule(
      { repo, scheduler: fake.scheduler },
      scheduleInput([notice(HOUR), notice(PUBLISH_WINDOW_MS + HOUR)]),
      NOW,
    );

    const later = NOW + 2 * DAY;
    const summary = await runDailyMaintenance({ repo, scheduler: fake.scheduler, cleanupSyncRooms: true }, later);
    expect(summary).toMatchObject({ noticesPruned: 1, noticesPublished: 1, syncRoomsDeleted: 2 });
    expect(rooms.get(TAG)?.notices).toHaveLength(1);
    expect(rooms.get(TAG)?.notices[0].published).toBe(true);

    subs.clear();
    const idle = await runDailyMaintenance({ repo, scheduler: fake.scheduler, cleanupSyncRooms: false }, later + DAY);
    expect(idle.roomsDeleted).toBe(1);
    expect(rooms.size).toBe(0);
  });

  it("paginates past a single page limit using cursors so trailing rooms are never starved", async () => {
    const { repo } = createMemoryRepo();
    const fake = createFakeScheduler();
    const tags = ["A", "B", "C", "D", "E"].map((ch) => ch.repeat(43));

    for (const roomTag of tags) {
      await subscribeDevice(repo, { ...subscribeInput(`https://web.push.apple.com/${roomTag}`), roomTag }, NOW);
      await uploadRoomSchedule(
        { repo, scheduler: fake.scheduler },
        { ...scheduleInput([notice(PUBLISH_WINDOW_MS + HOUR)]), roomTag },
        NOW,
      );
    }

    const summary = await runDailyMaintenance(
      { repo, scheduler: fake.scheduler, cleanupSyncRooms: false, pageSize: 2, maxRooms: 3 },
      NOW + 2 * DAY,
    );
    expect(summary.roomsScanned).toBe(3);
    expect(summary.noticesPublished).toBe(3);
    expect(await repo.readMaintenanceCursor()).toBe(tags[2]);
    const next = await runDailyMaintenance(
      { repo, scheduler: fake.scheduler, cleanupSyncRooms: false, pageSize: 2, maxRooms: 3 },
      NOW + 3 * DAY,
    );
    expect(next.roomsScanned).toBe(3);
    expect(next.noticesPublished).toBe(2);
    expect(await repo.readMaintenanceCursor()).toBe(tags[0]);
  });

  it("does not inflate noticesPruned or publish stale notices on a concurrent version conflict", async () => {
    const { repo } = createMemoryRepo();
    const fake = createFakeScheduler();
    await subscribeDevice(repo, subscribeInput(), NOW);
    await uploadRoomSchedule(
      { repo, scheduler: fake.scheduler },
      scheduleInput([notice(HOUR), notice(PUBLISH_WINDOW_MS + HOUR)]),
      NOW,
    );

    const conflictingRepo = {
      ...repo,
      async updateRoom() {
        // Simulate another schedule upload bumping `scheduleVersion` mid-maintenance.
        return null;
      },
    };
    const beforePublished = fake.published.length;
    const summary = await runDailyMaintenance(
      { repo: conflictingRepo, scheduler: fake.scheduler, cleanupSyncRooms: false },
      NOW + 2 * DAY,
    );
    expect(summary.roomsScanned).toBe(1);
    expect(summary.noticesPruned).toBe(0);
    expect(summary.noticesPublished).toBe(0);
    expect(fake.published).toHaveLength(beforePublished);
  });
});
