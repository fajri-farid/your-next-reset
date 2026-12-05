<div align="center">
  <h1>YourNextReset</h1>
  <p><strong>Pantau jadwal reset kuota AI 5-jam &amp; 7-hari kamu hari ini. Langsung pakai di browser, bisa sinkron ke HP tanpa login.</strong></p>
  <p>
    <a href="#fitur-utama">Fitur Utama</a>
    &nbsp;·&nbsp;
    <a href="#galeri-tampilan">Tampilan</a>
    &nbsp;·&nbsp;
    <a href="./docs/setup-firebase-live-sync.id.md">Setup Live Sync</a>
    &nbsp;·&nbsp;
    <a href="./CHANGELOG.md">Changelog</a>
    &nbsp;·&nbsp;
    <a href="#jalankan-di-komputer-sendiri">Mulai Cepat</a>
    &nbsp;·&nbsp;
    <a href="./LICENSE">Lisensi MIT</a>
  </p>
</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/home-desktop-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/screenshots/home-desktop-light.png" />
    <img src="./docs/screenshots/home-desktop-dark.png" alt="Tampilan YourNextReset menampilkan akun AI, hitung mundur 5-jam dan 7-hari, serta jadwal reset hari ini" width="100%" />
  </picture>
</p>

Kalau sering pakai lebih dari satu akun AI (Claude, ChatGPT, atau Gemini Antigravity), pasti pernah bingung: tadi mulai chat jam berapa, sisa berapa lama lagi sampai limit kebuka, dan hari ini masih keburu berapa sesi sebelum tidur?

**YourNextReset** bantu kamu melihat semua hitung mundur dan jadwal reset hari ini di satu halaman saja. Tidak perlu bikin akun, dan tidak perlu menghubungkan login AI kamu.

---

## Fitur Utama

- **Banyak akun dalam satu layar:** Tambahkan satu atau lebih akun **Claude**, **ChatGPT**, dan **Gemini Antigravity** dengan aturan 5-jam & 7-hari yang bisa diubah kapan saja. Kalau akun sudah 3 atau lebih, otomatis muncul **filter platform** dan tampilan **Daftar ringkas** plus tombol pintas ke **Jadwal Hari Ini**.
- **Status jujur, tidak ada timer palsu:** Langsung kelihatan akun mana yang `READY`, `ACTIVE`, `RESET SOON`, atau `HIT LIMIT`. Begitu waktu habis, status balik ke `READY` menunggu kamu mulai chat lagi, bukan jalan ulang sendiri.
- **Tempel teks reset langsung terbaca (*Smart Paste*):** Mulai timer lewat **Buka & Mulai** atau **Mulai Timer**. Kalau sudah terlanjur chat atau kena limit, buka **Atur Jam** lalu tempel saja teks reset dari aplikasi AI (misalnya `Resets in 2h 15m` atau `Resets Thu 10:00 AM`), pilih waktu mulai cepat, atau atur tanggal **Reset 7-Hari** langsung.
- **Jadwal sesi sampai jam tidur:** Lihat sisa sesi reset yang masih muat sebelum **Batas tidur** kamu. Kalau sesi berikutnya mulai lebih telat, jadwal di bawahnya otomatis ikut bergeser.
- **Live Sync lintas perangkat (opsional, tanpa login):** Buka **Sinkron** di header untuk menyambungkan laptop, HP, dan perangkat lain lewat QR Code atau tautan (`#sync=...`). Data dienkripsi di browser (`AES-256-GCM`) sebelum disinkronkan, plus tersedia **Ekspor** & **Impor** file cadangan offline.
- **Mode Terang/Gelap & Bahasa EN/ID:** Bisa ganti antara Mode Terang (krem hangat) dan Mode Gelap, pilih bahasa **English** atau **Bahasa Indonesia**, plus sisa waktu aktif tampil langsung di judul tab browser.

---

## Galeri Tampilan

### Live Sync & Daftar Ringkas (Banyak Akun)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/live-sync-modal.png" alt="Jendela Live Sync YourNextReset dengan pilihan Mulai di sini, Gabung ruang, dan tombol Ekspor atau Impor cadangan" width="100%" />
      <p align="center"><strong>Live Sync (Tanpa Login)</strong><br /><sub>Pilih <strong>Mulai di sini</strong> untuk membuat ruang terenkripsi &amp; QR HP, atau <strong>Gabung ruang</strong> dari perangkat lain, lengkap dengan Ekspor/Impor.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/compact-view-dark.png" alt="Tampilan Daftar ringkas YourNextReset menampilkan tiga akun AI beserta filter platform dan Jadwal Hari Ini dalam satu layar" width="100%" />
      <p align="center"><strong>Daftar Ringkas &amp; Filter Platform</strong><br /><sub>Saat akun sudah 3+, pindah ke tampilan ringkas untuk memantau semua hitung mundur dan <strong>Jadwal Hari Ini</strong> dalam satu layar.</sub></p>
    </td>
  </tr>
</table>

### Mode Terang & Smart Paste

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/home-desktop-light.png" alt="YourNextReset dalam mode terang bernuansa krem hangat dengan tiga akun aktif dan jadwal harian" width="100%" />
      <p align="center"><strong>Mode Terang</strong><br /><sub>Latar krem hangat dengan filter platform, penanda akun aktif, dan tombol pintas ke jadwal hari ini.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/set-time-smart-paste.png" alt="Jendela Atur Waktu Reset dengan Smart Paste mendeteksi teks Resets in 2h 15m secara otomatis" width="100%" />
      <p align="center"><strong>Atur Jam &amp; Smart Paste</strong><br /><sub>Tempel teks reset dari aplikasi AI, pilih waktu mulai cepat, atau atur jadwal Reset 7-Hari.</sub></p>
    </td>
  </tr>
</table>

### Mode Gelap & Tampilan HP

<table>
  <tr>
    <td width="67%" valign="top">
      <img src="./docs/screenshots/home-desktop-dark.png" alt="YourNextReset dalam mode gelap menampilkan akun ACTIVE, HIT LIMIT, READY, dan jadwal hari ini" width="100%" />
      <p align="center"><strong>Mode Gelap</strong><br /><sub>Status tiap akun langsung kebaca, lengkap dengan tab jadwal per akun dan tombol balik ke atas.</sub></p>
    </td>
    <td width="33%" valign="top">
      <img src="./docs/screenshots/home-mobile.png" alt="Tampilan responsif YourNextReset di layar ponsel dengan tombol Sinkron dan pintasan Jadwal Hari Ini" width="100%" />
      <p align="center"><strong>Tampilan di HP</strong><br /><sub>Layout ringkas dengan pintasan 1-tap ke <strong>Jadwal Hari Ini</strong> tanpa perlu scroll jauh.</sub></p>
    </td>
  </tr>
</table>

<details>
  <summary><strong>Lihat juga halaman Changelog di dalam aplikasi (/changelog)</strong></summary>
  <br />
  <p align="center">
    <img src="./docs/screenshots/changelog.png" alt="Halaman Changelog YourNextReset menampilkan pembaruan v0.1.0 dan v0.0.1" width="92%" />
  </p>
</details>

---

## Mode Lokal vs Live Sync

Kamu bisa memilih cara pakai yang paling cocok — keduanya **tanpa login** dan **tanpa cookie akun AI**:

| Aspek | Mode Lokal *(default)* | Live Sync *(opsional)* |
| --- | --- | --- |
| **Cocok untuk** | Dipakai di satu browser / satu perangkat saja | Pindah-pindah antara **Laptop ↔ HP ↔ PC lain** secara langsung |
| **Setup** | Nol setup, langsung pakai | Klik **Sinkron → Mulai di sini**, lalu scan QR di HP |
| **Tempat data disimpan** | 100% di browser kamu sendiri | Di browser + salinan terenkripsi (`AES-256-GCM`) di Firebase Firestore |
| **Kunci enkripsi** | Tidak perlu | Hanya ada di perangkat kamu (tidak pernah dikirim ke Firebase) |
| **Saat offline** | Tetap jalan normal | Tetap jalan normal, otomatis sinkron begitu koneksi balik |
| **Pindah / backup manual** | Bisa pakai **Ekspor** & **Impor** file cadangan | Bisa pakai **Ekspor** & **Impor** file cadangan |

> **Catatan keamanan:** YourNextReset dibuat secara independen (tidak berafiliasi dengan Anthropic, OpenAI, maupun Google) dan tidak pernah meminta password, cookie sesi, atau API key akun AI kamu.

---

## Jalankan di Komputer Sendiri

**Teknologi:** Next.js (App Router) · React · TypeScript · Tailwind CSS v4 · `lucide-react` · Firebase Firestore *(opsional)* · `uqr` · Vitest

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser.

> **Ingin menyalakan Live Sync lintas perangkat?** Ikuti panduan setup Firebase di [docs/setup-firebase-live-sync.id.md](./docs/setup-firebase-live-sync.id.md) ([English version](./docs/setup-firebase-live-sync.md)). Jika 4 variabel `NEXT_PUBLIC_FIREBASE_*` dikosongkan, aplikasi tetap berjalan normal 100% lokal.

```bash
pnpm typecheck       # Cek tipe TypeScript
pnpm lint            # Cek ESLint
pnpm test            # Jalankan unit test
pnpm security:check  # Cek keamanan repo publik
pnpm build           # Build produksi
```

---

## Open Source

Dibuat oleh [Fajri Farid](https://fajrifarid.com) ([GitHub](https://github.com/fajri-farid) · [LinkedIn](https://www.linkedin.com/in/muhfajrifarid/) · [Instagram](https://www.instagram.com/fajri_farid/)) dengan [lisensi MIT](./LICENSE).

Catatan perubahan tiap versi tersedia di [CHANGELOG.md](./CHANGELOG.md).
