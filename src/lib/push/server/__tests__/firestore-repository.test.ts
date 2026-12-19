import { afterEach, describe, expect, it, vi } from "vitest";
import type { PushSubscriptionRecord } from "../types";

type DocData = Record<string, unknown>;

function createFakeAdminFirestore() {
  const collections = new Map<string, Map<string, DocData>>();
  const getCol = (name: string) => {
    let map = collections.get(name);
    if (!map) {
      map = new Map<string, DocData>();
      collections.set(name, map);
    }
    return map;
  };

  interface DocRef {
    col: string;
    id: string;
    get: () => Promise<DocSnap>;
    set: (data: DocData) => Promise<void>;
    update: (patch: DocData) => Promise<void>;
    delete: () => Promise<void>;
  }

  interface DocSnap {
    id: string;
    ref: DocRef;
    exists: boolean;
    data: () => DocData | undefined;
    get: (field: string) => unknown;
  }

  const makeDocRef = (col: string, id: string): DocRef => ({
    col,
    id,
    async get() {
      const store = getCol(col);
      const data = store.get(id);
      return {
        id,
        ref: makeDocRef(col, id),
        exists: data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
        get: (field: string) => data?.[field],
      };
    },
    async set(data) {
      getCol(col).set(id, structuredClone(data));
    },
    async update(patch) {
      const store = getCol(col);
      const existing = store.get(id);
      if (!existing) throw new Error("NOT_FOUND");
      store.set(id, { ...existing, ...structuredClone(patch) });
    },
    async delete() {
      getCol(col).delete(id);
    },
  });

  const makeQuery = (
    col: string,
    filters: Array<{ field: string; op: string; value: unknown }> = [],
    maxCount = Infinity,
    sortById = false,
    afterId?: string,
  ) => ({
    where(field: string, op: string, value: unknown) {
      return makeQuery(col, [...filters, { field, op, value }], maxCount, sortById, afterId);
    },
    orderBy() {
      return makeQuery(col, filters, maxCount, true, afterId);
    },
    startAfter(cursor: string) {
      return makeQuery(col, filters, maxCount, sortById, cursor);
    },
    limit(count: number) {
      return makeQuery(col, filters, count, sortById, afterId);
    },
    async get() {
      const docs: DocSnap[] = [];
      let entries = [...getCol(col).entries()];
      if (sortById) {
        entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      }
      if (afterId !== undefined) {
        entries = entries.filter(([id]) => id > afterId);
      }
      for (const [id, data] of entries) {
        const match = filters.every(({ field, op, value }) => {
          const left = data[field];
          const normLeft =
            left && typeof left === "object" && "millis" in left
              ? (left as { millis: number }).millis
              : left;
          const normRight =
            value && typeof value === "object" && "millis" in value
              ? (value as { millis: number }).millis
              : value;
          if (op === "==") return normLeft === normRight;
          if (op === "<") return Number(normLeft) < Number(normRight);
          return false;
        });
        if (!match) continue;
        docs.push({
          id,
          ref: makeDocRef(col, id),
          exists: true,
          data: () => structuredClone(data),
          get: (field: string) => data[field],
        });
        if (docs.length >= maxCount) break;
      }
      return { docs, empty: docs.length === 0, size: docs.length };
    },
  });

  const db = {
    collection(name: string) {
      return {
        doc: (id: string) => makeDocRef(name, id),
        where: (field: string, op: string, value: unknown) =>
          makeQuery(name, [{ field, op, value }]),
        orderBy: () => makeQuery(name, [], Infinity, true),
        limit: (count: number) => makeQuery(name, [], count),
      };
    },
    async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const writes: Array<() => Promise<void>> = [];
      const tx = {
        get: (target: { get: () => Promise<unknown> }) => target.get(),
        set: (ref: DocRef, data: DocData) => {
          writes.push(() => ref.set(data));
        },
        update: (ref: DocRef, patch: DocData) => {
          writes.push(() => ref.update(patch));
        },
        delete: (ref: DocRef) => {
          writes.push(() => ref.delete());
        },
      };
      const result = await fn(tx);
      for (const write of writes) await write();
      return result;
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        delete(ref: DocRef) {
          ops.push(() => ref.delete());
        },
        async commit() {
          for (const op of ops) await op();
        },
      };
    },
  };

  return { db, collections };
}

let activeFake = createFakeAdminFirestore();

vi.mock("server-only", () => ({}));
vi.mock("firebase-admin/app", () => ({
  cert: vi.fn((c: unknown) => c),
  getApps: vi.fn(() => [{ name: "nextreset-push-admin" }]),
  initializeApp: vi.fn(() => ({ name: "nextreset-push-admin" })),
}));
vi.mock("firebase-admin/firestore", () => ({
  FieldPath: {
    documentId: () => "__name__",
  },
  getFirestore: vi.fn(() => activeFake.db),
  Timestamp: {
    fromDate: (d: Date) => ({ millis: d.getTime() }),
  },
}));

import { createFirestorePushRepository } from "../firestore-repository";

function makeSub(
  subId: string,
  roomTag: string,
  endpoint: string,
  lastSeenAtMs = 1000,
): PushSubscriptionRecord {
  return {
    subId,
    roomTag,
    tokenHash: `hash-${subId}`,
    endpoint,
    keys: { p256dh: "p256", auth: "auth" },
    locale: "en",
    createdAtMs: lastSeenAtMs,
    lastSeenAtMs,
  };
}

afterEach(() => {
  activeFake = createFakeAdminFirestore();
  vi.clearAllMocks();
});

describe("createFirestorePushRepository", () => {
  const firebaseConfig = {
    projectId: "proj",
    clientEmail: "svc@proj.iam.gserviceaccount.com",
    privateKey: "test-key",
  };

  it("creates, reads, mutates, and lists push rooms transactionally", async () => {
    const repo = createFirestorePushRepository(firebaseConfig);
    expect(await repo.getRoom("room-1")).toBeNull();

    const created = await repo.getOrCreateRoom("room-1", "auth-1", 1000);
    expect(created.scheduleVersion).toBe(0);
    expect(created.authHash).toBe("auth-1");

    // Existing room is returned intact without overwriting authHash.
    const existing = await repo.getOrCreateRoom("room-1", "auth-other", 2000);
    expect(existing.authHash).toBe("auth-1");

    const updated = await repo.updateRoom("room-1", (r) => ({
      ...r,
      scheduleVersion: r.scheduleVersion + 1,
      updatedAtMs: 3000,
    }));
    expect(updated?.scheduleVersion).toBe(1);

    // Returning null from mutate leaves the document unchanged.
    expect(await repo.updateRoom("room-1", () => null)).toBeNull();
    expect(await repo.updateRoom("missing", (r) => r)).toBeNull();

    const listed = await repo.listRooms(10);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.roomTag).toBe("room-1");

    // Verify deterministic cursor pagination across multiple rooms.
    await repo.getOrCreateRoom("room-3", "auth-3", 1000);
    await repo.getOrCreateRoom("room-2", "auth-2", 1000);
    const page1 = await repo.listRooms(2);
    expect(page1.map((item) => item.roomTag)).toEqual(["room-1", "room-2"]);
    const page2 = await repo.listRooms(2, page1[1]?.roomTag);
    expect(page2.map((item) => item.roomTag)).toEqual(["room-3"]);
  });

  it("deduplicates endpoints, enforces room cap, and updates room timestamp in replaceSubscription", async () => {
    const repo = createFirestorePushRepository(firebaseConfig);

    // Fails when parent room does not exist.
    expect(
      await repo.replaceSubscription(
        makeSub("sub-0", "missing-room", "https://push.test/0", 1000),
        2,
      ),
    ).toBe(false);

    await repo.getOrCreateRoom("room-a", "auth", 1000);
    expect(
      await repo.replaceSubscription(
        makeSub("sub-1", "room-a", "https://push.test/a", 2000),
        2,
      ),
    ).toBe(true);
    expect(
      await repo.replaceSubscription(
        makeSub("sub-2", "room-a", "https://push.test/b", 2500),
        2,
      ),
    ).toBe(true);

    // Third distinct endpoint exceeds cap of 2.
    expect(
      await repo.replaceSubscription(
        makeSub("sub-3", "room-a", "https://push.test/c", 3000),
        2,
      ),
    ).toBe(false);

    // Re-registering an existing endpoint succeeds even at cap and replaces the old subId.
    expect(
      await repo.replaceSubscription(
        makeSub("sub-1-new", "room-a", "https://push.test/a", 4000),
        2,
      ),
    ).toBe(true);
    expect(await repo.getSubscription("sub-1")).toBeNull();
    expect((await repo.getSubscription("sub-1-new"))?.endpoint).toBe("https://push.test/a");
    expect((await repo.getRoom("room-a"))?.updatedAtMs).toBe(4000);
    expect(await repo.listRoomSubscriptions("room-a")).toHaveLength(2);
  });

  it("deletes idle rooms only when old and empty, and prunes stale subs & expired sync rooms", async () => {
    const repo = createFirestorePushRepository(firebaseConfig);
    await repo.getOrCreateRoom("room-idle", "auth", 1000);
    await repo.replaceSubscription(
      makeSub("sub-old", "room-idle", "https://push.test/old", 1000),
      10,
    );

    // Room still has active subscription -> not deleted.
    expect(await repo.deleteIdleRoom("room-idle", 5000)).toBe(false);

    // Touch swallows errors for missing docs and updates existing docs.
    await repo.touchSubscription("missing-sub", 1500);
    await repo.touchSubscription("sub-old", 1500);
    expect((await repo.getSubscription("sub-old"))?.lastSeenAtMs).toBe(1500);

    // Delete stale subscription (< 2000).
    expect(await repo.deleteStaleSubscriptions(2000, 10)).toBe(1);
    expect(await repo.getSubscription("sub-old")).toBeNull();

    // Now room is empty and old -> deleted.
    expect(await repo.deleteIdleRoom("room-idle", 5000)).toBe(true);
    expect(await repo.getRoom("room-idle")).toBeNull();

    // Seed expired and live syncRooms + companion syncRoomAuth docs to test deleteExpiredSyncRooms.
    await activeFake.db.collection("syncRooms").doc("old-sync").set({
      expiresAt: { millis: 1000 },
    });
    await activeFake.db.collection("syncRoomAuth").doc("old-sync").set({
      writeHash: "h1",
      lastIv: "iv1",
      expiresAt: { millis: 1000 },
    });
    await activeFake.db.collection("syncRooms").doc("fresh-sync").set({
      expiresAt: { millis: 9000 },
    });
    await activeFake.db.collection("syncRoomAuth").doc("fresh-sync").set({
      writeHash: "h2",
      lastIv: "iv2",
      expiresAt: { millis: 9000 },
    });
    expect(await repo.deleteExpiredSyncRooms(new Date(5000), 10)).toBe(1);
    expect((await activeFake.db.collection("syncRooms").doc("old-sync").get()).exists).toBe(false);
    expect((await activeFake.db.collection("syncRoomAuth").doc("old-sync").get()).exists).toBe(false);
    expect((await activeFake.db.collection("syncRooms").doc("fresh-sync").get()).exists).toBe(true);
    expect((await activeFake.db.collection("syncRoomAuth").doc("fresh-sync").get()).exists).toBe(true);
  });
});
