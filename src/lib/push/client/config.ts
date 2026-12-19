/** Static property access lets Next.js inline the public VAPID key at build time. */
const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";

/** Public VAPID application server key (empty when background alerts are not configured). */
export function getVapidPublicKey(): string {
  return VAPID_PUBLIC_KEY;
}

/** `true` when this build ships the public key required for background push alerts. */
export function isPushClientConfigured(): boolean {
  return /^[A-Za-z0-9_-]{80,100}$/.test(VAPID_PUBLIC_KEY);
}
