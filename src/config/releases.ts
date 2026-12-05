export const CURRENT_VERSION = "0.0.1";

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
    version: "0.0.1",
    date: "2026-12-05",
    isLatest: true,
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
