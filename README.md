<div align="center">
  <h1>YourNextReset</h1>
  <p><strong>Pantau jadwal reset kuota AI 5-jam &amp; 7-hari kamu hari ini. Langsung pakai di browser, tanpa login.</strong></p>
  <p>
    <a href="#fitur-utama">Fitur Utama</a>
    &nbsp;·&nbsp;
    <a href="#galeri-tampilan">Tampilan</a>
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

- **Banyak akun dalam satu layar:** Tambahkan satu atau lebih akun **Claude**, **ChatGPT**, dan **Gemini Antigravity**. Aturan 5-jam dan 7-hari sudah siap pakai, dan bisa kamu ubah sendiri kalau perlu.
- **Status jujur, tidak ada timer palsu:** Langsung kelihatan akun mana yang `READY`, `ACTIVE`, `RESET SOON`, atau `HIT LIMIT`. Begitu waktu habis, status balik ke `READY` menunggu kamu mulai chat lagi, bukan jalan ulang sendiri.
- **Tempel teks reset langsung terbaca (*Smart Paste*):** Mulai timer lewat **Buka & Mulai** atau **Mulai Timer**. Kalau sudah terlanjur chat atau kena limit, buka **Atur Jam** lalu tempel saja teks reset dari aplikasi AI (misalnya `Resets in 2h 15m` atau `Resets Thu 10:00 AM`), pilih waktu mulai cepat, atau atur tanggal **Reset 7-Hari** langsung.
- **Jadwal sesi sampai jam tidur:** Lihat sisa sesi reset yang masih muat sebelum **Batas tidur** kamu. Kalau sesi berikutnya mulai lebih telat, jadwal di bawahnya otomatis ikut bergeser.
- **Mode Terang/Gelap & Bahasa EN/ID:** Bisa ganti antara Mode Terang (krem hangat) dan Mode Gelap, pilih bahasa **English** atau **Bahasa Indonesia**, plus sisa waktu aktif tampil langsung di judul tab browser.

---

## Galeri Tampilan

### Mode Terang & Smart Paste

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/home-desktop-light.png" alt="YourNextReset dalam mode terang bernuansa krem hangat dengan dua akun aktif dan jadwal harian" width="100%" />
      <p align="center"><strong>Mode Terang</strong><br /><sub>Latar krem hangat dengan penanda akun aktif dan jadwal reset hari ini di bawahnya.</sub></p>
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
      <img src="./docs/screenshots/home-desktop-dark.png" alt="YourNextReset dalam mode gelap dengan status ACTIVE dan HIT LIMIT serta tab jadwal akun" width="100%" />
      <p align="center"><strong>Mode Gelap</strong><br /><sub>Status tiap akun langsung kebaca, lengkap dengan tab untuk pindah jadwal antar akun.</sub></p>
    </td>
    <td width="33%" valign="top">
      <img src="./docs/screenshots/home-mobile.png" alt="Tampilan responsif YourNextReset di layar ponsel" width="100%" />
      <p align="center"><strong>Tampilan di HP</strong><br /><sub>Layout ringkas dan enak dicek cepat dari ponsel.</sub></p>
    </td>
  </tr>
</table>

<details>
  <summary><strong>Lihat juga halaman Changelog di dalam aplikasi (/changelog)</strong></summary>
  <br />
  <p align="center">
    <img src="./docs/screenshots/changelog.png" alt="Halaman Changelog YourNextReset yang menampilkan pembaruan tiap versi" width="92%" />
  </p>
</details>

---

## Privasi & Cara Kerja

- **Disimpan di browser kamu sendiri:** Daftar akun, timer yang sedang jalan, batas tidur, bahasa (`EN`/`ID`), dan pilihan tema disimpan lokal di browser dan otomatis sinkron antar tab.
- **Tanpa login & tanpa cookie akun AI:** YourNextReset tidak pernah meminta password, cookie sesi, atau API key akun AI kamu.
- **Proyek independen:** Dibuat secara independen dan tidak berafiliasi dengan Anthropic, OpenAI, maupun Google.

---

## Jalankan di Komputer Sendiri

**Teknologi:** Next.js (App Router) · React · TypeScript · Tailwind CSS v4 · `lucide-react` · Vitest

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser.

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
