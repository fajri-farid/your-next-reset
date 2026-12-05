# Panduan Setup Live Sync dengan Firebase

> [Read in English](./setup-firebase-live-sync.md)

Secara default, **YourNextReset** jalan 100% lokal di browser tanpa perlu backend apa pun.

Kalau kamu ingin menyinkronkan timer secara langsung antar perangkat (**Laptop ↔ HP ↔ PC lain**) tanpa login, kamu bisa menyambungkannya ke proyek **Firebase Cloud Firestore** milikmu sendiri. Paket gratis Firebase (**Spark Plan**) sudah sangat cukup untuk pemakaian pribadi maupun publik skala kecil.

## Bagaimana Data Kamu Dijaga?

Sebelum mulai, ini gambaran singkat cara kerjanya:

- Data kamu dienkripsi langsung di browser (`AES-256-GCM`) sebelum dikirim ke Firestore.
- Kunci enkripsi (`secretKey`) **tidak pernah dikirim ke Firebase** — kunci cuma disimpan di browser perangkat kamu dan berpindah langsung lewat QR Code atau Sync Link (`#sync=...`).
- Firestore hanya menyimpan potongan teks terenkripsi, sehingga isi akun dan jadwal reset kamu tidak bisa dibaca langsung dari database.

---

## 1. Buat Proyek Firebase & Daftarkan Web App

1. Buka [Firebase Console](https://console.firebase.google.com/), lalu klik **Create a project**.
2. Isi nama proyek bebas (misalnya `yournextreset-sync`). Google Analytics boleh dimatikan karena tidak dipakai.
3. Setelah proyek siap, buka **Project Overview** lalu klik ikon **Web (`</>`)** untuk menambahkan aplikasi web.
4. Beri nama bebas (misalnya `yournextreset-web`), klik **Register app**.
5. Salin 4 nilai ini dari potongan `firebaseConfig` yang muncul:
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `appId`

---

## 2. Nyalakan Anonymous Authentication

Anonymous Auth berjalan diam-diam di belakang layar tanpa memunculkan layar login. Tujuannya supaya Firestore bisa menolak akses mentah yang tidak datang dari sesi aplikasi.

1. Di menu kiri Firebase Console, pilih **Build → Authentication**.
2. Klik **Get started**, lalu buka tab **Sign-in method**.
3. Pilih **Anonymous**, nyalakan tombol **Enable**, lalu klik **Save**.

---

## 3. Buat Cloud Firestore & Pasang Security Rules

1. Di menu kiri, pilih **Build → Firestore Database**, lalu klik **Create database**.
2. Pilih lokasi server terdekat (misalnya `asia-southeast2` untuk Jakarta atau `asia-southeast1` untuk Singapura).
3. Pilih **Start in production mode**, lalu klik **Create**.
4. Setelah database jadi, buka tab **Rules**, hapus isi bawaannya, tempel aturan di bawah ini, lalu klik **Publish**:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /syncRooms/{roomId} {
      // Mencegah orang lain mengambil daftar semua room
      allow list: if false;

      // Wajib lewat sesi Anonymous Auth + panjang roomId valid
      allow get: if request.auth != null
        && roomId.size() >= 16
        && roomId.size() <= 64;

      // Buat room baru dengan validasi struktur dan batas ukuran 64 KB
      allow create: if request.auth != null
        && roomId.size() >= 16
        && roomId.size() <= 64
        && isValidRoomPayload(request.resource.data);

      // Update hanya diterima jika writeHash cocok dengan pembuat room
      allow update: if request.auth != null
        && isValidRoomPayload(request.resource.data)
        && request.resource.data.writeHash == resource.data.writeHash;

      // Pembersihan dokumen ditangani otomatis lewat TTL (expiresAt)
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

## 4. Aktifkan Hapus Otomatis (TTL 90 Hari)

Supaya room yang sudah tidak pernah dibuka lagi tidak menumpuk di database:

1. Masih di menu **Firestore Database**, buka tab **Time-to-live (TTL)**.
2. Klik **Create policy**.
3. Isi:
   - **Collection group:** `syncRooms`
   - **Timestamp field:** `expiresAt`
4. Klik **Create**.

Setiap kali ada pembaruan di room, aplikasi otomatis memperpanjang `expiresAt` sampai 90 hari ke depan.

---

## 5. Masukkan Config ke `.env.local` (atau Hosting)

### Di komputer lokal

Salin `.env.example` menjadi `.env.local`, lalu isi 4 nilai yang tadi kamu salin dari langkah 1:

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_FIREBASE_API_KEY=isi-api-key-web-kamu
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=nama-proyek-kamu.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=nama-proyek-kamu
NEXT_PUBLIC_FIREBASE_APP_ID=1:000000000000:web:contoh
```

> File `.env.local` sudah masuk `.gitignore`, jadi tidak akan ikut ter-commit ke Git.

### Di Vercel / platform deploy lainnya

Tambahkan 4 variabel `NEXT_PUBLIC_FIREBASE_*` yang sama di menu **Environment Variables** proyek kamu, lalu redeploy.

---

## 6. Coba Pakai

1. Jalankan aplikasi (`pnpm dev` di lokal, atau buka URL deploy kamu).
2. Klik tombol **Sinkron** di header → pilih **Mulai di sini**.
3. Akan muncul **QR Code** dan tombol **Salin Tautan**.
4. Scan QR dari kamera HP (atau klik **Gabung ruang** lalu tempel tautannya di komputer lain) — selesai, kedua perangkat sekarang langsung sinkron dua arah.

---

## Pengamanan Tambahan untuk Deploy Publik (Opsional)

Kalau kamu men-deploy YourNextReset untuk diakses publik:

- **Batasi domain API key:** Buka [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials), klik *Browser key* buatan Firebase, lalu tambahkan **Website restrictions** khusus untuk domain kamu (misalnya `https://domainkamu.com/*`).
- **Aktifkan App Check:** Di Firebase Console, buka **Build → App Check** (reCAPTCHA v3 / Enterprise) agar hanya website resmi kamu yang bisa mengakses Firestore.
- **Biarkan di Spark Plan:** Selama masih di paket gratis Spark, kuota otomatis berhenti jika limit harian tercapai tanpa ada tagihan mendadak.
