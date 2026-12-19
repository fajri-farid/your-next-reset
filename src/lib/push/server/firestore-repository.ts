import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { Timestamp, getFirestore, type Firestore } from "firebase-admin/firestore";
import type { PushServerConfig } from "./config";
import type { PushRepository, PushRoomRecord, PushSubscriptionRecord } from "./types";

const ROOMS = "pushRooms";
const SUBSCRIPTIONS = "pushSubscriptions";
/** Existing Live Sync collection, only touched by the optional expired-room cleanup. */
const SYNC_ROOMS = "syncRooms";
const ADMIN_APP_NAME = "nextreset-push-admin";

function getAdminDb(config: PushServerConfig["firebase"]): Firestore {
  const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);
  const app =
    existing ??
    initializeApp(
      {
        credential: cert({
          projectId: config.projectId,
          clientEmail: config.clientEmail,
          privateKey: config.privateKey,
        }),
        projectId: config.projectId,
      },
      ADMIN_APP_NAME,
    );
  return getFirestore(app);
}

async function deleteQueryBatch(db: Firestore, docs: FirebaseFirestore.QueryDocumentSnapshot[]) {
  if (docs.length === 0) return 0;
  const batch = db.batch();
  for (const doc of docs) batch.delete(doc.ref);
  await batch.commit();
  return docs.length;
}

/**
 * Firestore implementation of `PushRepository` using the Admin SDK. Firestore Security
 * Rules deny all client access to these collections, so only this server code reads them.
 */
export function createFirestorePushRepository(config: PushServerConfig["firebase"]): PushRepository {
  const db = getAdminDb(config);
  const rooms = db.collection(ROOMS);
  const subscriptions = db.collection(SUBSCRIPTIONS);

  return {
    async getRoom(roomTag) {
      const snap = await rooms.doc(roomTag).get();
      return snap.exists ? (snap.data() as PushRoomRecord) : null;
    },

    async getOrCreateRoom(roomTag, authHash, nowMs) {
      const ref = rooms.doc(roomTag);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) return snap.data() as PushRoomRecord;
        const created: PushRoomRecord = {
          authHash,
          scheduleVersion: 0,
          stateUpdatedAtMs: 0,
          fingerprint: "",
          notices: [],
          updatedAtMs: nowMs,
        };
        tx.set(ref, created);
        return created;
      });
    },

    async updateRoom(roomTag, mutate) {
      const ref = rooms.doc(roomTag);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const next = mutate(snap.data() as PushRoomRecord);
        if (!next) return null;
        tx.set(ref, next);
        return next;
      });
    },

    async deleteIdleRoom(roomTag, beforeMs) {
      return db.runTransaction(async (tx) => {
        const room = await tx.get(rooms.doc(roomTag));
        if (!room.exists || room.get("updatedAtMs") >= beforeMs) return false;
        const active = await tx.get(subscriptions.where("roomTag", "==", roomTag).limit(1));
        if (!active.empty) return false;
        tx.delete(room.ref);
        return true;
      });
    },

    async listRooms(limit) {
      const snap = await rooms.limit(limit).get();
      return snap.docs.map((doc) => ({ roomTag: doc.id, room: doc.data() as PushRoomRecord }));
    },

    async listRoomSubscriptions(roomTag) {
      const snap = await subscriptions.where("roomTag", "==", roomTag).limit(50).get();
      return snap.docs.map((doc) => doc.data() as PushSubscriptionRecord);
    },

    async getSubscription(subId) {
      const snap = await subscriptions.doc(subId).get();
      return snap.exists ? (snap.data() as PushSubscriptionRecord) : null;
    },

    async replaceSubscription(record, limit) {
      return db.runTransaction(async (tx) => {
        // Serialize concurrent sign-ups, including the first two in an empty room.
        const room = await tx.get(rooms.doc(record.roomTag));
        if (!room.exists) return false;
        const existing = await tx.get(subscriptions.where("roomTag", "==", record.roomTag));
        const matches = existing.docs.filter((d) => d.get("endpoint") === record.endpoint);
        if (existing.size - matches.length >= limit) return false;
        for (const doc of matches) tx.delete(doc.ref);
        tx.set(subscriptions.doc(record.subId), record);
        tx.update(room.ref, { updatedAtMs: record.createdAtMs });
        return true;
      });
    },

    async deleteSubscription(subId) {
      await subscriptions.doc(subId).delete();
    },

    async touchSubscription(subId, nowMs) {
      await subscriptions.doc(subId).update({ lastSeenAtMs: nowMs }).catch(() => undefined);
    },

    async deleteStaleSubscriptions(beforeMs, limit) {
      const snap = await subscriptions.where("lastSeenAtMs", "<", beforeMs).limit(limit).get();
      return deleteQueryBatch(db, snap.docs);
    },

    async deleteExpiredSyncRooms(before, limit) {
      const snap = await db
        .collection(SYNC_ROOMS)
        .where("expiresAt", "<", Timestamp.fromDate(before))
        .limit(limit)
        .get();
      return deleteQueryBatch(db, snap.docs);
    },
  };
}
