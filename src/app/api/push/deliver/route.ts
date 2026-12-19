import { Receiver } from "@upstash/qstash";
import { parseDeliverMessage } from "@/lib/push/contract";
import { deliverRoomNotice } from "@/lib/push/server/deliver-service";
import { jsonResponse, logPushRouteError, readJsonBody } from "@/lib/push/server/http";
import { DELIVER_PATH } from "@/lib/push/server/qstash-scheduler";
import { getPushRuntime, pushUnavailableResponse } from "@/lib/push/server/runtime";

/**
 * Called by QStash at a notice's fire time. The signature is verified against the exact
 * published URL before anything is read, so outside callers cannot trigger notifications.
 */
export async function POST(request: Request): Promise<Response> {
  const runtime = getPushRuntime();
  if (!runtime) return pushUnavailableResponse();

  const signature = request.headers.get("upstash-signature");
  if (!signature) return jsonResponse(401, { error: "missing_signature" });
  const body = await readJsonBody(request, { requireJsonContentType: false });
  if (!body.ok) return body.response;

  const receiver = new Receiver({
    currentSigningKey: runtime.config.qstash.currentSigningKey,
    nextSigningKey: runtime.config.qstash.nextSigningKey,
    devMode: false,
  });
  const upstashRegion = request.headers.get("upstash-region")?.trim();
  try {
    await receiver.verify({
      signature,
      body: body.raw,
      url: `${runtime.config.publicBaseUrl}${DELIVER_PATH}`,
      clockTolerance: 5,
      ...(upstashRegion ? { upstashRegion } : {}),
    });
  } catch {
    return jsonResponse(401, { error: "invalid_signature" });
  }

  const message = parseDeliverMessage(body.json);
  // A signed but malformed message will never become valid; acknowledge to stop retries.
  if (!message) return jsonResponse(200, { outcome: "ignored" });

  try {
    const result = await deliverRoomNotice(
      { repo: runtime.repo, sender: runtime.sender },
      message,
      Date.now(),
    );
    return jsonResponse(result.status, { outcome: result.outcome });
  } catch (error) {
    logPushRouteError("deliver:POST", error);
    return jsonResponse(500, { error: "deliver_failed" });
  }
}
