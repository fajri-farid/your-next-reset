import { safeEqual } from "@/lib/push/server/hash";
import { jsonResponse, logPushRouteError } from "@/lib/push/server/http";
import { runDailyMaintenance } from "@/lib/push/server/maintenance-service";
import { getPushRuntime, pushUnavailableResponse } from "@/lib/push/server/runtime";

/**
 * Daily maintenance invoked by the hosting cron with `Authorization: Bearer <CRON_SECRET>`.
 * Publishes notices entering the 7-day delay window and prunes old push data.
 */
export async function GET(request: Request): Promise<Response> {
  const runtime = getPushRuntime();
  if (!runtime) return pushUnavailableResponse();

  const authorization = request.headers.get("authorization") ?? "";
  if (!safeEqual(authorization, `Bearer ${runtime.config.cronSecret}`)) {
    return jsonResponse(401, { error: "unauthorized" });
  }

  try {
    const summary = await runDailyMaintenance(
      {
        repo: runtime.repo,
        scheduler: runtime.scheduler,
        cleanupSyncRooms: runtime.config.cleanupSyncRooms,
      },
      Date.now(),
    );
    return jsonResponse(200, summary);
  } catch (error) {
    logPushRouteError("cleanup:GET", error);
    return jsonResponse(500, { error: "maintenance_failed" });
  }
}
