import { randomBytes, createHmac } from "node:crypto";
import { isIP } from "node:net";
import { jsonResponse } from "./http";

/**
 * Per-instance burst protection only. Distributed quotas belong at the hosting edge.
 *
 * Limits are tracked primarily per caller (hashed proxy IP) so one noisy client cannot
 * lock out unrelated users sharing the same server instance, paired with a higher
 * instance-wide cap to bound worst-case Firestore load from distributed bursts.
 */
const PER_CALLER_LIMITS = { POST: 30, PUT: 120, DELETE: 60 } as const;
const INSTANCE_LIMITS = { POST: 300, PUT: 1200, DELETE: 600 } as const;
const MAX_TRACKED_BUCKETS = 2_000;

interface CounterBucket {
  minute: number;
  count: number;
}

const bucketSecret = randomBytes(32);
const callerCounters = new Map<string, CounterBucket>();
const instanceCounters = new Map<string, CounterBucket>();

function readClientIp(request: Request): string {
  // Only trust headers overwritten by the hosting reverse proxy.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",", 1)[0];
  const ip = (forwarded || request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip"))?.trim() ?? "";
  if (!ip.includes("%") && isIP(ip) === 6) return new URL("http://[" + ip + "]").hostname;
  return isIP(ip) === 4 ? ip : "";
}

/**
 * Derives an irreversible, privacy-preserving rate-limit bucket key from proxy headers
 * so raw IP addresses are never stored in memory or logs.
 */
export function getCallerRateLimitKey(request: Request): string {
  const ip = readClientIp(request);
  return ip ? createHmac("sha256", bucketSecret).update(ip).digest("base64url").slice(0, 16) : "anonymous";
}

function pruneCallerCounters(currentMinute: number): void {
  if (callerCounters.size < MAX_TRACKED_BUCKETS) return;
  for (const [key, bucket] of callerCounters) {
    if (bucket.minute !== currentMinute) callerCounters.delete(key);
  }
  while (callerCounters.size >= MAX_TRACKED_BUCKETS) {
    const oldest = callerCounters.keys().next().value;
    if (oldest === undefined) break;
    callerCounters.delete(oldest);
  }
}

function rateLimitedResponse(nowMs: number): Response {
  const response = jsonResponse(429, { error: "rate_limited" });
  response.headers.set("Retry-After", String(60 - (Math.floor(nowMs / 1000) % 60)));
  return response;
}

/** Clears in-memory counters; intended for deterministic test isolation. */
export function resetPushRateLimits(): void {
  callerCounters.clear();
  instanceCounters.clear();
}

/** Bounds Firestore work on public routes with per-caller isolation and an instance ceiling. */
export function limitPushRequests(
  method: keyof typeof PER_CALLER_LIMITS,
  nowMs = Date.now(),
  callerKey = "anonymous",
): Response | null {
  const minute = Math.floor(nowMs / 60_000);
  pruneCallerCounters(minute);

  const callerBucketKey = `${method}:${callerKey}`;
  const prevCaller = callerCounters.get(callerBucketKey);
  const nextCallerCount = prevCaller?.minute === minute ? prevCaller.count + 1 : 1;
  callerCounters.set(callerBucketKey, { minute, count: nextCallerCount });

  // Reject per-caller bursts before touching the shared instance counter so one noisy
  // client cannot exhaust the instance ceiling for other callers.
  if (nextCallerCount > PER_CALLER_LIMITS[method]) {
    return rateLimitedResponse(nowMs);
  }

  const prevInstance = instanceCounters.get(method);
  const nextInstanceCount = prevInstance?.minute === minute ? prevInstance.count + 1 : 1;
  instanceCounters.set(method, { minute, count: nextInstanceCount });

  if (nextInstanceCount > INSTANCE_LIMITS[method]) {
    return rateLimitedResponse(nowMs);
  }

  return null;
}
