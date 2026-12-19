import { parseScheduleRequest } from "@/lib/push/contract";
import { jsonResponse, logPushRouteError, readJsonBody } from "@/lib/push/server/http";
import { getCallerRateLimitKey, limitPushRequests } from "@/lib/push/server/request-limit";
import { getPushRuntime, pushUnavailableResponse } from "@/lib/push/server/runtime";
import { uploadRoomSchedule } from "@/lib/push/server/schedule-service";

/** Replaces the room's upcoming notification schedule computed by a device. */
export async function PUT(request: Request): Promise<Response> {
  const runtime = getPushRuntime();
  if (!runtime) return pushUnavailableResponse();
  const limited = limitPushRequests("PUT", Date.now(), getCallerRateLimitKey(request));
  if (limited) return limited;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const now = new Date();
  const input = parseScheduleRequest(body.json, now);
  if (!input) return jsonResponse(400, { error: "invalid_request" });

  try {
    const result = await uploadRoomSchedule(
      { repo: runtime.repo, scheduler: runtime.scheduler },
      input,
      now.getTime(),
    );
    const response = jsonResponse(result.status, result.body);
    if (result.status === 429) response.headers.set("Retry-After", String(60 - now.getSeconds()));
    return response;
  } catch (error) {
    logPushRouteError("schedule:PUT", error);
    return jsonResponse(500, { error: "schedule_failed" });
  }
}
