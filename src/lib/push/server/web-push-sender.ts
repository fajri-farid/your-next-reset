import "server-only";
import { WebPushError, sendNotification } from "web-push";
import type { PushServerConfig } from "./config";
import type { PushSender } from "./types";

/** Request or VAPID errors can affect every device. Only prune missing endpoints. */
const PERMANENT_FAILURE_STATUSES = new Set([404, 410]);

/**
 * Web Push implementation of `PushSender` using VAPID.
 * Sends with `urgency: high` so iOS does not defer delivery to a later wake-up window.
 */
export function createWebPushSender(config: PushServerConfig["vapid"]): PushSender {
  return {
    async send(subscription, payload, options) {
      try {
        await sendNotification(
          { endpoint: subscription.endpoint, keys: subscription.keys },
          JSON.stringify(payload),
          {
            vapidDetails: {
              subject: config.subject,
              publicKey: config.publicKey,
              privateKey: config.privateKey,
            },
            TTL: options.ttlSeconds,
            urgency: "high",
            topic: options.topic,
            timeout: 10_000,
          },
        );
        return "sent";
      } catch (error) {
        if (error instanceof WebPushError && PERMANENT_FAILURE_STATUSES.has(error.statusCode)) {
          return "gone";
        }
        return "failed";
      }
    },
  };
}
