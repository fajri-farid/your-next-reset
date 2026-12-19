const REGISTRATION_KEY = "yournextreset.push.registration.v1";

/** This device's server-side push registration, persisted in `localStorage`. */
export interface PushRegistration {
  subId: string;
  subToken: string;
  roomTag: string;
  endpoint: string;
  registeredAtMs: number;
}

/** Loads and validates the stored registration; corrupted values are treated as absent. */
export function loadPushRegistration(): PushRegistration | null {
  try {
    const raw = window.localStorage.getItem(REGISTRATION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    const { subId, subToken, roomTag, endpoint } = record;
    if (
      typeof subId !== "string" ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(subId) ||
      typeof subToken !== "string" ||
      !/^[A-Za-z0-9_-]{32,128}$/.test(subToken) ||
      typeof roomTag !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(roomTag) ||
      typeof endpoint !== "string" ||
      !endpoint.startsWith("https://")
    ) {
      return null;
    }
    return {
      subId, subToken, roomTag, endpoint,
      registeredAtMs: typeof record.registeredAtMs === "number" ? record.registeredAtMs : 0,
    };
  } catch {
    return null;
  }
}

export function savePushRegistration(registration: PushRegistration): void {
  try {
    window.localStorage.setItem(REGISTRATION_KEY, JSON.stringify(registration));
  } catch {
    // Private browsing may block storage; the subscription still works for this session.
  }
}

export function clearPushRegistration(): void {
  try {
    window.localStorage.removeItem(REGISTRATION_KEY);
  } catch {
    // Ignore storage errors in restricted environments.
  }
}
