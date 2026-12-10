export const CURRENT_VERSION = "0.2.0";

export interface ReleaseLocaleNotes {
  summary: string;
  added: string[];
  improved?: string[];
  fixed?: string[];
}

export interface ReleaseEntry {
  version: string;
  date: string;
  isLatest: boolean;
  en: ReleaseLocaleNotes;
  id: ReleaseLocaleNotes;
}

export const RELEASES: ReleaseEntry[] = [
  {
    version: "0.2.0",
    date: "2026-12-06",
    isLatest: true,
    en: {
      summary:
        "Set 1-click Google Calendar / .ics reminders and desktop browser alerts for quota resets.",
      added: [
        "Click the calendar icon on any active/limit card to add your reset time directly to Google Calendar or download an offline-proof Apple / Outlook (.ics) reminder.",
        "Turn on desktop browser Alerts above your accounts list to get notified automatically when a quota resets to READY or enters RESET SOON.",
      ],
    },
    id: {
      summary:
        "Pasang pengingat 1-klik ke Google Calendar / .ics dan notifikasi browser desktop untuk jadwal reset kuota.",
      added: [
        "Klik ikon kalender di kartu akun aktif/limit untuk langsung menambah jadwal reset ke Google Calendar atau mengunduh file Apple / Outlook (.ics) yang tetap berbunyi saat offline.",
        "Aktifkan tombol Notifikasi di atas daftar akun untuk menerima peringatan browser desktop otomatis saat kuota kembali READY atau memasuki RESET SOON.",
      ],
    },
  },
  {
    version: "0.1.1",
    date: "2026-12-05",
    isLatest: false,
    en: {
      summary:
        "Install YourNextReset as an app (PWA), share cleaner link previews, and enjoy a browser tab icon that adapts to light and dark themes.",
      added: [
        "Added a web app manifest and full icon set (192px, 512px, maskable, and Apple icon) so YourNextReset looks clean when installed to your phone or desktop home screen.",
        "Added OpenGraph and Twitter Card images and metadata so shared links display a clean preview card in chats and social feeds.",
      ],
      improved: [
        "The browser tab favicon now switches automatically to match your active Light or Dark theme.",
      ],
    },
    id: {
      summary:
        "Dukungan install sebagai aplikasi (PWA), pratinjau kartu tautan saat dibagikan, dan ikon tab browser yang mengikuti tema terang/gelap.",
      added: [
        "Menambahkan manifest web app dan set ikon lengkap (192px, 512px, maskable, serta ikon Apple) agar YourNextReset tampil rapi saat ditambahkan ke layar utama HP maupun desktop.",
        "Menambahkan gambar dan metadata OpenGraph serta Twitter Card sehingga tautan YourNextReset menampilkan kartu pratinjau saat dibagikan.",
      ],
      improved: [
        "Ikon di tab browser sekarang otomatis berganti mengikuti tema Terang atau Gelap yang aktif.",
      ],
    },
  },
  {
    version: "0.1.0",
    date: "2026-12-05",
    isLatest: false,
    en: {
      summary:
        "Sync your AI quota timers live between your laptop, phone, and other devices without creating an account.",
      added: [
        "Open Sync in the header and choose Start here to create an end-to-end encrypted sync room—your encryption key stays on your devices only.",
        "Scan the QR code with your phone camera, or use Copy Link / Copy Code and Join a room on another device for real-time two-way updates.",
        "When joining a room from a device that already has timers, choose whether to Use synced room or Keep this device so nothing gets overwritten by mistake.",
        "See your connection state at a glance in the header (Sync, Synced, Syncing, Offline), stay usable offline with automatic catch-up, and Disconnect anytime.",
        "Use Export and Import in the Live Sync modal footer to back up or restore your timers, even in local-only mode.",
      ],
      improved: [
        "Added a 1-tap Today's Schedule jump button (plus a back-to-Accounts link and card bottom shortcuts) so mobile users don't have to scroll past every account.",
        "Added a Compact list view toggle and provider filter chips automatically when tracking 3 or more accounts, plus horizontal scrolling for the schedule account tabs.",
      ],
    },
    id: {
      summary:
        "Sinkronkan timer kuota AI secara langsung antara laptop, HP, dan perangkat lain tanpa perlu bikin akun.",
      added: [
        "Buka Sinkron di header lalu pilih Mulai di sini untuk membuat ruang sinkron terenkripsi—kunci enkripsi hanya tersimpan di perangkatmu sendiri.",
        "Scan QR Code dengan kamera HP, atau gunakan Salin Tautan / Salin Kode dan Gabung ruang di perangkat lain untuk sinkronisasi langsung dua arah.",
        "Saat bergabung dari perangkat yang sudah punya timer, pilih antara Pakai data ruang sync atau Pertahankan perangkat ini agar data tidak tertimpa tanpa sengaja.",
        "Lihat status koneksi sekilas di header (Sinkron, Tersinkron, Menyinkron, Offline), tetap bisa dipakai saat offline dengan sinkronisasi ulang otomatis, dan Putuskan kapan saja.",
        "Gunakan Ekspor dan Impor di bagian bawah modal Live Sync untuk mencadangkan atau memulihkan timer, termasuk saat berjalan dalam mode lokal saja.",
      ],
      improved: [
        "Menambahkan tombol pintas Jadwal Hari Ini (serta tombol balik ke Akun dan strip bawah kartu) supaya pengguna HP tidak perlu scroll jauh melewati semua kartu.",
        "Menambahkan tombol Daftar ringkas dan filter platform otomatis saat memantau 3 akun atau lebih, plus tab akun yang bisa digeser horizontal di bagian jadwal.",
      ],
    },
  },
  {
    version: "0.0.1",
    date: "2026-12-05",
    isLatest: false,
    en: {
      summary:
        "Know when your 5-hour and 7-day AI quotas reset today in one clean view, saved in your browser with no login required.",
      added: [
        "Add one or more accounts across Claude, ChatGPT, and Gemini Antigravity with ready-to-use 5-hour and 7-day rules that you can customize anytime.",
        "See four clear states (READY, ACTIVE, RESET SOON, HIT LIMIT) at a glance, without timers falsely restarting on their own when a window ends.",
        "Start timers with Open & Start or Start Timer, or open Set Time to paste a reset message from your AI app, pick a quick start time (Just now, 15m ago, 30m ago, 1h ago), or set your 7-Day Reset date & time directly.",
        "View today's reset schedule up to your Bedtime (with a quick info button), automatically updating whenever a later session starts late.",
        "Switch anytime between Light / Dark mode and English / Bahasa Indonesia, with your live countdown visible in the browser tab title.",
      ],
    },
    id: {
      summary:
        "Cek kapan kuota AI 5-jam dan 7-hari kamu reset hari ini di satu halaman simpel. Tersimpan di browser, tanpa login.",
      added: [
        "Tambahkan satu atau lebih akun Claude, ChatGPT, dan Gemini Antigravity dengan aturan 5-jam dan 7-hari siap pakai yang bisa kamu ubah kapan saja.",
        "Lihat empat status jelas (READY, ACTIVE, RESET SOON, HIT LIMIT) sekilas, tanpa timer yang mulai ulang sendiri saat waktunya habis.",
        "Mulai timer lewat Buka & Mulai atau Mulai Timer, atau buka Atur Jam untuk tempel teks reset dari aplikasi AI, pilih waktu cepat (Baru saja, 15m lalu, 30m lalu, 1j lalu), atau atur tanggal & jam Reset 7-Hari langsung.",
        "Lihat jadwal reset hari ini sampai Batas tidur kamu (dilengkapi tombol info singkat), otomatis menyesuaikan jika sesi berikutnya mulai terlambat.",
        "Ganti kapan saja antara mode Terang / Gelap serta English / Bahasa Indonesia, lengkap dengan countdown langsung di judul tab browser.",
      ],
    },
  },
];
