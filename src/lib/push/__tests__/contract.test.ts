import { describe, expect, it } from "vitest";
import {
  isAllowedPushEndpoint,
  parseDeliverMessage,
  parseScheduleRequest,
  parseSubscribeRequest,
  parseUnsubscribeRequest,
} from "../contract";

const NOW = new Date("2026-12-19T08:00:00.000Z");
const TAG = "A".repeat(43);
const KEY = "B".repeat(43);
const P256DH = "B".repeat(87);
const AUTH = "C".repeat(22);

function notice(offsetMs: number, items: unknown[] = [validItem()]) {
  const fireAtMs = NOW.getTime() + offsetMs;
  return { key: `t${fireAtMs}`, fireAtMs, items };
}

function validItem() {
  return { kind: "short-ready", refId: "claude-abc", accountId: "claude-abc", providerId: "claude" };
}

describe("isAllowedPushEndpoint", () => {
  it.each([
    "https://web.push.apple.com/QGuQyavXut",
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ])("accepts known push services: %s", (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(true);
  });

  it.each([
    "http://web.push.apple.com/x",
    "https://evil.example.com/x",
    "https://fcm.googleapis.com.evil.com/x",
    "https://user:pw@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "not a url",
    42,
  ])("rejects unsafe endpoints: %s", (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(false);
  });
});

describe("parseSubscribeRequest", () => {
  const body = {
    roomTag: TAG,
    pushRoomKey: KEY,
    locale: "id",
    subscription: { endpoint: "https://web.push.apple.com/abc", keys: { p256dh: P256DH, auth: AUTH } },
  };

  it("accepts a valid body", () => {
    expect(parseSubscribeRequest(body)).toEqual(body);
  });

  it("rejects bad locale, room tag, or keys", () => {
    expect(parseSubscribeRequest({ ...body, locale: "fr" })).toBeNull();
    expect(parseSubscribeRequest({ ...body, roomTag: "short" })).toBeNull();
    expect(
      parseSubscribeRequest({ ...body, subscription: { ...body.subscription, keys: { p256dh: "x", auth: AUTH } } }),
    ).toBeNull();
  });
});

describe("parseUnsubscribeRequest", () => {
  it("validates id and token shape", () => {
    expect(parseUnsubscribeRequest({ subId: "sub_abc", subToken: "t".repeat(43) })).not.toBeNull();
    expect(parseUnsubscribeRequest({ subId: "sub abc", subToken: "t".repeat(43) })).toBeNull();
    expect(parseUnsubscribeRequest({ subId: "sub_abc", subToken: "short" })).toBeNull();
  });
});

describe("parseScheduleRequest", () => {
  const base = { roomTag: TAG, pushRoomKey: KEY, stateUpdatedAtMs: NOW.getTime() };

  it("drops past notices and sorts the rest", () => {
    const parsed = parseScheduleRequest(
      { ...base, notices: [notice(2 * 3600_000), notice(-60_000), notice(3600_000)] },
      NOW,
    );
    expect(parsed?.notices.map((n) => n.fireAtMs - NOW.getTime())).toEqual([3600_000, 2 * 3600_000]);
  });

  it("rejects unknown kinds, too-far notices, and duplicate keys", () => {
    expect(
      parseScheduleRequest({ ...base, notices: [notice(3600_000, [{ ...validItem(), kind: "evil" }])] }, NOW),
    ).toBeNull();
    expect(parseScheduleRequest({ ...base, notices: [{ ...notice(1000), key: notice(2000).key }] }, NOW)).toBeNull();
    expect(parseScheduleRequest({ ...base, notices: [notice(40 * 24 * 3600_000)] }, NOW)).toBeNull();
    expect(parseScheduleRequest({ ...base, notices: [notice(3600_000), notice(3600_000)] }, NOW)).toBeNull();
  });

  it("accepts global items with null account and provider", () => {
    const item = { kind: "global-ready", refId: "global-1", accountId: null, providerId: null };
    expect(parseScheduleRequest({ ...base, notices: [notice(3600_000, [item])] }, NOW)).not.toBeNull();
  });

  it("rejects too many items in one notice", () => {
    const items = Array.from({ length: 9 }, validItem);
    expect(parseScheduleRequest({ ...base, notices: [notice(3600_000, items)] }, NOW)).toBeNull();
  });
});

describe("parseDeliverMessage", () => {
  it("requires room tag, notice key, and positive version", () => {
    expect(parseDeliverMessage({ roomTag: TAG, key: "t1766131200000", version: 3 })).not.toBeNull();
    expect(parseDeliverMessage({ roomTag: TAG, key: "t1766131200000", version: 0 })).toBeNull();
    expect(parseDeliverMessage({ roomTag: TAG, key: "x", version: 1 })).toBeNull();
  });
});
