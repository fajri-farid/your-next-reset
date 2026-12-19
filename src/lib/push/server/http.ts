import { MAX_PUSH_BODY_BYTES } from "@/lib/push/contract";

/** JSON response that is never cached by browsers, CDNs, or the framework. */
export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export type BodyReadResult =
  | { ok: true; raw: string; json: unknown }
  | { ok: false; response: Response };

/**
 * Reads a size-limited JSON request body. Returns the raw text too, because QStash
 * signature verification must run against the exact bytes that were signed.
 */
export async function readJsonBody(
  request: Request,
  options: { requireJsonContentType?: boolean } = {},
): Promise<BodyReadResult> {
  const contentType = request.headers.get("content-type") ?? "";
  if (options.requireJsonContentType !== false && !contentType.includes("application/json")) {
    return { ok: false, response: jsonResponse(415, { error: "unsupported_media_type" }) };
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_PUSH_BODY_BYTES) {
    return { ok: false, response: jsonResponse(413, { error: "payload_too_large" }) };
  }
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_PUSH_BODY_BYTES) {
    return { ok: false, response: jsonResponse(413, { error: "payload_too_large" }) };
  }
  try {
    return { ok: true, raw, json: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, response: jsonResponse(400, { error: "invalid_json" }) };
  }
}
