/**
 * Server-side Web Push configuration parsed from environment variables.
 *
 * Every value is required except the feature flags. When anything is missing or invalid,
 * `parsePushServerConfig` returns `null` and all push endpoints answer `503`, so forks and
 * preview deployments without secrets keep working in local-only mode.
 */
export interface PushServerConfig {
  vapid: { publicKey: string; privateKey: string; subject: string };
  qstash: { token: string; currentSigningKey: string; nextSigningKey: string };
  firebase: { projectId: string; clientEmail: string; privateKey: string };
  cronSecret: string;
  /** Public `https://` origin QStash calls back (no trailing slash). */
  publicBaseUrl: string;
  /** Only production publishes to QStash unless explicitly allowed, to protect the quota. */
  schedulingEnabled: boolean;
  /** Also delete expired Live Sync rooms during daily maintenance (for projects without TTL). */
  cleanupSyncRooms: boolean;
}

type Env = Record<string, string | undefined>;

function read(env: Env, key: string): string {
  return env[key]?.trim() ?? "";
}

function isPlaceholderHost(host: string): boolean {
  return host === "localhost" || host.endsWith(".example.com") || host === "example.com";
}

/** Accepts only real `https://` origins and returns them without a trailing slash. */
export function normalizePublicOrigin(raw: string): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (url.protocol !== "https:" || isPlaceholderHost(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Apple rejects VAPID subjects that are not a real `https:` URL or `mailto:` address. */
export function isValidVapidSubject(subject: string): boolean {
  if (subject.startsWith("mailto:")) {
    const domain = subject.split("@")[1] ?? "";
    return domain.includes(".") && !isPlaceholderHost(domain.toLowerCase());
  }
  return normalizePublicOrigin(subject) !== null && subject.startsWith("https://");
}

/** Parses and validates push configuration; returns `null` when the feature is not configured. */
export function parsePushServerConfig(env: Env): PushServerConfig | null {
  const vapid = {
    publicKey: read(env, "NEXT_PUBLIC_VAPID_PUBLIC_KEY"),
    privateKey: read(env, "VAPID_PRIVATE_KEY"),
    subject: read(env, "VAPID_SUBJECT"),
  };
  const qstash = {
    token: read(env, "QSTASH_TOKEN"),
    currentSigningKey: read(env, "QSTASH_CURRENT_SIGNING_KEY"),
    nextSigningKey: read(env, "QSTASH_NEXT_SIGNING_KEY"),
  };
  const firebase = {
    projectId: read(env, "FIREBASE_ADMIN_PROJECT_ID"),
    clientEmail: read(env, "FIREBASE_ADMIN_CLIENT_EMAIL"),
    // Hosting dashboards store multi-line keys with escaped newlines.
    privateKey: read(env, "FIREBASE_ADMIN_PRIVATE_KEY").replace(/\\n/g, "\n"),
  };
  const cronSecret = read(env, "CRON_SECRET");
  const publicBaseUrl =
    normalizePublicOrigin(read(env, "PUSH_PUBLIC_BASE_URL")) ??
    normalizePublicOrigin(read(env, "NEXT_PUBLIC_SITE_URL")) ??
    normalizePublicOrigin(read(env, "VERCEL_PROJECT_PRODUCTION_URL"));

  const required = [
    ...Object.values(vapid),
    ...Object.values(qstash),
    ...Object.values(firebase),
    cronSecret,
  ];
  if (required.some((value) => !value) || !publicBaseUrl) return null;
  if (!isValidVapidSubject(vapid.subject) || cronSecret.length < 16) return null;

  return {
    vapid,
    qstash,
    firebase,
    cronSecret,
    publicBaseUrl,
    schedulingEnabled:
      read(env, "VERCEL_ENV") === "production" || read(env, "PUSH_ALLOW_NON_PRODUCTION") === "1",
    cleanupSyncRooms: read(env, "PUSH_CLEANUP_SYNC_ROOMS") === "1",
  };
}
