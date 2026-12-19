# Setting Up Alerts When the App Is Closed (Web Push)

> [Baca dalam Bahasa Indonesia](./setup-web-push.id.md)

By default, **Alerts** in YourNextReset only fire while a tab is open. This guide turns on **background alerts**: a reset notification still reaches your phone or computer when YourNextReset is closed, including iPhone home-screen apps.

Everything below fits in free tiers: **Firebase Spark**, **Upstash QStash Free**, and **Vercel Hobby**.

## How It Works

1. When you tap **Alerts**, the browser creates a push subscription and registers it with your deployment.
2. Every time a timer changes, the app computes the upcoming alerts on the device and uploads only their times and random ids.
3. The server queues one delayed message per alert in **QStash**. At the alert time, QStash calls your deployment, which sends a Web Push message.
4. The service worker on the device shows the notification. Account names are read from the device itself.

What the server stores: push subscriptions, alert times, alert types, and random account ids. It never stores account names, your Live Sync `secretKey`, or the encrypted app state.

With **Live Sync** on, every device in the same room shares one schedule. Starting a session on your laptop schedules alerts for your phone too.

---

## 1. Prerequisites

- A Firebase project with Cloud Firestore. You can reuse the project from [Setting Up Live Sync with Firebase](./setup-firebase-live-sync.md).
- A production deployment with a real `https://` domain (Vercel is assumed below).

---

## 2. Generate VAPID Keys

From the project folder:

```bash
pnpm exec web-push generate-vapid-keys
```

Keep both values:

- **Public Key** → `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- **Private Key** → `VAPID_PRIVATE_KEY` (secret)

Also choose a contact for `VAPID_SUBJECT`: your site URL (`https://yourdomain.com`) or a real email (`mailto:you@yourdomain.com`). Apple rejects placeholder subjects such as `mailto:me@localhost`.

---

## 3. Add Firestore Rules for Push Data

Push data is read and written only by the server (Firebase Admin). The full ruleset in [`firestore.rules`](../firestore.rules) already blocks all browser access to these collections. If you maintain custom rules, add these blocks next to your `syncRooms` rules and click **Publish**:

```javascript
    match /pushRooms/{roomTag} {
      allow read, write: if false;
    }

    match /pushMaintenance/{job} {
      allow read, write: if false;
    }

    match /pushSubscriptions/{subId} {
      allow read, write: if false;
    }
```

---

## 4. Create a Firebase Admin Service Account

1. In Firebase Console, open **Project settings → Service accounts**.
2. Click **Generate new private key** and download the JSON file.
3. Copy three fields into environment variables:
   - `project_id` → `FIREBASE_ADMIN_PROJECT_ID`
   - `client_email` → `FIREBASE_ADMIN_CLIENT_EMAIL`
   - `private_key` → `FIREBASE_ADMIN_PRIVATE_KEY` (keep the `\n` sequences as they are)
4. Delete the downloaded JSON file. Never commit it; `.gitignore` and `pnpm security:check` block it.

---

## 5. Create a QStash Account

1. Sign in at [console.upstash.com](https://console.upstash.com/) and open **QStash**.
2. Copy:
   - `QSTASH_TOKEN`
   - `QSTASH_CURRENT_SIGNING_KEY`
   - `QSTASH_NEXT_SIGNING_KEY`
3. If the console also shows a `QSTASH_URL` for your region, add it as an environment variable too.

The free plan allows 1,000 deliveries per day and delays of up to 7 days. Alerts further out are queued automatically by the daily maintenance job once they are within 7 days.

---

## 6. Add Environment Variables on Vercel

Under **Project Settings → Environment Variables** (Production), add:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public VAPID key |
| `VAPID_PRIVATE_KEY` | Private VAPID key |
| `VAPID_SUBJECT` | `https://yourdomain.com` or `mailto:you@yourdomain.com` |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | From step 5 |
| `QSTASH_URL` | Optional. Regional QStash URL shown in step 5 if not default |
| `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` | From step 4 |
| `CRON_SECRET` | A random string of at least 16 characters |
| `PUSH_PUBLIC_BASE_URL` | Optional. Your production origin, e.g. `https://yourdomain.com` |
| `PUSH_CLEANUP_SYNC_ROOMS` | Optional. Set to `1` to delete expired Live Sync rooms during daily maintenance |

Then redeploy. `vercel.json` already defines one daily cron (`/api/push/cleanup`); Vercel sends `CRON_SECRET` with it automatically.

Notes:

- Alerts are only scheduled in **Production**. Set `PUSH_ALLOW_NON_PRODUCTION=1` to test elsewhere (this uses your QStash quota).
- If any server variable is missing, the push endpoints answer "not configured" and the app keeps in-tab alerts only.

---

## 7. Test It on iPhone

1. Open your site in **Safari**, tap **Share → Add to Home Screen**.
2. Open YourNextReset **from the Home Screen icon**.
3. Tap **Alerts** and allow notifications.
4. Wait for the alert confirmation. Add a global reset 10 minutes ahead, verify the schedule in QStash, then close the app and lock the screen.
5. You should get an alert 5 minutes before the reset and another one when it is ready.

iOS requirements: iOS 16.4 or later, opened from the Home Screen icon. Focus modes can silence alerts; check **Settings → Focus**.

---

## Free Tier Usage

- **QStash:** one delivery per alert (alerts in the same minute are merged). Retries count as extra deliveries.
- **Firestore:** a few reads and writes per alert, plus one write per schedule change.
- **Vercel:** one function call per alert, one per schedule change, and one per day for maintenance.

## Cleaning Up Expired Live Sync Rooms

Firestore TTL deletes require billing, so on the free Spark Plan expired `syncRooms` and `syncRoomAuth` documents may stay. Set `PUSH_CLEANUP_SYNC_ROOMS=1` to let the daily maintenance job delete up to 300 expired rooms (and their companion auth docs) per day.

## Operations

Configure your proxy to overwrite client IP headers. Limits apply per IP and per instance. Cron processes up to 1,500 rooms per run and saves progress in `pushMaintenance/daily`. Only 404 and 410 remove subscriptions. For 400, 401, or 403, check the payload and VAPID configuration.
