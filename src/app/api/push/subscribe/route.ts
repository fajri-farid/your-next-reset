import { limitPushRequests } from "@/lib/push/server/request-limit";
import { parseSubscribeRequest, parseUnsubscribeRequest } from "@/lib/push/contract";
import { jsonResponse, readJsonBody } from "@/lib/push/server/http";
import { getPushRuntime, pushUnavailableResponse } from "@/lib/push/server/runtime";
import { subscribeDevice, unsubscribeDevice } from "@/lib/push/server/subscription-service";

/** Registers this device's Web Push subscription in its (sync) room. */
export async function POST(request: Request): Promise<Response> {
  const runtime = getPushRuntime();
  if (!runtime) return pushUnavailableResponse();
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = parseSubscribeRequest(body.json);
  if (!input) return jsonResponse(400, { error: "invalid_request" });
  const limited = limitPushRequests("POST");
  if (limited) return limited;

  try {
    const result = await subscribeDevice(runtime.repo, input, Date.now());
    return jsonResponse(result.status, result.body);
  } catch {
    return jsonResponse(500, { error: "subscribe_failed" });
  }
}

/** Removes this device's subscription when it proves ownership with its token. */
export async function DELETE(request: Request): Promise<Response> {
  const runtime = getPushRuntime();
  if (!runtime) return pushUnavailableResponse();
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = parseUnsubscribeRequest(body.json);
  if (!input) return jsonResponse(400, { error: "invalid_request" });
  const limited = limitPushRequests("DELETE");
  if (limited) return limited;

  try {
    const result = await unsubscribeDevice(runtime.repo, input);
    return jsonResponse(result.status, result.body);
  } catch {
    return jsonResponse(500, { error: "unsubscribe_failed" });
  }
}
