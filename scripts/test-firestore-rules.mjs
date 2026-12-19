/** Run against a local Firestore emulator started with this project's firestore.rules. */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { initializeApp, deleteApp } from "firebase/app";
import {
  connectFirestoreEmulator, doc, getDocFromServer, getFirestore, setDoc,
  setLogLevel, terminate, writeBatch,
} from "firebase/firestore";

const app = initializeApp({ projectId: "demo-nextreset" });
const db = getFirestore(app);
connectFirestoreEmulator(db, "127.0.0.1", 18972, { mockUserToken: { sub: "test-user" } });
setLogLevel("silent");
const random = (bytes) => randomBytes(bytes).toString("base64url");
let id = random(16);
let room = doc(db, "syncRooms", id);
let auth = doc(db, "syncRoomAuth", id);
const writeHash = random(32);
const expiry = new Date(Date.now() + 90 * 86400000);
const denied = (promise) => assert.rejects(promise, { code: "permission-denied" });

function save(iv, mode = "full", expiresAt = expiry) {
  const batch = writeBatch(db);
  const payload = {
    iv, expiresAt, updatedAtMs: Date.now(), updatedByDeviceId: "test-device",
    schemaVersion: 1, ciphertext: random(32),
  };
  if (mode !== "auth-only") batch.set(room, payload);
  if (mode === "partial") batch.update(auth, { lastIv: iv });
  else if (mode !== "room-only") {
    const key = mode === "wrong" ? random(32) : writeHash;
    batch.set(auth, { lastIv: iv, expiresAt, writeHash: key, proof: iv + ":" + key });
  }
  return batch.commit();
}

try {
  const iv = random(12);
  await denied(save(iv, "auth-only"));
  await denied(save(iv, "room-only"));
  await save(iv);
  await denied(getDocFromServer(auth));
  await denied(save(iv));
  for (const mode of ["partial", "wrong", "auth-only", "room-only"]) {
    await denied(save(random(12), mode));
  }
  await denied(save(random(12), "full", new Date(Date.now() + 92 * 86400000)));
  await denied(setDoc(room, { writeHash }, { merge: true }));
  assert.equal((await getDocFromServer(room)).data().iv, iv);
  await save(random(12));
  // Seed a legacy document through the local emulator's administrative REST interface.
  id = random(16);
  room = doc(db, "syncRooms", id);
  auth = doc(db, "syncRoomAuth", id);
  const seed = await fetch(
    "http://127.0.0.1:18972/v1/projects/demo-nextreset/databases/(default)/documents/" + room.path,
    {
      method: "PATCH",
      headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
      body: JSON.stringify({ fields: {
        writeHash: { stringValue: writeHash }, iv: { stringValue: random(12) },
      } }),
    },
  );
  assert.equal(seed.ok, true);
  await denied(save(random(12), "wrong"));
  await save(random(12));
  assert.equal("writeHash" in (await getDocFromServer(room)).data(), false);
  console.log("Firestore rules passed");
} finally {
  await terminate(db);
  await deleteApp(app);
}
