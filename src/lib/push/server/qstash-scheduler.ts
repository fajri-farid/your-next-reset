import { Client, QstashError, QstashDailyRatelimitError, QstashRatelimitError } from "@upstash/qstash";
import "server-only";
import type { PushServerConfig } from "./config";
import type { PushScheduler } from "./types";

export const DELIVER_PATH = "/api/push/deliver";
/** Two retries cover brief outages without burning the free daily message quota. */
const DELIVERY_RETRIES = 2;

function isQuotaError(error: unknown): boolean {
  return error instanceof QstashDailyRatelimitError ||
    error instanceof QstashRatelimitError ||
    (error instanceof QstashError && error.status === 429);
}

/**
 * QStash implementation of `PushScheduler`: one delayed POST per notice to the deliver endpoint.
 * When scheduling is disabled (non-production), it queues nothing so previews never spend quota.
 */
export function createQStashScheduler(config: PushServerConfig): PushScheduler {
  const client = new Client({
    token: config.qstash.token,
    enableTelemetry: false,
    devMode: false,
  });
  const url = `${config.publicBaseUrl}${DELIVER_PATH}`;

  return {
    async publish({ roomTag, version, notices }) {
      if (!config.schedulingEnabled || notices.length === 0) {
        return { messageIds: {}, limited: false };
      }
      try {
        const responses = await client.batchJSON(
          notices.map((notice) => ({
            url,
            body: { roomTag, key: notice.key, version },
            notBefore: Math.ceil(notice.fireAtMs / 1000),
            // Deduplication ids may not contain ":"; base64url room tags and `t<ms>` keys are safe.
            deduplicationId: `${roomTag}-v${version}-${notice.key}`,
            retries: DELIVERY_RETRIES,
            // Let a crashed invocation's 30-second delivery lease expire first.
            retryDelay: "35000",
          })),
        );
        const messageIds: Record<string, string> = {};
        responses.forEach((response, index) => {
          const first = Array.isArray(response) ? response[0] : response;
          if (first && "messageId" in first && first.messageId) {
            messageIds[notices[index].key] = first.messageId;
          }
        });
        return { messageIds, limited: Object.keys(messageIds).length !== notices.length };
      } catch (error) {
        if (isQuotaError(error)) return { messageIds: {}, limited: true };
        throw error;
      }
    },

    async cancel(messageIds) {
      if (!config.schedulingEnabled || messageIds.length === 0) return;
      await client.messages.cancel([...messageIds]);
    },
  };
}
