import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let cachedServicesPromise: Promise<FirebaseServices> | null = null;

function readFirebaseConfig(): FirebaseWebConfig | null {
  // Static property access is required so Next.js inlines NEXT_PUBLIC_* values at build time.
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "";
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "";
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "";

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return { apiKey, authDomain, projectId, appId };
}

/**
 * Returns `true` when all required public Firebase Web SDK environment variables are present.
 * When `false`, the app gracefully stays in local-only mode without failing.
 */
export function isFirebaseSyncConfigured(): boolean {
  return readFirebaseConfig() !== null;
}

/**
 * Lazily imports and initializes Firebase App, Anonymous Auth, and Cloud Firestore.
 * Ensures an anonymous auth session is active before returning so Firestore Security Rules
 * (`request.auth != null`) succeed without requiring any user login screen.
 */
export async function getFirebaseServices(): Promise<FirebaseServices> {
  const config = readFirebaseConfig();
  if (!config) {
    throw new Error("Firebase Live Sync is not configured in this environment.");
  }

  if (!cachedServicesPromise) {
    cachedServicesPromise = (async () => {
      const [{ getApp, getApps, initializeApp }, authSdk, { getFirestore }] =
        await Promise.all([
          import("firebase/app"),
          import("firebase/auth"),
          import("firebase/firestore"),
        ]);

      const app = getApps().length > 0 ? getApp() : initializeApp(config);
      // Anonymous sign-in needs no popup or redirect iframe under the site's CSP.
      const auth = authSdk.initializeAuth(app, {
        persistence: [
          authSdk.indexedDBLocalPersistence,
          authSdk.browserLocalPersistence,
          authSdk.browserSessionPersistence,
        ],
      });
      // Wait for persisted IndexedDB auth state before deciding whether a new
      // anonymous sign-in is needed, avoiding redundant sessions on every reload.
      await auth.authStateReady();
      if (!auth.currentUser) {
        await authSdk.signInAnonymously(auth);
      }
      const db = getFirestore(app);
      return { app, auth, db };
    })().catch((error) => {
      cachedServicesPromise = null;
      throw error;
    });
  }

  const services = await cachedServicesPromise;
  if (!services.auth.currentUser) {
    const { signInAnonymously } = await import("firebase/auth");
    await signInAnonymously(services.auth);
  }
  return services;
}
