export const CURRENT_VERSION = "1.0.0";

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
    version: "1.0.0",
    date: "2026-12-26",
    isLatest: true,
    en: {
      summary:
        "First stable release of YourNextReset: keep opening the tracker and Pocket reliably when offline, jump straight to Pocket from app icon shortcuts, and browse an updated public guide covering every feature.",
      added: [
        "Offline app-shell caching: after your first visit or install, the main tracker and Pocket keep opening even when Wi-Fi or mobile signal drops, so you can check countdowns and log timers anytime. While online, the app always loads the latest release first without interfering with Live Sync or alerts.",
        "App icon shortcuts: long-press the installed app icon on mobile (or right-click it in your desktop taskbar/dock) to jump straight to Open Pocket or Try Interactive Demo.",
      ],
      improved: [
        "Updated the public README for v1.0.0 to cover every stable capability — including Say Hi Planner, daily weekly-quota pacing, 1-click Interactive Demo (/?demo=1), automatic duplicate-account numbering, offline Pocket mode, encrypted Live Sync, and background Web Push alerts.",
      ],
    },
    id: {
      summary:
        "Rilis stabil pertama YourNextReset: tetap bisa dibuka saat offline, lompat langsung ke Pocket dari pintasan ikon aplikasi, dan panduan publik lengkap yang mencerminkan seluruh fitur terkini.",
      added: [
        "Tetap bisa dibuka saat offline: setelah pertama kali dibuka atau dipasang ke layar utama, halaman utama dan Pocket tetap bisa dibuka meski Wi-Fi atau sinyal hilang sehingga kamu tetap bisa cek sisa waktu dan mencatat timer kapan saja. Saat online, aplikasi selalu mengambil versi terbaru lebih dulu tanpa mengganggu Live Sync maupun Notifikasi.",
        "Pintasan tekan-lama ikon aplikasi: tekan lama ikon aplikasi di layar utama HP (atau klik kanan di taskbar/dock laptop) untuk langsung melompat ke Open Pocket atau Try Interactive Demo.",
      ],
      improved: [
        "Panduan publik (README.md) diperbarui untuk v1.0.0 agar mencakup seluruh fitur stabil — mulai dari Planner Say Hi, patokan kuota mingguan per hari, Mode Simulasi 1-Klik (/?demo=1), penamaan otomatis akun ganda, Mode Pocket offline, hingga Live Sync dan Web Push terenkripsi.",
      ],
    },
  },
  {
    version: "0.10.0",
    date: "2026-12-26",
    isLatest: false,
    en: {
      summary:
        "Explore YourNextReset in one click with a safe interactive demo mode, and automatically number additional accounts on the same platform.",
      added: [
        "First-time visitors on the main tracker and Pocket can click Try interactive demo (or open /?demo=1 and /pocket?demo=1) to explore 3 realistic sample accounts, a full-day reset chain, Global Reset, bonus voucher, and a Say Hi plan.",
        "Everything in demo mode runs strictly in memory without touching local data, Live Sync, or Alerts, with Reset sample and Start my own / Back to my accounts controls to reset or exit anytime.",
      ],
      improved: [
        "Adding another account on the same platform via Add Account or quick-add now suggests sequential names automatically (such as Claude 2, ChatGPT 2, Antigravity 2) so cards, Pocket, tab titles, and alerts stay distinct right away — while remaining editable.",
      ],
    },
    id: {
      summary:
        "Coba alur lengkap YourNextReset dalam 1 klik lewat mode simulasi aman tanpa menyentuh data perangkatmu, serta langsung bedakan nama saat menambah akun kedua dari platform yang sama.",
      added: [
        "Pengunjung baru di halaman utama maupun Pocket kini bisa langsung mengklik Lihat contoh simulasi (atau membuka tautan /?demo=1 dan /pocket?demo=1) untuk menjajal 3 contoh akun realistis, jadwal reset seharian, Global Reset, voucher bonus, dan Planner Say Hi.",
        "Selama mode simulasi aktif, semua klik berjalan penuh di memori tanpa mengubah data lokal, Live Sync, maupun Notifikasi, dilengkapi tombol Ulang contoh dan Mulai atur akunku / Kembali ke akunku untuk keluar kapan saja.",
      ],
      improved: [
        "Saat menambah akun berikutnya di platform yang sama lewat Tambah Akun atau tombol tambah cepat, nama bawaannya kini otomatis bernomor urut (seperti Claude 2, ChatGPT 2, Antigravity 2) agar langsung jelas di kartu utama, Pocket, judul tab, dan notifikasi — dan tetap bebas diganti kapan saja.",
      ],
    },
  },
  {
    version: "0.9.0",
    date: "2026-12-26",
    isLatest: false,
    en: {
      summary:
        "Sync saved Say Hi Planner schedules across devices, get alerted when it’s time to Say Hi, and start sessions in one tap from the main view or Pocket.",
      added: [
        "When Alerts are on, your phone and desktop notify you right at each planned Say Hi time (including while the app is closed via Web Push, while keeping account names on your device). Alerts cancel automatically if you already started the account.",
        "Each Say Hi row now includes a one-click Open & Say Hi / Start Say Hi button, a Started badge once running, and a Set reminder menu for Google Calendar or .ics downloads.",
        "Active Say Hi schedules appear as a compact, collapsible single-row strip at the top of Pocket with a one-tap Say Hi button when due.",
      ],
      improved: [
        "Saved Say Hi plans now sync encrypted through Live Sync, travel with Export/Import backups, automatically migrate existing plans without data loss, and keep numbered labels (such as Claude (1) and Claude (2)) when multiple accounts share a name.",
      ],
    },
    id: {
      summary:
        "Sinkronkan rencana Planner Say Hi lintas perangkat, dapatkan pengingat otomatis pas jam Say Hi, dan mulai sesi langsung sekali ketuk dari halaman utama maupun Pocket.",
      added: [
        "Saat Notifikasi aktif, HP dan laptop otomatis mengingatkan tepat di jam Say Hi (termasuk saat aplikasi ditutup lewat Web Push, sementara nama akun tetap di perangkat). Jika akun sudah lebih dulu dimulai sebelum waktunya, pengingat otomatis dibatalkan.",
        "Setiap baris Say Hi kini menyediakan tombol Buka & Say Hi / Mulai Say Hi, penanda Sudah dimulai begitu sesi berjalan, serta menu Pasang pengingat ke Google Calendar atau unduh .ics.",
        "Rencana Say Hi aktif tampil sebagai 1 baris tipis terlipat di bagian atas Pocket dengan tombol 1-ketuk Say Hi saat waktunya tiba, lalu bisa diketuk untuk melihat daftar lengkapnya.",
      ],
      improved: [
        "Rencana Say Hi kini otomatis ikut tersinkron lewat Live Sync, ikut tersimpan saat Ekspor/Impor cadangan, memindahkan rencana lama yang masih aktif tanpa kehilangan data, serta menjaga penomoran akun bernama sama (seperti Claude (1) dan Claude (2)).",
      ],
    },
  },
  {
    version: "0.8.1",
    date: "2026-12-25",
    isLatest: false,
    en: {
      summary:
        "Keep browser tab titles and alerts aligned with your nearest reset, and make Say Hi Planner lighter while the page stays open.",
      added: [],
      improved: [
        "Say Hi Planner now refreshes only on minute boundaries or when you edit a schedule, and pauses background work while idle, closed, or in a hidden tab.",
      ],
      fixed: [
        "Browser tab titles on the main tracker and Pocket now follow an earlier scheduled Global Reset or Banked / Voucher reset, including the Soon indicator within 30 minutes.",
        "In-tab browser alerts now follow your nearest scheduled Global Reset or bonus reset, stay quiet when you manually click Reset timer, and avoid replaying missed alerts when re-enabled.",
        "When a limited account has an on-demand voucher expiring before a scheduled Global Reset, the unlock countdown now stays aligned with the earlier Global Reset.",
      ],
    },
    id: {
      summary:
        "Jaga judul tab browser dan notifikasi tetap kompak dengan jadwal reset terdekat, serta buat Planner Say Hi lebih ringan saat halaman dibuka lama.",
      added: [],
      improved: [
        "Bagian Planner Say Hi kini hanya menyegarkan tampilan saat berganti menit atau saat kamu mengubah jadwal, dan berhenti bekerja di latar belakang saat kosong, tertutup, atau tab tidak sedang dibuka.",
      ],
      fixed: [
        "Judul tab di halaman utama dan Pocket kini menampilkan sisa waktu Global Reset atau Banked / Voucher terjadwal yang lebih dekat dari timer normal, termasuk status Soon saat tinggal 30 menit atau kurang.",
        "Notifikasi saat tab terbuka kini mengingatkan jadwal Global Reset dan bonus terjadwal terdekat, tidak terpicu saat kamu menekan Reset timer secara manual, serta tidak mengulang alarm lama saat Notifikasi dinyalakan kembali.",
        "Saat akun sedang kena limit dan ada voucher on-demand yang hangus lebih awal daripada Global Reset, waktu buka kembali kini tetap mengikuti Global Reset terdekat.",
      ],
    },
  },
  {
    version: "0.8.0",
    date: "2026-12-25",
    isLatest: false,
    en: {
      summary: "Find out when to Say Hi on each AI account before you start work.",
      added: [
        "Open Say Hi Planner and choose Add plan. Set a work start time and select accounts to see when to Say Hi and when each account is expected to reset.",
        "The planner follows each account’s reset rules and timer status. By default, it aims for one hour before reset when work starts and staggers accounts from the same provider by 30 minutes where possible.",
        "Choose Save plan to reopen the schedule in the same browser. Saved plans are removed automatically when work starts.",
      ],
    },
    id: {
      summary: "Tentukan kapan perlu Say Hi di setiap akun AI sebelum mulai kerja.",
      added: [
        "Buka Planner Say Hi dan pilih Tambah rencana. Isi jam mulai kerja dan pilih akun untuk melihat saran jam Say Hi beserta perkiraan reset masing-masing.",
        "Planner mengikuti aturan reset dan kondisi timer tiap akun. Secara bawaan, targetnya satu jam sebelum reset saat kerja dimulai, dengan jeda 30 menit untuk akun dari platform yang sama jika memungkinkan.",
        "Pilih Simpan rencana untuk membuka kembali jadwal di browser yang sama. Rencana otomatis terhapus saat jam mulai kerja tiba.",
      ],
    },
  },
  {
    version: "0.7.0",
    date: "2026-12-25",
    isLatest: false,
    en: {
      summary: "Plan your weekly quota by seeing how much you can use each day until reset.",
      added: [
        "See the daily estimate on account cards, in the compact list, and in Pocket. With 30% left and 2 days 12 hours until reset, the estimate is about 12% per day.",
        "With less than 24 hours until reset, see the percentage left until reset. Check-ins that are 12 hours old or older show when the quota was last updated.",
      ],
    },
    id: {
      summary: "Atur pemakaian kuota mingguan dengan melihat berapa persen yang bisa kamu pakai per hari sampai reset.",
      added: [
        "Lihat patokan harian di kartu akun, daftar ringkas, dan Pocket. Jika sisa kuota 30% dan reset dalam 2 hari 12 jam, patokannya sekitar 12% per hari.",
        "Saat reset tinggal kurang dari 24 jam, lihat persentase yang tersisa sampai reset. Catatan kuota berumur 12 jam atau lebih menampilkan kapan terakhir diperbarui.",
      ],
    },
  },
  {
    version: "0.6.3",
    date: "2026-12-19",
    isLatest: false,
    en: {
      summary:
        "Stronger browser and Live Sync security, more reliable background notification scheduling at scale, and patched framework dependencies.",
      added: [
        "Added Content Security Policy (CSP) and HTTPS Strict Transport Security (HSTS) headers to help protect browser-stored Live Sync keys and notification tokens.",
        "Published official Firestore security rules in the repository so Live Sync write authorization stays private and each save sets a 90-day expiry with one day of clock tolerance.",
      ],
      improved: [
        "Background notification scheduling now batches large alert lists cleanly, scales daily housekeeping across more rooms, and clears permanently invalid device subscriptions immediately.",
        "Per-caller rate limiting and strict request validation keep background alert endpoints responsive even if one client sends heavy traffic.",
        "Updated Next.js and Tailwind CSS to their latest patch releases alongside zero high-severity dependency advisories.",
      ],
    },
    id: {
      summary:
        "Perkuat keamanan browser & Live Sync, tingkatkan keandalan penjadwalan notifikasi latar belakang saat pemakaian ramai, dan perbarui patch framework.",
      added: [
        "Menambahkan header Content Security Policy (CSP) dan Strict Transport Security (HSTS) untuk melindungi kunci Live Sync serta token notifikasi yang tersimpan di browser.",
        "Menyertakan file aturan keamanan Firestore resmi di repository agar otorisasi tulis Live Sync tidak terbaca publik dan setiap penyimpanan menetapkan masa berlaku 90 hari dengan toleransi selisih jam satu hari.",
      ],
      improved: [
        "Penjadwalan notifikasi latar belakang kini memecah antrean besar dengan rapi, menjangkau lebih banyak room saat pemeliharaan harian, dan langsung membersihkan langganan perangkat yang sudah tidak valid.",
        "Pembatasan trafik per alamat IP dan validasi permintaan yang lebih ketat menjaga layanan notifikasi tetap lancar walau ada satu pengguna yang mengirim banyak permintaan sekaligus.",
        "Memperbarui Next.js dan Tailwind CSS ke versi patch terbaru dengan nol celah keamanan berisiko tinggi.",
      ],
    },
  },
  {
    version: "0.6.2",
    date: "2026-12-19",
    isLatest: false,
    en: {
      summary:
        "Keep background alerts accurate from Pocket, make Smart Paste understand decimals and timezones, and fix weekly quota and notification edge cases.",
      added: [
        "Starting or editing timers from Pocket now updates your background Web Push schedule and notification labels automatically, even when the main tab is closed.",
        "Smart Paste now supports decimal durations (such as 1.5h or 2.5d) and explicit timezone labels (such as UTC, PST, WIB, or UTC+7).",
        "Background notifications now automatically renew when your browser rotates its push subscription in the background.",
      ],
      fixed: [
        "Pocket cards now show the earlier effective weekly reset time when a Global Reset or Banked / Voucher applies.",
        "Clearing a weekly remaining percentage from 0% now releases the weekly HIT LIMIT lock cleanly.",
        "Editing an account name or URL no longer resets custom weekly reset durations back to 7 days.",
        "Account names containing $ characters now appear verbatim in notifications, and failed notification setup can be retried without reloading the page.",
      ],
    },
    id: {
      summary:
        "Jaga notifikasi tetap sinkron saat memakai Pocket, dukung angka desimal & zona waktu di Smart Paste, serta perbaiki beberapa celah kuota mingguan dan notifikasi.",
      added: [
        "Memulai atau mengubah timer dari Pocket kini otomatis memperbarui jadwal notifikasi Web Push dan label akun di perangkat, meski tab utama sedang ditutup.",
        "Smart Paste kini mendukung durasi desimal (seperti 1.5h atau 1,5 jam) serta penanda zona waktu (seperti UTC, PST, WIB, atau UTC+7).",
        "Notifikasi latar belakang kini otomatis diperbarui saat browser memutar ulang token push secara berkala.",
      ],
      fixed: [
        "Kartu akun di Pocket kini ikut menampilkan waktu reset mingguan terdekat saat ada Global Reset atau Banked / Voucher yang aktif.",
        "Menghapus sisa kuota mingguan dari 0% kini otomatis melepas kunci HIT LIMIT mingguan.",
        "Mengubah nama atau tautan akun kini tidak lagi menimpa aturan durasi reset mingguan kustom kembali ke 7 hari.",
        "Nama akun yang mengandung karakter $ kini tampil utuh di notifikasi, dan kegagalan awal saat mengaktifkan notifikasi bisa langsung dicoba ulang tanpa muat ulang halaman.",
      ],
    },
  },
  {
    version: "0.6.1",
    date: "2026-12-19",
    isLatest: false,
    en: {
      summary:
        "Make YourNextReset feel lighter all day, steadier across synced devices, and cleaner when sharing links or recovering from page errors.",
      added: [
        "If a page runs into an error or you open an unknown link, a clean recovery screen now lets you retry or jump straight back to the tracker or Pocket while your saved timers stay safe.",
        "Sharing links to Pocket or Changelog now shows page-specific titles and descriptions.",
      ],
      improved: [
        "Live 1-second countdowns now update only the active timer area instead of refreshing the whole screen, and the Live Sync QR view only loads when you open Sync.",
        "Live Sync now keeps its connection steady when you update timers or pull changes instead of reconnecting in the background.",
      ],
      fixed: [
        "The summary count in the Pocket header now accounts for active Global Reset schedules.",
        "Offline edits stay protected from early overwrites while reconnecting, and clicking Disconnect during a sync no longer revives the old session.",
      ],
    },
    id: {
      summary:
        "Buat YourNextReset terasa lebih ringan seharian, lebih stabil lintas perangkat, dan lebih rapi saat berbagi tautan atau memulihkan kendala halaman.",
      added: [
        "Jika halaman mengalami kendala atau tautan tidak ditemukan, kini muncul layar pemulihan yang jelas dengan tombol kembali ke tracker atau Pocket sementara timer lokal tetap aman.",
        "Membagikan tautan Pocket atau Changelog kini menampilkan judul dan keterangan yang sesuai dengan halamannya.",
      ],
      improved: [
        "Hitung mundur 1-detik kini hanya memperbarui area kartu dan jadwal aktif tanpa memuat ulang seluruh halaman, dan tampilan QR Live Sync baru dimuat saat kamu membuka Sinkron.",
        "Live Sync kini menjaga koneksi tetap stabil saat kamu memperbarui timer atau menarik data tanpa menyambung ulang di belakang layar.",
      ],
      fixed: [
        "Ringkasan status akun di bar atas Pocket kini ikut memperhitungkan jadwal Global Reset yang aktif.",
        "Perubahan saat offline lebih aman dari timpaan dini saat menyambung kembali, dan menekan Putuskan saat sinkron berjalan tidak lagi menghidupkan ulang sesi lama.",
      ],
    },
  },
  {
    version: "0.6.0",
    date: "2026-12-19",
    isLatest: false,
    en: {
      summary:
        "Get reset alerts on your phone and computer even when YourNextReset is closed.",
      added: [
        "Tap Alerts to get notified 5 minutes before a session or weekly quota resets, and again when it is ready.",
        "Alerts also cover global resets, scheduled bonus resets, and unused vouchers that expire within 24 hours.",
        "With Live Sync on, starting a session on one device schedules alerts for every device in the room that turned on Alerts.",
        "Alerts show your account names. Names stay on your device and are not sent to the server.",
      ],
      improved: [
        "On iPhone, add YourNextReset to your Home Screen, open it from the icon, then tap Alerts.",
        "In-tab alerts now also appear on iPhone home-screen apps and Android.",
      ],
    },
    id: {
      summary:
        "Dapatkan notif reset di HP dan laptop walau YourNextReset sedang ditutup.",
      added: [
        "Ketuk Notifikasi untuk dapat pemberitahuan 5 menit sebelum kuota sesi atau mingguan reset, lalu sekali lagi saat sudah siap.",
        "Notif juga mencakup global reset, bonus reset terjadwal, dan voucher yang belum dipakai dan akan hangus dalam 24 jam.",
        "Saat Live Sync aktif, memulai sesi di satu perangkat ikut menjadwalkan notif untuk semua perangkat di ruang sync yang sudah mengaktifkan Notifikasi.",
        "Notif menampilkan nama akunmu. Nama akun tetap di perangkat dan tidak dikirim ke server.",
      ],
      improved: [
        "Di iPhone, tambahkan YourNextReset ke Layar Utama, buka dari ikonnya, lalu ketuk Notifikasi.",
        "Notif saat tab terbuka kini juga muncul di aplikasi Layar Utama iPhone dan Android.",
      ],
    },
  },
  {
    version: "0.5.1",
    date: "2026-12-13",
    isLatest: false,
    en: {
      summary:
        "Keep Pocket and Live Sync from overwriting newer timers on your other devices.",
      added: [
        "In Pocket, if this device has unsent changes when you tap Refresh, a prompt now lets you choose between Pull latest, Send this screen, or Cancel.",
      ],
      fixed: [
        "Tapping Refresh in Pocket now only pulls the latest synced timers instead of sending older data from your current screen.",
        "Reopening Pocket or unlocking your phone now checks for newer synced timers first before sending automatic updates.",
        "Live Sync stays accurate even when your phone and computer clocks differ by a few seconds, keeps floating Pocket mini-windows in sync with the main tab, and detects Global Reset updates reliably.",
      ],
    },
    id: {
      summary:
        "Jaga Pocket dan Live Sync agar tidak menimpa timer yang lebih baru dari perangkat lain.",
      added: [
        "Di Pocket, jika perangkat ini masih punya perubahan yang belum terkirim saat kamu menekan Segarkan, kini muncul pilihan Ambil terbaru, Kirim layar ini, atau Batal.",
      ],
      fixed: [
        "Tombol Segarkan di Pocket kini khusus mengambil data terbaru dari ruang sync dan tidak lagi diam-diam mengirim data lama dari layar saat ini.",
        "Membuka ulang Pocket atau menyalakan kembali layar HP kini mengecek data terbaru lebih dulu sebelum mengirim pembaruan otomatis.",
        "Live Sync tetap akurat meski jam HP dan laptop berbeda beberapa detik, menjaga jendela mini Pocket tetap selaras dengan tab utama, serta mendeteksi perubahan Global Reset dengan andal.",
      ],
    },
  },
  {
    version: "0.5.0",
    date: "2026-12-13",
    isLatest: false,
    en: {
      summary:
        "Record how much AI quota each account has left and see which account you can use next.",
      added: [
        "Use the % left chip on an account card or in Pocket to record the short session and 7-day quota separately.",
        "In Set Time, paste usage percentages and reset times together. The preview converts percentages used into percentages left before you save.",
        "When an account runs low or hits a limit, Relay can suggest another account. If all accounts are on cooldown, it shows the earliest known unlock time.",
      ],
      improved: [
        "When both limits are exhausted, an account stays locked until both recover. Today's Schedule uses the weekly limit when planning the next session.",
        "After a reset, old quota values disappear and you can record a fresh percentage. A weekly limit with no reset time stays marked as locked.",
      ],
    },
    id: {
      summary:
        "Catat sisa kuota AI tiap akun dan lihat akun mana yang bisa kamu pakai berikutnya.",
      added: [
        "Gunakan tombol Sisa % pada kartu akun atau di Pocket untuk mencatat kuota sesi pendek dan 7 hari secara terpisah.",
        "Di Atur Jam, tempel persentase pemakaian beserta waktu reset. Pratinjau mengubah persentase terpakai menjadi sisa kuota sebelum kamu menyimpan.",
        "Saat kuota menipis atau habis, Relay bisa menyarankan akun lain. Jika semua akun terkunci, Relay menampilkan waktu pulih paling awal yang diketahui.",
      ],
      improved: [
        "Jika kedua limit habis, akun tetap terkunci sampai keduanya pulih. Jadwal Hari Ini memperhitungkan limit mingguan saat menyusun sesi berikutnya.",
        "Setelah reset, angka kuota lama hilang dan kamu bisa mencatat persentase baru. Limit mingguan tanpa waktu reset tetap ditandai terkunci.",
      ],
    },
  },
  {
    version: "0.4.0",
    date: "2026-12-12",
    isLatest: false,
    en: {
      summary:
        "Check and update your AI quota timers faster with Pocket mode (/pocket) — a clean, thumb-friendly view for phones and floating desktop mini-windows.",
      added: [
        "Click Pocket in the header to open a distraction-free quick view on your phone, or click the pop-out icon next to it on desktop to launch a floating mini-window beside your workspace.",
        "Every Pocket card puts your live status, big countdown, session progress bar, exact reset clock, and 7-day reset (when active) front and center with 1-tap Start Timer, Hit Limit, Ready again, Reset timer, and Set Time actions.",
        "Tap Refresh in the Pocket top bar to both pull the latest updates from your other devices and send your recent changes in one step (or refresh local data when using a single device).",
        "Toggle Keep screen awake (coffee icon) in the Pocket top bar so your phone stays lit as a live quota desk clock (where supported by your browser).",
      ],
    },
    id: {
      summary:
        "Pantau dan perbarui timer kuota AI lebih cepat lewat mode Pocket (/pocket) — tampilan ringkas ramah HP dan jendela mini desktop untuk aksi paling penting.",
      added: [
        "Klik Pocket di header untuk membuka tampilan cepat bebas distraksi di HP, atau klik ikon jendela mini di sebelahnya pada desktop untuk membukanya sebagai jendela mengambang di samping layar kerjamu.",
        "Setiap kartu Pocket menampilkan status, hitung mundur besar, bilah progres sesi, jam reset, dan reset 7-hari (jika aktif) lengkap dengan aksi 1-ketuk Mulai Timer, Hit Limit, Sudah siap, Reset timer, dan Atur Jam.",
        "Tekan Segarkan di bar atas Pocket untuk sekaligus mengambil pembaruan terbaru dari perangkat lain dan mengirim perubahan yang baru kamu buat (atau menyegarkan data lokal saat dipakai di satu perangkat).",
        "Aktifkan Jaga layar tetap menyala (ikon cangkir) di bar atas Pocket agar layar HP tidak otomatis mati saat dipakai sebagai jam meja pemantau kuota (sesuai dukungan browser perangkat).",
      ],
    },
  },
  {
    version: "0.3.0",
    date: "2026-12-12",
    isLatest: false,
    en: {
      summary:
        "Track Global Resets and Banked / Voucher resets so you always see the nearest reset time and never leave quota unused.",
      added: [
        "Click Global Reset above your accounts list to add a provider-wide reset (Claude, ChatGPT, Gemini Antigravity) or All accounts reset for 7d + 5h, 5h only, or 7d only, with a live summary strip at the top whenever one is upcoming.",
        "Click the ticket icon on any account card to add Banked or Voucher resets in two modes: Fixed time or Use anytime (with an optional expiry deadline and Mark used button).",
        "Account cards automatically highlight the nearest upcoming reset across your normal timer, Global Resets, and Banked / Voucher entries. This is an indicator only, so expired entries never overwrite your normal timer.",
        "Global Resets and Banked / Voucher deadlines falling today appear as special reset pins directly inside Today's Schedule.",
      ],
      improved: [
        "Account cards and Today's Schedule stay compact in a single row by showing the nearest Global and Banked / Voucher pill with clickable icon +N overflow pills, while both modals separate Saved and Add tabs, support pasting reset text (e.g. Tomorrow 07:00 or Dec 15 07:00), auto-delete expired entries after 24 hours, and show capacity alerts when full.",
      ],
    },
    id: {
      summary:
        "Pantau Global Reset dan Banked / Voucher Reset agar kamu langsung tahu waktu reset terdekat dan bisa memaksimalkan kuota sebelum hangus.",
      added: [
        "Klik Global Reset di atas daftar akun untuk mencatat jadwal reset global per platform (Claude, ChatGPT, Gemini Antigravity) atau Semua akun dengan cakupan 7h + 5j, 5j saja, atau 7h saja, lengkap dengan strip ringkas di bagian atas saat aktif.",
        "Klik ikon tiket di kartu akun untuk menambah Voucher atau Banked dalam 2 pilihan: Jam pasti atau Pakai kapan saja (dengan opsional tanggal hangus dan tombol Tandai dipakai).",
        "Kartu akun otomatis menyorot waktu reset terdekat antara timer normal, Global Reset, dan Banked / Voucher beserta pembanding jadwal normalnya. Fitur ini hanya sebagai penanda, sehingga timer normal tidak pernah tertimpa saat entri lewat atau hangus.",
        "Global Reset dan Banked / Voucher yang jatuh hari ini langsung tampil sebagai pin khusus di bagian Jadwal Hari Ini.",
      ],
      improved: [
        "Kartu akun dan Jadwal Hari Ini tetap ringkas dalam 1 baris dengan pill terdekat untuk Global dan Banked / Voucher beserta badge ikon +N yang bisa diklik, sedangkan kedua modal memisahkan tab Tersimpan dan Tambah, mendukung tempel teks reset (mis. Besok 07:00 atau 15 Des 07:00), otomatis menghapus entri hangus > 24 jam, serta menampilkan peringatan kapasitas saat penuh.",
      ],
    },
  },
  {
    version: "0.2.1",
    date: "2026-12-10",
    isLatest: false,
    en: {
      summary:
        "More reliable Live Sync across devices with manual Pull / Push controls and real Last sent & Last synced timestamps.",
      added: [
        "Added Pull latest and Push this device buttons inside the Live Sync modal so you can force-fetch or force-send timers anytime.",
        "Added separate real Last sent and Last synced timestamps inside the Live Sync modal so you always know when your device last pushed or synced with the cloud.",
      ],
      improved: [
        "Live Sync now pauses idle background connections after 60 seconds, resumes automatically when you return to the tab, and coalesces rapid edits into a single write to stay fast and lightweight.",
        "The Live Sync modal status pill now accurately reflects Live, Syncing, Offline, and Sync issue states.",
      ],
      fixed: [
        "Fixed an issue where reopening a paired device could overwrite newer changes from another device with stale local data.",
        "Fixed silent sync drops when two devices had slightly different system clocks, and ensured updates are flushed before closing or backgrounding a tab.",
      ],
    },
    id: {
      summary:
        "Live Sync lintas perangkat lebih andal dengan tombol manual Ambil terbaru / Kirim data ini serta jam Terakhir dikirim & Terakhir sinkron yang real.",
      added: [
        "Menambahkan tombol Ambil terbaru dan Kirim data ini di dalam modal Live Sync agar kamu bisa menarik atau mengirim data timer kapan saja secara manual.",
        "Menambahkan info waktu real Terakhir dikirim dan Terakhir sinkron secara terpisah di modal Live Sync supaya selalu jelas kapan perangkat terakhir mengirim atau menerima data.",
      ],
      improved: [
        "Live Sync kini menjeda koneksi otomatis setelah 60 detik di background, menyambung ulang saat tab dibuka lagi, dan menggabungkan edit cepat menjadi satu kiriman agar lebih hemat kuota & baterai.",
        "Badge status di dalam modal Live Sync sekarang mencerminkan kondisi asli (Live, Menyinkron, Offline, dan Kendala sync).",
      ],
      fixed: [
        "Memperbaiki masalah di mana membuka ulang perangkat lain bisa menimpa perubahan terbaru dengan data lokal yang lebih lama.",
        "Memperbaiki update dari perangkat lain yang sebelumnya bisa terabaikan saat jam antar perangkat sedikit berbeda, serta memastikan perubahan sempat terkirim sebelum tab ditutup.",
      ],
    },
  },
  {
    version: "0.2.0",
    date: "2026-12-06",
    isLatest: false,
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
