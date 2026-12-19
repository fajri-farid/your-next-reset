# Setup Notif Saat Aplikasi Ditutup (Web Push)

> [Read in English](./setup-web-push.md)

Secara bawaan, **Notifikasi** di YourNextReset hanya muncul selama tab terbuka. Panduan ini menyalakan **notif latar belakang**: notif reset tetap sampai ke HP atau laptop walau YourNextReset ditutup, termasuk aplikasi Layar Utama di iPhone.

Semua langkah di bawah muat di free tier: **Firebase Spark**, **Upstash QStash Free**, dan **Vercel Hobby**.

## Cara Kerja

1. Saat kamu mengetuk **Notifikasi**, browser membuat push subscription dan mendaftarkannya ke deployment kamu.
2. Setiap kali timer berubah, aplikasi menghitung notif berikutnya di perangkat, lalu hanya mengunggah waktu dan id acaknya.
3. Server menitipkan satu pesan tertunda per notif ke **QStash**. Pada waktunya, QStash memanggil deployment kamu, lalu server mengirim Web Push.
4. Service worker di perangkat menampilkan notif. Nama akun dibaca dari perangkat itu sendiri.

Yang disimpan server: push subscription, waktu notif, jenis notif, dan id akun acak. Server tidak pernah menyimpan nama akun, `secretKey` Live Sync, atau data aplikasi terenkripsi.

Saat **Live Sync** aktif, semua perangkat di ruang yang sama berbagi satu jadwal. Memulai sesi di laptop ikut menjadwalkan notif untuk HP.

---

## 1. Prasyarat

- Project Firebase dengan Cloud Firestore. Kamu bisa memakai project dari [Setup Live Sync dengan Firebase](./setup-firebase-live-sync.id.md).
- Deployment production dengan domain `https://` asli (contoh di bawah memakai Vercel).

---

## 2. Buat VAPID Key

Dari folder project:

```bash
pnpm exec web-push generate-vapid-keys
```

Simpan kedua nilai:

- **Public Key** → `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- **Private Key** → `VAPID_PRIVATE_KEY` (rahasia)

Pilih juga kontak untuk `VAPID_SUBJECT`: URL situs (`https://domainkamu.com`) atau email asli (`mailto:kamu@domainkamu.com`). Apple menolak subject contoh seperti `mailto:me@localhost`.

---

## 3. Tambah Firestore Rules untuk Data Push

Data push hanya dibaca dan ditulis server (Firebase Admin). Aturan lengkap di [`firestore.rules`](../firestore.rules) sudah memblokir semua akses browser ke kedua koleksi ini. Jika kamu memakai rules kustom, tambahkan blok berikut di samping rules `syncRooms`, lalu klik **Publish**:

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

## 4. Buat Service Account Firebase Admin

1. Di Firebase Console, buka **Project settings → Service accounts**.
2. Klik **Generate new private key** dan unduh file JSON-nya.
3. Salin tiga field ke environment variable:
   - `project_id` → `FIREBASE_ADMIN_PROJECT_ID`
   - `client_email` → `FIREBASE_ADMIN_CLIENT_EMAIL`
   - `private_key` → `FIREBASE_ADMIN_PRIVATE_KEY` (biarkan urutan `\n` apa adanya)
4. Hapus file JSON yang diunduh. Jangan pernah di-commit; `.gitignore` dan `pnpm security:check` sudah memblokirnya.

---

## 5. Buat Akun QStash

1. Masuk ke [console.upstash.com](https://console.upstash.com/) dan buka **QStash**.
2. Salin:
   - `QSTASH_TOKEN`
   - `QSTASH_CURRENT_SIGNING_KEY`
   - `QSTASH_NEXT_SIGNING_KEY`
3. Jika console juga menampilkan `QSTASH_URL` untuk region kamu, tambahkan juga sebagai environment variable.

Paket gratis mengizinkan 1.000 pengiriman per hari dan delay paling lama 7 hari. Notif yang lebih jauh otomatis dititipkan oleh job pemeliharaan harian begitu sudah masuk 7 hari ke depan.

---

## 6. Tambah Environment Variable di Vercel

Di **Project Settings → Environment Variables** (Production), tambahkan:

| Variable | Nilai |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public VAPID key |
| `VAPID_PRIVATE_KEY` | Private VAPID key |
| `VAPID_SUBJECT` | `https://domainkamu.com` atau `mailto:kamu@domainkamu.com` |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Dari langkah 5 |
| `QSTASH_URL` | Opsional. URL QStash region dari langkah 5 jika bukan bawaan |
| `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` | Dari langkah 4 |
| `CRON_SECRET` | String acak minimal 16 karakter |
| `PUSH_PUBLIC_BASE_URL` | Opsional. Origin production, misalnya `https://domainkamu.com` |
| `PUSH_CLEANUP_SYNC_ROOMS` | Opsional. Isi `1` agar cron harian ikut menghapus room Live Sync kedaluwarsa |

Lalu redeploy. `vercel.json` sudah berisi satu cron harian (`/api/push/cleanup`); Vercel mengirim `CRON_SECRET` bersamanya secara otomatis.

Catatan:

- Notif hanya dijadwalkan di **Production**. Isi `PUSH_ALLOW_NON_PRODUCTION=1` untuk uji di tempat lain (memakai kuota QStash kamu).
- Jika salah satu variable server kosong, endpoint push menjawab "belum dikonfigurasi" dan aplikasi tetap memakai notif tab terbuka saja.

---

## 7. Uji di iPhone

1. Buka situs kamu di **Safari**, ketuk **Bagikan → Tambah ke Layar Utama**.
2. Buka YourNextReset **dari ikon di Layar Utama**.
3. Ketuk **Notifikasi** dan izinkan notifikasi.
4. Tunggu konfirmasi bahwa notifikasi aktif. Tambahkan global reset 10 menit ke depan, pastikan jadwal masuk QStash, lalu tutup aplikasi dan kunci layar.
5. Notif akan datang 5 menit sebelum reset, lalu sekali lagi saat kuota siap.

Syarat iOS: iOS 16.4 ke atas dan dibuka dari ikon Layar Utama. Mode Fokus bisa menyenyapkan notif; cek **Pengaturan → Fokus**.

---

## Pemakaian Free Tier

- **QStash:** satu pengiriman per notif (notif di menit yang sama digabung). Retry dihitung sebagai pengiriman tambahan.
- **Firestore:** beberapa baca dan tulis per notif, ditambah satu tulis per perubahan jadwal.
- **Vercel:** satu pemanggilan per notif, satu per perubahan jadwal, dan satu per hari untuk pemeliharaan.

## Membersihkan Ruang Live Sync Kedaluwarsa

TTL delete Firestore membutuhkan billing, jadi di Spark Plan gratis dokumen `syncRooms` dan `syncRoomAuth` yang kedaluwarsa bisa tetap tersimpan. Isi `PUSH_CLEANUP_SYNC_ROOMS=1` agar job pemeliharaan harian menghapus maksimal 300 ruang kedaluwarsa (beserta dokumen auth pasangannya) per hari.

## Operasional

Pastikan proxy menimpa header IP klien. Batas berlaku per IP dan per instance. Cron memproses hingga 1.500 room per eksekusi dan menyimpan posisi di `pushMaintenance/daily`. Respons 404 dan 410 menghapus langganan. Untuk 400, 401, atau 403, periksa payload dan konfigurasi VAPID.
