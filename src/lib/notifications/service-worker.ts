/** Path of the app service worker; must stay at the origin root so its scope covers `/`. */
export const SERVICE_WORKER_URL = "/sw.js";

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

/**
 * Registers the app service worker once per page load. Returns `null` when service
 * workers are unsupported or registration fails, so callers can fall back gracefully.
 */
export function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve(null);
  }
  if (!registrationPromise) {
    const pending = navigator.serviceWorker
      .register(SERVICE_WORKER_URL, { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .catch(() => {
        // Clear failed registration cache so later user retries can succeed without a reload.
        if (registrationPromise === pending) {
          registrationPromise = null;
        }
        return null;
      });
    registrationPromise = pending;
  }
  return registrationPromise;
}

/**
 * Shows a notification through the service worker. iOS home-screen apps and Chrome on
 * Android only display notifications posted by a service worker; the page-level
 * `Notification` constructor is used only as a desktop fallback.
 */
export async function showAppNotification(
  title: string,
  options: { body?: string; tag?: string },
): Promise<void> {
  const notificationOptions: NotificationOptions = {
    ...options,
    icon: "/icons/nextreset-192.png",
  };
  const registration = await registerAppServiceWorker();
  if (registration) {
    await registration.showNotification(title, notificationOptions).catch(() => undefined);
    return;
  }
  try {
    new window.Notification(title, notificationOptions);
  } catch {
    // Some browsers forbid the constructor entirely; nothing else to fall back to.
  }
}

export type PushSupport = "supported" | "needs-install" | "unsupported";

function isAppleMobile(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports a desktop Mac user agent but has touch points.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function isStandaloneDisplay(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

/**
 * Detects background push capability. On iPhone/iPad, Web Push exists only after the
 * site is added to the Home Screen, so Safari tabs report `needs-install`.
 */
export function detectPushSupport(): PushSupport {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return "unsupported";
  if (isAppleMobile() && !isStandaloneDisplay()) return "needs-install";
  if ("PushManager" in window && "Notification" in window) return "supported";
  return "unsupported";
}
