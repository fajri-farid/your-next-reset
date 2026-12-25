<div align="center">
  <h1>YourNextReset</h1>
  <p><strong>Pantau jadwal reset kuota AI 5-jam &amp; 7-hari di satu layar — siap offline, tanpa login.</strong></p>
  <p>
    <a href="#fitur-utama">Fitur</a>
    &nbsp;·&nbsp;
    <a href="#tampilan">Tampilan</a>
    &nbsp;·&nbsp;
    <a href="#lokal-vs-live-sync">Live Sync</a>
    &nbsp;·&nbsp;
    <a href="./docs/setup-firebase-live-sync.id.md">Setup Firebase</a>
    &nbsp;·&nbsp;
    <a href="./docs/setup-web-push.id.md">Setup Web Push</a>
    &nbsp;·&nbsp;
    <a href="./CHANGELOG.md">Changelog</a>
    &nbsp;·&nbsp;
    <a href="#mulai-cepat">Mulai Cepat</a>
    &nbsp;·&nbsp;
    <a href="./LICENSE">MIT</a>
  </p>
</div>

<p align="center">
  <img src="./docs/screenshots/home-desktop-light.png" alt="YourNextReset v1.0.0 dalam Mode Terang menampilkan 4 akun AI lintas status ACTIVE, HIT LIMIT, RESET SOON, dan READY bersama Planner Say Hi, patokan kuota harian, Global Reset, Voucher, dan Jadwal Hari Ini" width="100%" />
</p>

Pakai beberapa akun **Claude**, **ChatGPT**, dan **Gemini Antigravity** sekaligus? **YourNextReset** merangkum sisa waktu reset, patokan kuota harian, jam **Say Hi** sebelum kerja, hingga mode cepat **Pocket** di satu layar. Langsung pakai di browser atau klik **Lihat contoh simulasi** (`/?demo=1`) — tanpa login dan tanpa cookie akun AI.

---

## Fitur Utama

- **Multi-akun & penamaan otomatis:** Kelola banyak akun Claude, ChatGPT, dan Gemini Antigravity; akun kedua otomatis dinamai `Claude 2` / `ChatGPT 2` (bebas diedit), lengkap dengan filter & **Daftar ringkas**.
- **4 status jujur & patokan `%` harian:** `READY`, `ACTIVE`, `RESET SOON` (`<= 30m`), `HIT LIMIT` tanpa auto-loop palsu, lengkap dengan sisa `%`, patokan `≈%/hari` sampai reset mingguan, dan saran estafet.
- **Planner Say Hi:** Hitung jam _Say Hi_ sebelum mulai kerja, tombol 1-klik **Buka & Say Hi**, pengingat Kalender & Web Push, serta strip ringkas di **Pocket**.
- **Smart Paste & Jadwal Hari Ini:** Tempel teks reset (`%`, desimal, zona waktu) untuk mengisi sesi 5j & 7h sekaligus, plus proyeksi sesi sampai **Batas tidur**.
- **Global Reset & Banked / Voucher:** Catat reset global atau voucher per akun — kartu, judul tab browser, dan notifikasi otomatis mengikuti jadwal terdekat.
- **Mode Pocket (`/pocket`) & Offline PWA:** Kartu besar ramah jempol, tetap bisa dibuka saat offline, plus pintasan tekan-lama ikon langsung ke **Open Pocket** atau **Try Interactive Demo**.
- **Live Sync & Notifikasi tanpa login:** Sinkron terenkripsi (`AES-256-GCM`) via QR/tautan, **Ekspor/Impor** JSON, pengingat Kalender (`.ics`), dan Web Push saat aplikasi ditutup.
- **Mode Simulasi 1-Klik, Terang/Gelap, EN/ID:** Jajal 3 contoh akun di `/?demo=1` tanpa mengubah data perangkat.

---

## Tampilan

<table>
  <tr>
    <td width="66%" valign="top">
      <img src="./docs/screenshots/say-hi-planner.png" alt="Planner Say Hi menampilkan jadwal Say Hi per akun lengkap dengan tombol Buka & Say Hi dan Pasang pengingat" width="100%" />
      <p align="center"><strong>Planner Say Hi</strong><br /><sub>Saran jam <em>Say Hi</em> sebelum kerja, mulai 1-klik, &amp; pengingat Kalender.</sub></p>
    </td>
    <td width="34%" valign="top">
      <img src="./docs/screenshots/pocket-mobile-light.png" alt="Mode Pocket (/pocket) di HP menampilkan strip Rencana Say Hi, kartu countdown besar, sisa %, dan Segarkan aman" width="100%" />
      <p align="center"><strong>Mode Pocket (<code>/pocket</code>)</strong><br /><sub>Strip Say Hi, kartu jempol, <strong>Segarkan</strong> aman, &amp; siap offline.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="52%" valign="top">
      <img src="./docs/screenshots/compact-view-light.png" alt="Tampilan Daftar ringkas YourNextReset menampilkan 4 akun, sisa %, Global Reset, dan Jadwal Hari Ini" width="100%" />
      <p align="center"><strong>Daftar Ringkas &amp; Filter</strong><br /><sub>Pantau banyak akun, sisa <code>%</code>, &amp; <strong>Jadwal Hari Ini</strong> dalam satu layar.</sub></p>
    </td>
    <td width="48%" valign="top">
      <img src="./docs/screenshots/set-time-smart-paste.png" alt="Modal Atur Jam dengan Smart Paste mendeteksi jendela 5j dan 7h beserta sisa persen secara bersamaan" width="100%" />
      <p align="center"><strong>Atur Jam &amp; Smart Paste</strong><br /><sub>Tempel teks reset/<code>%</code> dari aplikasi AI — sesi 5j &amp; 7h terdeteksi otomatis.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/global-reset-modal.png" alt="Modal Jadwal Global Reset menampilkan daftar reset global per platform dan semua akun" width="100%" />
      <p align="center"><strong>Global Reset</strong><br /><sub>Catat 1× untuk satu platform atau <strong>Semua akun</strong>.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/bonus-reset-modal.png" alt="Modal Banked dan Voucher Reset per akun dengan tombol Tandai dipakai" width="100%" />
      <p align="center"><strong>Banked &amp; Voucher</strong><br /><sub>Simpan voucher terjadwal atau pakai kapan saja per akun.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/calendar-reminder.png" alt="Popover pengingat kalender menampilkan pilihan Google Calendar dan Apple atau Outlook (.ics)" width="100%" />
      <p align="center"><strong>Pengingat Kalender 1-Klik</strong><br /><sub>Kirim jadwal reset ke <strong>Google Calendar</strong> atau unduh <code>.ics</code>.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/live-sync-modal.png" alt="Modal Live Sync menampilkan opsi Mulai di sini, Gabung ruang, dan Ekspor atau Impor cadangan" width="100%" />
      <p align="center"><strong>Live Sync &amp; Cadangan</strong><br /><sub>Sinkron terenkripsi via QR/tautan plus <strong>Ekspor / Impor</strong> JSON.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="66%" valign="top">
      <img src="./docs/screenshots/home-desktop-dark.png" alt="YourNextReset v1.0.0 dalam Mode Gelap" width="100%" />
      <p align="center"><strong>Mode Gelap</strong><br /><sub>Kontras tajam untuk pantauan di ruang redup.</sub></p>
    </td>
    <td width="34%" valign="top">
      <img src="./docs/screenshots/home-mobile.png" alt="Tampilan penuh YourNextReset v1.0.0 di layar HP" width="100%" />
      <p align="center"><strong>Tampilan HP</strong><br /><sub>Responsif dengan akses cepat ke <strong>Pocket</strong> &amp; <strong>Global Reset</strong>.</sub></p>
    </td>
  </tr>
</table>

---

## Lokal vs Live Sync

| Aspek | Mode Lokal *(default)* | Live Sync *(opsional)* |
| --- | --- | --- |
| **Setup** | Langsung pakai | Klik **Sinkron → Mulai di sini**, lalu scan QR di HP |
| **Penyimpanan** | 100% di browser | Browser + salinan terenkripsi (`AES-256-GCM`) di Firestore |
| **Kunci enkripsi** | Tidak perlu | Hanya di perangkatmu (tidak pernah dikirim ke server) |
| **Offline & Backup** | Halaman utama & **Pocket** tetap buka offline · **Ekspor / Impor** | Tetap buka offline, otomatis sinkron saat online · **Ekspor / Impor** |

> **Privasi:** Proyek independen (tidak berafiliasi dengan Anthropic, OpenAI, maupun Google). Tanpa login, tanpa password, dan tanpa cookie akun AI.

---

## Mulai Cepat

**Stack:** Next.js 16 · React 19 · TypeScript · Tailwind CSS v4 · `lucide-react` · Firebase Firestore *(opsional)* · Upstash QStash & Web Push *(opsional)* · Vitest

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Buka `http://localhost:3000` (simulasi: `/?demo=1`, cepat: `/pocket`, rilis: `/changelog`).

- **Live Sync (opsional):** [docs/setup-firebase-live-sync.id.md](./docs/setup-firebase-live-sync.id.md) · [English](./docs/setup-firebase-live-sync.md)
- **Web Push saat ditutup (opsional):** [docs/setup-web-push.id.md](./docs/setup-web-push.id.md) · [English](./docs/setup-web-push.md)

```bash
pnpm ci:local   # security:check + typecheck + lint + test + build + smoke E2E
```

---

## Open Source

Dibuat oleh [Fajri Farid](https://fajrifarid.com) ([GitHub](https://github.com/fajri-farid) · [LinkedIn](https://www.linkedin.com/in/muhfajrifarid/) · [Instagram](https://www.instagram.com/fajri_farid/)) · Lisensi [MIT](./LICENSE) · Versi **`v1.0.0`** ([CHANGELOG.md](./CHANGELOG.md))
