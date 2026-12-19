import { parseSubscribeRequest, parseUnsubscribeRequest } from "@/lib/push/contract";
import { jsonResponse, logPushRouteError, readJsonBody } from "@/lib/push/server/http";
import { getCallerRateLimitKey, limitPushRequests } from "@/lib/push/server/request-limit";
import { getPushRuntime, pushUnavailableResponse } from "@/lib/push/server/runtime";
import { subscribeDevice, unsubscribeDevice } from "@/lib/push/server/subscription-service";

/** Registers this device's Web Push subscription in its (sync) room. */
export async function POST(request: Request): Promise<Response> {
  const runtime = getPushRuntime();
  if (!runtime) return pushUnavailableResponse();
  // Enforce burst limits before reading or parsing the body to protect CPU/memory.
  const limited = limitPushRequests("POST", Date.now(), getCallerRateLimitKey(request));
  if (limited) return limited;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = parseSubscribeRequest(body.json);
  if (!input) return jsonResponse(400, { error: "invalid_request" });

  try {
    const result = await subscribeDevice(runtime.repo, input, Date.now());
    return jsonResponse(result.status, result.body);
  } catch (error) {
    logPushRouteError("subscribe:POST", error);
    return jsonResponse(500, { error: "subscribe_failed" });
  }
}

/** Removes this device's subscription when it proves ownership with its token. */
export async function DELETE(request: Request): Promise<Response> {
  const runtime = getPushRuntime();
  if (!runtime) return pushUnavailableResponse();
  const limited = limitPushRequests("DELETE", Date.now(), getCallerRateLimitKey(request));
  if (limited) return limited;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = parseUnsubscribeRequest(body.json);
  if (!input) return jsonResponse(400, { error: "invalid_request" });

  try {
    const result = await unsubscribeDevice(runtime.repo, input);
    return jsonResponse(result.status, result.body);
  } catch (error) {
    logPushRouteError("subscribe:DELETE", error);
    return jsonResponse(500, { error: "unsubscribe_failed" });
  }
}
