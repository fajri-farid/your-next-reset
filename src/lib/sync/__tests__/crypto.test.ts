import { describe, expect, it } from "vitest";
import { createDefaultAppState } from "@/lib/storage/validator";
import {
  base64UrlToBytes,
  computeWriteHash,
  decryptStatePayload,
  encryptStatePayload,
  generateSyncCredentials,
} from "../crypto";

describe("sync E2EE crypto", () => {
  it("generates high-entropy 128-bit roomId and 256-bit secretKey", () => {
    const a = generateSyncCredentials();
    const b = generateSyncCredentials();

    expect(a.roomId).not.toBe(b.roomId);
    expect(a.secretKey).not.toBe(b.secretKey);
    expect(base64UrlToBytes(a.roomId)?.byteLength).toBe(16);
    expect(base64UrlToBytes(a.secretKey)?.byteLength).toBe(32);
  });

  it("encrypts and decrypts AppStateV1 round-trip with fresh IV per write", async () => {
    const creds = generateSyncCredentials();
    const state = createDefaultAppState(new Date("2026-12-05T10:00:00.000Z"));
    state.selectedAccountId = "acc_claude_1";
    state.accounts.push({
      id: "acc_claude_1",
      provider: "claude",
      label: "Claude Work",
      launcherUrl: "https://claude.ai/",
      shortRule: {
        durationMinutes: 300,
        triggerMode: "triggered",
        rounding: "floor-hour",
      },
      weeklyRule: {
        enabled: true,
        durationDays: 7,
        triggerMode: "triggered",
      },
      state: {
        short: {
          startedAt: "2026-12-05T08:00:00.000Z",
          resetsAt: "2026-12-05T13:00:00.000Z",
          hitLimitAt: null,
          plannedStartAt: null,
          todayCompletedSlots: [],
        },
        weekly: {
          startedAt: null,
          resetsAt: null,
          hitLimitAt: null,
        },
      },
      workMode: "relay",
      poolName: null,
      createdAt: "2026-12-05T08:00:00.000Z",
    });

    const first = await encryptStatePayload(state, creds.secretKey);
    const second = await encryptStatePayload(state, creds.secretKey);

    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toBe(second.ciphertext);

    const decrypted = await decryptStatePayload(
      first.ciphertext,
      first.iv,
      creds.secretKey,
    );
    expect(decrypted).toEqual(state);
  });

  it("rejects wrong secretKey or tampered ciphertext", async () => {
    const credsA = generateSyncCredentials();
    const credsB = generateSyncCredentials();
    const state = createDefaultAppState(new Date("2026-12-05T10:00:00.000Z"));

    const encrypted = await encryptStatePayload(state, credsA.secretKey);

    const wrongKey = await decryptStatePayload(
      encrypted.ciphertext,
      encrypted.iv,
      credsB.secretKey,
    );
    expect(wrongKey).toBeNull();

    const tamperedCipher = `${encrypted.ciphertext.slice(0, -4)}AAAA`;
    const tampered = await decryptStatePayload(
      tamperedCipher,
      encrypted.iv,
      credsA.secretKey,
    );
    expect(tampered).toBeNull();
  });

  it("computes deterministic one-way writeHash distinct from secretKey", async () => {
    const creds = generateSyncCredentials();
    const h1 = await computeWriteHash(creds.secretKey);
    const h2 = await computeWriteHash(creds.secretKey);

    expect(h1).toBe(h2);
    expect(h1).not.toBe(creds.secretKey);
    expect(h1.length).toBeGreaterThanOrEqual(32);
  });

  it("sanitizes unsafe launcher URLs after decryption", async () => {
    const creds = generateSyncCredentials();
    const state = createDefaultAppState(new Date("2026-12-05T10:00:00.000Z"));
    state.accounts.push({
      id: "acc_bad_url",
      provider: "chatgpt",
      label: "ChatGPT",
      launcherUrl: "javascript:alert(1)",
      shortRule: {
        durationMinutes: 300,
        triggerMode: "triggered",
        rounding: "exact",
      },
      weeklyRule: {
        enabled: false,
        durationDays: 7,
        triggerMode: "triggered",
      },
      state: {
        short: {
          startedAt: null,
          resetsAt: null,
          hitLimitAt: null,
          plannedStartAt: null,
          todayCompletedSlots: [],
        },
        weekly: {
          startedAt: null,
          resetsAt: null,
          hitLimitAt: null,
        },
      },
      createdAt: "2026-12-05T08:00:00.000Z",
    });

    const encrypted = await encryptStatePayload(state, creds.secretKey);
    const decrypted = await decryptStatePayload(
      encrypted.ciphertext,
      encrypted.iv,
      creds.secretKey,
    );

    expect(decrypted?.accounts[0]?.launcherUrl).toBeNull();
  });
});
