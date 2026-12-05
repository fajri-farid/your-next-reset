# Setting Up Live Sync with Firebase

> [Baca dalam Bahasa Indonesia](./setup-firebase-live-sync.id.md)

By default, **YourNextReset** runs 100% locally in your browser with no backend required.

If you want your timers to stay synced live across devices (**Laptop ↔ Phone ↔ another computer**) without adding a login screen, you can connect it to your own **Firebase Cloud Firestore** project. The free **Spark Plan** is more than enough for personal use or small public deployments.

## How Your Data Stays Private

Before setting it up, here is what actually happens under the hood:

- Your state is encrypted in the browser (`AES-256-GCM`) before it leaves your device.
- The encryption key (`secretKey`) **never goes to Firebase** — it lives only in your paired browsers and moves directly between your devices via the QR Code or Sync Link (`#sync=...`).
- Firestore only stores encrypted blobs, so your account names and reset times are never readable in plaintext in the database.

---

## 1. Create a Firebase Project & Web App

1. Open the [Firebase Console](https://console.firebase.google.com/) and click **Create a project**.
2. Pick any project name (for example `yournextreset-sync`). You can turn off Google Analytics since it is not needed.
3. On **Project Overview**, click the **Web (`</>`)** icon to register a web app.
4. Give it a nickname (for example `yournextreset-web`) and click **Register app**.
5. Copy these 4 values from the generated `firebaseConfig`:
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `appId`

---

## 2. Enable Anonymous Authentication

Anonymous Auth runs silently in the background with no login prompt. It lets Firestore Security Rules reject raw requests that do not come from an authenticated app session.

1. In the left sidebar, go to **Build → Authentication**.
2. Click **Get started**, then open the **Sign-in method** tab.
3. Select **Anonymous**, toggle **Enable**, and click **Save**.

---

## 3. Create Cloud Firestore & Publish Security Rules

1. In the left sidebar, go to **Build → Firestore Database** and click **Create database**.
2. Choose the region closest to you (for example `asia-southeast1` or `us-central1`).
3. Choose **Start in production mode** and click **Create**.
4. Open the **Rules** tab, replace the default rules with the block below, and click **Publish**:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /syncRooms/{roomId} {
      // Prevent listing or scraping all rooms
      allow list: if false;

      // Require an Anonymous Auth session and a valid roomId length
      allow get: if request.auth != null
        && roomId.size() >= 16
        && roomId.size() <= 64;

      // Create a room with strict schema checks and a 64 KB size cap
      allow create: if request.auth != null
        && roomId.size() >= 16
        && roomId.size() <= 64
        && isValidRoomPayload(request.resource.data);

      // Only accept updates carrying the matching writeHash
      allow update: if request.auth != null
        && isValidRoomPayload(request.resource.data)
        && request.resource.data.writeHash == resource.data.writeHash;

      // Cleanup is handled automatically by Firestore TTL (expiresAt)
      allow delete: if false;
    }

    function isValidRoomPayload(data) {
      return data.keys().hasOnly([
          'schemaVersion',
          'ciphertext',
          'iv',
          'writeHash',
          'updatedAtMs',
          'updatedByDeviceId',
          'expiresAt'
        ])
        && data.schemaVersion == 1
        && data.ciphertext is string
        && data.ciphertext.size() > 0
        && data.ciphertext.size() <= 65536
        && data.iv is string
        && data.iv.size() >= 12
        && data.iv.size() <= 32
        && data.writeHash is string
        && data.writeHash.size() >= 32
        && data.writeHash.size() <= 128
        && data.updatedAtMs is int
        && data.updatedByDeviceId is string
        && data.updatedByDeviceId.size() >= 8
        && data.updatedByDeviceId.size() <= 64
        && data.expiresAt is timestamp
        && data.expiresAt > request.time;
    }
  }
}
```

---

## 4. Enable Automatic Cleanup (90-Day TTL)

So abandoned rooms do not pile up in Firestore:

1. Inside **Firestore Database**, open the **Time-to-live (TTL)** tab.
2. Click **Create policy**.
3. Fill in:
   - **Collection group:** `syncRooms`
   - **Timestamp field:** `expiresAt`
4. Click **Create**.

Every time a paired device writes an update, the app automatically extends `expiresAt` by another 90 days.

---

## 5. Add the Config to `.env.local` (or Your Host)

### Running locally

Copy `.env.example` to `.env.local` and fill in the 4 values from step 1:

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_FIREBASE_API_KEY=your-firebase-web-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_APP_ID=1:000000000000:web:example
```

> `.env.local` is already listed in `.gitignore`, so it will never be committed to Git.

### Deploying on Vercel (or another host)

Add the same 4 `NEXT_PUBLIC_FIREBASE_*` variables under your project's **Environment Variables** settings, then redeploy.

---

## 6. Test It Out

1. Start the app (`pnpm dev` locally, or open your deployed site).
2. Click **Sync** in the header → **Start here**.
3. You will see a **QR Code** and a **Copy Link** button.
4. Scan the QR code with your phone camera (or pick **Join a room** and paste the link on another computer) — both devices are now synced live two-way.

---

## Extra Hardening for Public Deployments (Optional)

If you host YourNextReset publicly:

- **Restrict your browser API key:** In [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials), open the Firebase browser key and add **Website restrictions** for your production domain (for example `https://yourdomain.com/*`).
- **Turn on App Check:** In Firebase Console, go to **Build → App Check** (reCAPTCHA v3 / Enterprise) so only your site can talk to Firestore.
- **Stay on the Spark Plan:** On the free Spark Plan, daily quotas cap automatically with zero risk of surprise charges.
