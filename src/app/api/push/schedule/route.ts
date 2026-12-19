import { limitPushRequests } from "@/lib/push/server/request-limit";
import { parseScheduleRequest } from "@/lib/push/contract";
import { jsonResponse, readJsonBody } from "@/lib/push/server/http";
import { getPushRuntime, pushUnavailableResponse } from "@/lib/push/server/runtime";
import { uploadRoomSchedule } from "@/lib/push/server/schedule-service";

/** Replaces the room's upcoming notification schedule computed by a device. */
export async function PUT(request: Request): Promise<Response> {
  const runtime = getPushRuntime();
  if (!runtime) return pushUnavailableResponse();
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const now = new Date();
  const input = parseScheduleRequest(body.json, now);
  if (!input) return jsonResponse(400, { error: "invalid_request" });
  const limited = limitPushRequests("PUT");
  if (limited) return limited;

  try {
    const result = await uploadRoomSchedule(
      { repo: runtime.repo, scheduler: runtime.scheduler },
      input,
      now.getTime(),
    );
    return jsonResponse(result.status, result.body);
  } catch {
    return jsonResponse(500, { error: "schedule_failed" });
  }
}
