import { MAX_PUSH_BODY_BYTES } from "@/lib/push/contract";

/** JSON response that is never cached by browsers, CDNs, or the framework. */
export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/**
 * Logs an internal push route failure without printing request bodies, tokens,
 * push endpoints, or credentials.
 */
export function logPushRouteError(route: string, error: unknown): void {
  // SDK messages can embed authorization headers, request bodies and URLs.
  const status = error && typeof error === "object" && "status" in error ? error.status : null;
  const detail = typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599
    ? "upstream_http_" + status
    : "internal_error";
  console.error(`[push:${route}] ${detail}`);
}

export type BodyReadResult =
  | { ok: true; raw: string; json: unknown }
  | { ok: false; response: Response };

/**
 * Requires an exact `application/json` media type (ignoring parameters such as charset)
 * so CORS-simple types like `text/plain; x=application/json` cannot slip through.
 */
function isExactJsonContentType(headerValue: string): boolean {
  const mediaType = headerValue.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  return mediaType === "application/json";
}

/**
 * Streams a request body up to `maxBytes` UTF-8 bytes and aborts early if exceeded,
 * preventing chunked bodies without a `Content-Length` header from exhausting memory.
 */
async function readLimitedUtf8Body(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; raw: string } | { ok: false; reason: "too_large" | "read_error" }> {
  if (!request.body) {
    return { ok: true, raw: "" };
  }

  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        void reader.cancel().catch(() => undefined);
        return { ok: false, reason: "too_large" };
      }
      buffer.set(value, totalBytes - value.byteLength);
    }
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    return { ok: true, raw: decoder.decode(buffer.subarray(0, totalBytes)) };
  } catch {
    return { ok: false, reason: "read_error" };
  } finally {
    reader.releaseLock();
  }
}

/**
 * Reads a size-limited JSON request body. Returns the raw text too, because QStash
 * signature verification must run against the exact bytes that were signed.
 */
export async function readJsonBody(
  request: Request,
  options: { requireJsonContentType?: boolean } = {},
): Promise<BodyReadResult> {
  const contentType = request.headers.get("content-type") ?? "";
  if (options.requireJsonContentType !== false && !isExactJsonContentType(contentType)) {
    return { ok: false, response: jsonResponse(415, { error: "unsupported_media_type" }) };
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_PUSH_BODY_BYTES) {
    return { ok: false, response: jsonResponse(413, { error: "payload_too_large" }) };
  }
  const read = await readLimitedUtf8Body(request, MAX_PUSH_BODY_BYTES);
  if (!read.ok) {
    return read.reason === "too_large"
      ? { ok: false, response: jsonResponse(413, { error: "payload_too_large" }) }
      : { ok: false, response: jsonResponse(400, { error: "invalid_json" }) };
  }
  try {
    return { ok: true, raw: read.raw, json: JSON.parse(read.raw) as unknown };
  } catch {
    return { ok: false, response: jsonResponse(400, { error: "invalid_json" }) };
  }
}
