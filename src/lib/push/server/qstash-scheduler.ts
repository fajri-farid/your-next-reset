import { Client, QstashError, QstashDailyRatelimitError, QstashRatelimitError } from "@upstash/qstash";
import "server-only";
import type { PushServerConfig } from "./config";
import { logPushRouteError } from "./http";
import type { PushScheduler } from "./types";

export const DELIVER_PATH = "/api/push/deliver";
/** Two retries cover brief outages without burning the free daily message quota. */
const DELIVERY_RETRIES = 2;
/** QStash `/v2/batch` caps each batch request at 100 messages. */
export const QSTASH_PUBLISH_BATCH_SIZE = 100;
/** Keep cancel batches compact to avoid query-string / URI length limits. */
export const QSTASH_CANCEL_BATCH_SIZE = 50;

function isQuotaError(error: unknown): boolean {
  return error instanceof QstashDailyRatelimitError ||
    error instanceof QstashRatelimitError ||
    (error instanceof QstashError && error.status === 429);
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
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

      const messageIds: Record<string, string> = {};
      for (const batch of chunkArray(notices, QSTASH_PUBLISH_BATCH_SIZE)) {
        try {
          const responses = await client.batchJSON(
            batch.map((notice) => ({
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
          responses.forEach((response, index) => {
            const first = Array.isArray(response) ? response[0] : response;
            if (first && "messageId" in first && first.messageId) {
              messageIds[batch[index].key] = first.messageId;
            }
          });
        } catch (error) {
          if (isQuotaError(error) || Object.keys(messageIds).length > 0) {
            if (!isQuotaError(error)) logPushRouteError("qstash:batch", error);
            // Preserve receipts from earlier batches so callers do not lose track of them.
            return { messageIds, limited: true };
          }
          throw error;
        }
      }

      return { messageIds, limited: Object.keys(messageIds).length !== notices.length };
    },

    async cancel(messageIds) {
      if (!config.schedulingEnabled || messageIds.length === 0) return;
      for (const batch of chunkArray(messageIds, QSTASH_CANCEL_BATCH_SIZE)) {
        await client.messages.cancel(batch);
      }
    },
  };
}
