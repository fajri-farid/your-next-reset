import { jsonResponse } from "./http";

// Per-instance burst protection only. Distributed quotas belong at the hosting edge.
const limits = { POST: 30, PUT: 120, DELETE: 60 } as const;
const counters = new Map<string, { minute: number; count: number }>();

/** Bound Firestore work on public routes without collecting device or network identifiers. */
export function limitPushRequests(method: keyof typeof limits, nowMs = Date.now()) {
  const minute = Math.floor(nowMs / 60_000);
  const previous = counters.get(method);
  const count = previous?.minute === minute ? previous.count + 1 : 1;
  counters.set(method, { minute, count });
  if (count <= limits[method]) return null;
  const response = jsonResponse(429, { error: "rate_limited" });
  response.headers.set("Retry-After", String(60 - Math.floor(nowMs / 1000) % 60));
  return response;
}
