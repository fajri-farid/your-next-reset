<div align="center">
  <h1>YourNextReset</h1>
  <p><strong>Pantau jadwal reset kuota AI 5-jam &amp; 7-hari di satu layar. Langsung pakai di browser, pasang di HP, dan sinkron lintas perangkat tanpa login.</strong></p>
  <p>
    <a href="#fitur-utama">Fitur Utama</a>
    &nbsp;·&nbsp;
    <a href="#galeri-tampilan">Tampilan</a>
    &nbsp;·&nbsp;
    <a href="#mode-lokal-vs-live-sync">Live Sync</a>
    &nbsp;·&nbsp;
    <a href="./docs/setup-firebase-live-sync.id.md">Setup Firebase</a>
    &nbsp;·&nbsp;
    <a href="./CHANGELOG.md">Changelog</a>
    &nbsp;·&nbsp;
    <a href="#jalankan-di-komputer-sendiri">Mulai Cepat</a>
    &nbsp;·&nbsp;
    <a href="./LICENSE">Lisensi MIT</a>
  </p>
</div>

<p align="center">
  <img src="./docs/screenshots/home-desktop-light.png" alt="Tampilan utama YourNextReset dalam Mode Terang menampilkan 4 akun AI (Claude Code, Codex, Antigravity Pro, Claude Personal) lintas status ACTIVE, HIT LIMIT, RESET SOON, dan READY beserta Global Reset, Banked/Voucher, Mode Pocket, dan Jadwal Hari Ini" width="100%" />
</p>

Kalau sehari-hari gonta-ganti beberapa akun dan agen AI (seperti **Claude Code**, **Codex / ChatGPT**, maupun **Gemini Antigravity**), pasti sering bingung: _tadi mulai sesi jam berapa, sisa berapa lama lagi sampai limit terbuka, masih keburu berapa sesi sebelum tidur, atau ada global reset dan voucher yang lebih dekat?_

**YourNextReset** merangkum semua hitung mundur, jadwal sesi hari ini, pengingat reset, hingga mode cepat **Pocket** di satu tempat. Cukup buka di browser. Tidak perlu bikin akun, dan tidak perlu menghubungkan login AI kamu.

---

## Fitur Utama

### Pantau Kuota & Jadwal Harian

- **Banyak akun dalam satu layar:** Kelola satu atau lebih akun **Claude**, **ChatGPT**, dan **Gemini Antigravity** dengan aturan 5-jam & 7-hari yang bebas disesuaikan (durasi, pembulatan jam, mode _tunggu chat berikutnya_ atau _jalan otomatis_, hingga tautan buka cepat `https://`). Saat akun sudah 3 atau lebih, otomatis muncul **filter platform**, tampilan **Daftar ringkas**, dan pintasan 1-klik ke **Jadwal Hari Ini**.
- **Empat status jujur, sisa kuota & saran estafet:** Langsung kelihatan akun mana yang `READY`, `ACTIVE`, `RESET SOON` (kurang dari 30 menit lagi), atau `HIT LIMIT`. Begitu waktu habis, status kembali ke `READY` menunggu kamu mulai chat lagi, bukan jalan ulang sendiri. Kamu juga bisa mencatat **Sisa %** kuota sesi & 7-hari secara terpisah agar strip estafet menyarankan akun berikutnya yang paling siap dipakai.
- **Input cepat & Smart Paste:** Mulai timer lewat **Buka & Mulai** atau **Mulai Timer**. Kalau sudah telanjur chat atau kena limit, buka **Atur Jam** lalu tempel teks reset dari aplikasi AI (misalnya `Resets in 2h 15m`, `Reset jam 16:00`, atau `Resets Thu 10:00 AM`), pilih waktu mulai cepat (`Baru saja`, `15m lalu`, `30m lalu`, `1j lalu`), atau atur tanggal **Reset 7-Hari** langsung.
- **Jadwal sesi sampai Batas tidur:** Lihat berapa sesi reset yang masih muat sebelum **Batas tidur** kamu, lengkap dengan tab per akun dan penanda jeda saat sesi mulai terlambat. Jika sesi berikutnya bergeser, seluruh sisa jadwal hari ini otomatis ikut menyesuaikan.
- **Global Reset & Banked / Voucher Reset:** Catat **Global Reset** sekali saja untuk satu platform atau **Semua akun** (`7h + 5j`, `5j saja`, atau `7h saja`), atau simpan **Banked / Voucher** per akun lewat ikon tiket (**Jam pasti** maupun **Pakai kapan saja** + batas hangus opsional dan tombol **Tandai dipakai**). Kartu otomatis menyorot waktu reset terdekat tanpa menimpa timer normal, lengkap dengan strip **Next Global Reset**, pin khusus di **Jadwal Hari Ini**, tempel teks cepat, dan pembersihan otomatis setelah lewat atau terpakai lebih dari 24 jam.

### Mode Pocket, Pengingat & Lintas Perangkat

- **Mode Pocket (`/pocket`) untuk HP & jendela mini desktop:** Klik **Pocket** di header untuk tampilan ringkas yang ramah jempol, atau klik ikon panah di sebelahnya pada desktop untuk membukanya sebagai jendela mini mengambang di samping layar kerja. Setiap kartu menampilkan status, hitung mundur besar, bilah progres sesi, jam reset, sisa `%`, jadwal 7-hari, dan aksi 1-ketuk (**Mulai Timer**, **Kena Limit**, **Sudah siap**, **Reset timer**, **Atur Jam**), ditambah tombol **Segarkan** aman (khusus ambil terbaru dengan dialog konfirmasi saat ada edit lokal yang belum terkirim) dan **Jaga layar tetap menyala** (ikon cangkir) untuk mode jam meja.
- **Pengingat kalender 1-klik & notifikasi browser:** Klik ikon kalender di kartu akun aktif atau limit untuk menjadwalkan pengingat ke **Google Calendar** atau mengunduh **Apple / Outlook (`.ics`)** agar alarm HP tetap berbunyi meski browser ditutup dan offline. Aktifkan **Notifikasi** di atas daftar akun untuk peringatan otomatis saat kuota kembali `READY` atau memasuki `RESET SOON`. Jika deployment memasang Web Push, notif juga datang saat aplikasi ditutup (5 menit sebelum reset, saat siap, global reset, bonus reset, dan voucher yang akan hangus), termasuk di iPhone setelah ditambahkan ke Layar Utama.
- **Live Sync lintas perangkat (opsional, tanpa login):** Hubungkan laptop, HP, dan perangkat lain lewat **QR Code**, tautan (`#sync=...`), atau **Kode Sync** dari menu **Sinkron**. Data terenkripsi langsung di browser (`AES-256-GCM`), dilengkapi pilihan aman agar data tidak tertimpa saat pertama gabung, tombol manual **Ambil terbaru** & **Kirim data ini**, jam asli **Terakhir dikirim** & **Terakhir sinkron**, serta **Ekspor / Impor** cadangan offline.
- **PWA, Mode Terang/Gelap & Bilingual EN/ID:** Bisa dipasang ke layar utama HP atau desktop sebagai aplikasi (PWA) dengan favicon adaptif mengikuti tema. Bebas ganti antara **Mode Terang** (krem hangat) dan **Mode Gelap**, pilih bahasa **English** atau **Bahasa Indonesia**, plus pantau hitung mundur langsung di judul tab browser.

---

## Galeri Tampilan

### Daftar Ringkas & Mode Pocket (`/pocket`)

<table>
  <tr>
    <td width="68%" valign="top">
      <img src="./docs/screenshots/compact-view-light.png" alt="Tampilan Daftar ringkas YourNextReset dalam Mode Terang menampilkan 4 akun AI, strip Next Global Reset, filter platform, dan Jadwal Hari Ini dalam satu layar" width="100%" />
      <p align="center"><strong>Daftar Ringkas &amp; Filter Platform</strong><br /><sub>Saat memantau 3 akun atau lebih, beralih ke tampilan ringkas untuk melihat semua hitung mundur, badge Banked/Voucher, dan <strong>Jadwal Hari Ini</strong> dalam satu layar.</sub></p>
    </td>
    <td width="32%" valign="top">
      <img src="./docs/screenshots/pocket-mobile-light.png" alt="Mode Pocket (/pocket) di layar HP menampilkan header dengan Segarkan 2-arah, ikon Jaga layar tetap menyala, serta kartu timer ramah jempol dengan bilah progres sesi" width="100%" />
      <p align="center"><strong>Mode Pocket (<code>/pocket</code>)</strong><br /><sub>Tampilan cepat ramah jempol di HP (dan jendela mini desktop) dengan bilah progres, aksi 1-ketuk, <strong>Segarkan</strong> 2-arah, &amp; <strong>Jaga layar tetap menyala</strong>.</sub></p>
    </td>
  </tr>
</table>

### Global Reset & Banked / Voucher Reset

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/global-reset-modal.png" alt="Jendela Jadwal Global Reset menampilkan tab Tersimpan dan Tambah dengan jadwal reset global Claude dan Semua akun" width="100%" />
      <p align="center"><strong>Jadwal Global Reset</strong><br /><sub>Catat reset global 1× untuk satu platform atau <strong>Semua akun</strong> (<code>7h + 5j</code>, <code>5j saja</code>, <code>7h saja</code>), terpisah rapi dalam tab <strong>Tersimpan</strong> &amp; <strong>Tambah</strong>.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/bonus-reset-modal.png" alt="Jendela Banked dan Voucher Reset untuk akun Claude Code (Kerja) menampilkan entri Jam pasti dan Pakai kapan saja dengan tombol Tandai dipakai" width="100%" />
      <p align="center"><strong>Banked &amp; Voucher per Akun</strong><br /><sub>Simpan <strong>Voucher</strong> (Jam pasti) maupun <strong>Banked</strong> (Pakai kapan saja + batas hangus) lengkap dengan tombol <strong>Tandai dipakai</strong> tanpa mengubah timer normal.</sub></p>
    </td>
  </tr>
</table>

### Pengingat Kalender & Smart Paste

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/calendar-reminder.png" alt="Menu pengingat kalender terbuka pada kartu Codex (ChatGPT Plus) menampilkan opsi Google Calendar dan Apple atau Outlook (.ics)" width="100%" />
      <p align="center"><strong>Pengingat 1-Klik &amp; Notifikasi</strong><br /><sub>Tambahkan jadwal reset ke <strong>Google Calendar</strong> atau unduh <strong>Apple / Outlook (<code>.ics</code>)</strong> untuk alarm offline, plus tombol <strong>Notifikasi</strong> di atas daftar akun.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/set-time-smart-paste.png" alt="Jendela Atur Waktu Reset untuk Claude Code (Kerja) dengan Smart Paste mendeteksi teks Resets in 2h 15m secara otomatis" width="100%" />
      <p align="center"><strong>Atur Jam &amp; Smart Paste</strong><br /><sub>Tempel teks reset dari aplikasi AI agar otomatis terbaca, pilih waktu mulai cepat, atau atur tanggal <strong>Reset 7-Hari</strong> langsung.</sub></p>
    </td>
  </tr>
</table>

### Live Sync & Changelog (`/changelog`)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/live-sync-modal.png" alt="Jendela Live Sync YourNextReset dalam Mode Terang dengan pilihan Mulai di sini, Gabung ruang, dan tombol Ekspor atau Impor cadangan offline" width="100%" />
      <p align="center"><strong>Live Sync (Tanpa Login)</strong><br /><sub>Pilih <strong>Mulai di sini</strong> untuk membuat ruang terenkripsi &amp; QR HP, atau <strong>Gabung ruang</strong> dari perangkat lain, lengkap dengan <strong>Ekspor</strong> &amp; <strong>Impor</strong>.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/changelog.png" alt="Halaman Changelog YourNextReset (/changelog) menampilkan riwayat rilis publik dalam Mode Terang" width="100%" />
      <p align="center"><strong>Changelog di Dalam Aplikasi (<code>/changelog</code>)</strong><br /><sub>Catatan pembaruan setiap rilis publik tersedia langsung di dalam aplikasi dalam bahasa <strong>EN</strong> &amp; <strong>ID</strong>.</sub></p>
    </td>
  </tr>
</table>

### Mode Gelap & Tampilan Penuh di HP

<table>
  <tr>
    <td width="66%" valign="top">
      <img src="./docs/screenshots/home-desktop-dark.png" alt="YourNextReset dalam Mode Gelap menampilkan 4 akun lintas status ACTIVE, HIT LIMIT, RESET SOON, READY, Global Reset strip, dan Jadwal Hari Ini" width="100%" />
      <p align="center"><strong>Mode Gelap</strong><br /><sub>Tetap nyaman dipantau di ruang redup. Seluruh status, strip Global Reset, dan <strong>Jadwal Hari Ini</strong> tampil kontras dan tajam.</sub></p>
    </td>
    <td width="34%" valign="top">
      <img src="./docs/screenshots/home-mobile.png" alt="Tampilan penuh YourNextReset di layar HP dalam Mode Terang dengan tombol Pocket, Sinkron, Global Reset, Notifikasi, dan kartu akun aktif" width="100%" />
      <p align="center"><strong>Tampilan Penuh di HP</strong><br /><sub>Layout responsif dengan pintasan 1-ketuk ke <strong>Pocket</strong>, <strong>Global Reset</strong>, dan <strong>Jadwal Hari Ini</strong> tanpa scroll panjang.</sub></p>
    </td>
  </tr>
</table>

---

## Mode Lokal vs Live Sync

Pilih cara pakai yang paling cocok. Keduanya **tanpa login** dan **tanpa cookie akun AI**:

| Aspek                      | Mode Lokal _(default)_                          | Live Sync _(opsional)_                                                                                                                                                                  |
| -------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cocok untuk**            | Dipakai di satu browser / satu perangkat saja   | Pindah-pindah antara **Laptop ↔ HP ↔ PC lain** secara langsung                                                                                                                          |
| **Setup**                  | Nol setup, langsung pakai                       | Klik **Sinkron → Mulai di sini**, lalu scan QR di HP                                                                                                                                    |
| **Tempat data disimpan**   | 100% di browser kamu sendiri                    | Di browser + salinan terenkripsi (`AES-256-GCM`) di Firebase Firestore                                                                                                                  |
| **Kunci enkripsi**         | Tidak perlu                                     | Hanya ada di perangkat kamu (tidak pernah dikirim ke Firebase)                                                                                                                          |
| **Kontrol & status sync**  | Otomatis tersimpan lokal                        | Live otomatis (jeda hemat di background), plus tombol **Ambil terbaru** / **Kirim data ini**, **Segarkan** aman di Pocket, serta jam asli **Terakhir dikirim** & **Terakhir sinkron** |
| **Saat gabung / offline**  | Tetap jalan normal                              | Bebas pilih data ruang atau perangkat saat pertama gabung; tetap jalan offline dan otomatis sinkron begitu koneksi kembali                                                              |
| **Pindah / backup manual** | Bisa pakai **Ekspor** & **Impor** file cadangan | Bisa pakai **Ekspor** & **Impor** file cadangan                                                                                                                                         |

> **Catatan keamanan:** YourNextReset dibuat secara independen (tidak berafiliasi dengan Anthropic, OpenAI, maupun Google) dan tidak pernah meminta password, cookie sesi, atau API key akun AI kamu.

---

## Jalankan di Komputer Sendiri

**Teknologi:** Next.js (App Router) · React · TypeScript · Tailwind CSS v4 · `lucide-react` · Firebase Firestore _(opsional)_ · `uqr` · Vercel Analytics · Vitest

**Prasyarat:** Node.js 20+ dan `pnpm`.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser (mode cepat tersedia di `/pocket` dan catatan rilis di `/changelog`).

> **Ingin menyalakan Live Sync lintas perangkat?** Ikuti panduan setup Firebase di [docs/setup-firebase-live-sync.id.md](./docs/setup-firebase-live-sync.id.md) ([English version](./docs/setup-firebase-live-sync.md)). Jika 4 variabel `NEXT_PUBLIC_FIREBASE_*` dikosongkan, aplikasi tetap berjalan normal 100% lokal.
>
> **Ingin notif tetap datang saat aplikasi ditutup?** Ikuti panduan Web Push di [docs/setup-web-push.id.md](./docs/setup-web-push.id.md) ([English version](./docs/setup-web-push.md)). Tanpa variabel push, **Notifikasi** tetap bekerja selama tab terbuka.

```bash
pnpm ci:local        # Jalankan seluruh pengecekan sekaligus
pnpm security:check  # Cek keamanan repo publik
pnpm typecheck       # Cek tipe TypeScript
pnpm lint            # Cek ESLint
pnpm test            # Jalankan unit test
pnpm build           # Build produksi
```

---

## Open Source

Dibuat oleh [Fajri Farid](https://fajrifarid.com) ([GitHub](https://github.com/fajri-farid) · [LinkedIn](https://www.linkedin.com/in/muhfajrifarid/) · [Instagram](https://www.instagram.com/fajri_farid/)) dengan [lisensi MIT](./LICENSE).

Versi rilis saat ini: **`v0.6.1`**. Catatan perubahan lengkap setiap versi tersedia di [CHANGELOG.md](./CHANGELOG.md).
