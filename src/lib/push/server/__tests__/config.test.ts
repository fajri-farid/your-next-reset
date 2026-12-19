import { describe, expect, it } from "vitest";
import { isValidVapidSubject, normalizePublicOrigin, parsePushServerConfig } from "../config";

const FULL_ENV = {
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "public-key",
  VAPID_PRIVATE_KEY: "private-key",
  VAPID_SUBJECT: "https://nextreset.app",
  QSTASH_TOKEN: "token",
  QSTASH_CURRENT_SIGNING_KEY: "current",
  QSTASH_NEXT_SIGNING_KEY: "next",
  FIREBASE_ADMIN_PROJECT_ID: "project",
  FIREBASE_ADMIN_CLIENT_EMAIL: "svc@project.iam.gserviceaccount.com",
  FIREBASE_ADMIN_PRIVATE_KEY: "line1\\nline2",
  CRON_SECRET: "0123456789abcdef0123",
  PUSH_PUBLIC_BASE_URL: "https://nextreset.app/",
};

describe("parsePushServerConfig", () => {
  it("returns null when any required variable is missing", () => {
    expect(parsePushServerConfig({})).toBeNull();
    expect(parsePushServerConfig({ ...FULL_ENV, QSTASH_TOKEN: "" })).toBeNull();
  });

  it("parses a complete environment and unescapes the private key", () => {
    const config = parsePushServerConfig(FULL_ENV);
    expect(config?.publicBaseUrl).toBe("https://nextreset.app");
    expect(config?.firebase.privateKey).toBe("line1\nline2");
    expect(config?.schedulingEnabled).toBe(false);
  });

  it("enables scheduling only in production or with an explicit flag", () => {
    expect(parsePushServerConfig({ ...FULL_ENV, VERCEL_ENV: "production" })?.schedulingEnabled).toBe(true);
    expect(parsePushServerConfig({ ...FULL_ENV, VERCEL_ENV: "preview" })?.schedulingEnabled).toBe(false);
    expect(parsePushServerConfig({ ...FULL_ENV, PUSH_ALLOW_NON_PRODUCTION: "1" })?.schedulingEnabled).toBe(true);
  });

  it("falls back to the production hostname and rejects placeholder origins", () => {
    const fallback = { ...FULL_ENV, PUSH_PUBLIC_BASE_URL: "", VERCEL_PROJECT_PRODUCTION_URL: "nextreset.vercel.app" };
    expect(parsePushServerConfig(fallback)?.publicBaseUrl).toBe("https://nextreset.vercel.app");
    const placeholder = { ...FULL_ENV, PUSH_PUBLIC_BASE_URL: "", NEXT_PUBLIC_SITE_URL: "https://yournextreset.example.com" };
    expect(parsePushServerConfig(placeholder)).toBeNull();
  });

  it("rejects weak cron secrets and invalid VAPID subjects", () => {
    expect(parsePushServerConfig({ ...FULL_ENV, CRON_SECRET: "short" })).toBeNull();
    expect(parsePushServerConfig({ ...FULL_ENV, VAPID_SUBJECT: "mailto:me@localhost" })).toBeNull();
  });
});

describe("helpers", () => {
  it("normalizes origins", () => {
    expect(normalizePublicOrigin("http://nextreset.app")).toBeNull();
    expect(normalizePublicOrigin("https://nextreset.app/path")).toBe("https://nextreset.app");
  });

  it("validates VAPID subjects", () => {
    expect(isValidVapidSubject("mailto:hello@nextreset.app")).toBe(true);
    expect(isValidVapidSubject("mailto:x@example.com")).toBe(false);
    expect(isValidVapidSubject("http://nextreset.app")).toBe(false);
  });
});
