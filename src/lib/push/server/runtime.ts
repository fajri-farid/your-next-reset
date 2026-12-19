import "server-only";
import { jsonResponse } from "./http";
import { parsePushServerConfig, type PushServerConfig } from "./config";
import { createFirestorePushRepository } from "./firestore-repository";
import { createQStashScheduler } from "./qstash-scheduler";
import type { PushRepository, PushScheduler, PushSender } from "./types";
import { createWebPushSender } from "./web-push-sender";

export interface PushRuntime {
  config: PushServerConfig;
  repo: PushRepository;
  scheduler: PushScheduler;
  sender: PushSender;
}

let cached: PushRuntime | null = null;

/**
 * Lazily builds the push runtime from environment variables. Returns `null` when push is
 * not configured so route handlers can answer `503` instead of crashing.
 */
export function getPushRuntime(): PushRuntime | null {
  if (cached) return cached;
  const config = parsePushServerConfig(process.env);
  if (!config?.schedulingEnabled) return null;
  try {
    cached = {
      config,
      repo: createFirestorePushRepository(config.firebase),
      scheduler: createQStashScheduler(config),
      sender: createWebPushSender(config.vapid),
    };
    return cached;
  } catch {
    // Invalid credentials must not expose SDK diagnostics to the caller.
    return null;
  }
}

/** Shared `503` answer for deployments without push configuration. */
export function pushUnavailableResponse(): Response {
  return jsonResponse(503, { error: "push_not_configured" });
}
