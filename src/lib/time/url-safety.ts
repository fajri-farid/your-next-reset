/**
 * Validates and normalizes user-provided quick-launch URLs.
 *
 * Security policy: only `https://` URLs with a valid hostname and length <= 2048
 * are allowed; `javascript:`, `data:`, `http:`, and malformed inputs return `null`.
 */
export function sanitizeLauncherUrl(
  rawUrl: string | null | undefined,
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
