# Changelog

Semua perubahan penting pada **YourNextReset** dicatat di file ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), dan penomoran versi mengikuti [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-26

Rilis stabil pertama **YourNextReset**: tetap bisa dibuka saat offline, lompat langsung ke **Pocket** dari pintasan ikon aplikasi, dan panduan publik lengkap yang mencerminkan seluruh fitur terkini.

### Ditambahkan

- **Tetap bisa dibuka saat offline**: Setelah pertama kali dibuka atau dipasang ke layar utama, halaman utama dan **Pocket** tetap bisa dibuka meski Wi-Fi atau sinyal hilang sehingga kamu tetap bisa cek sisa waktu dan mencatat timer kapan saja. Saat online, aplikasi selalu mengambil versi terbaru lebih dulu tanpa mengganggu **Live Sync** maupun **Notifikasi**.
- **Pintasan tekan-lama ikon aplikasi**: Tekan lama ikon aplikasi di layar utama HP (atau klik kanan di taskbar/dock laptop) untuk langsung melompat ke **Open Pocket** atau **Try Interactive Demo**.

### Ditingkatkan

- **Panduan publik (`README.md`) & kesiapan rilis `v1.0.0`**: Memperbarui panduan utama repository agar mencakup seluruh fitur stabil — mulai dari **Planner Say Hi**, patokan kuota mingguan per hari, **Mode Simulasi 1-Klik** (`/?demo=1`), penamaan otomatis akun ganda, **Mode Pocket** offline, hingga **Live Sync** dan **Web Push** terenkripsi.

[Bandingkan v0.10.0 dan v1.0.0](https://github.com/fajri-farid/your-next-reset/compare/v0.10.0...v1.0.0)

## [0.10.0] - 2026-12-26

Coba alur lengkap **YourNextReset** dalam 1 klik lewat mode simulasi aman tanpa menyentuh data perangkatmu, serta langsung bedakan nama saat menambah akun kedua dari platform yang sama.

### Ditambahkan

- **Mode simulasi interaktif 1-klik (`Lihat contoh simulasi`)**: Pengunjung baru di halaman utama maupun **Pocket** kini bisa langsung mengklik **Lihat contoh simulasi** (atau membuka tautan `/?demo=1` dan `/pocket?demo=1`) untuk menjajal 3 contoh akun realistis, jadwal reset seharian, **Global Reset**, voucher bonus, dan **Planner Say Hi**.
- **Banner sandbox & kontrol cepat tanpa menyimpan data**: Selama mode simulasi aktif, semua klik berjalan penuh di memori tanpa mengubah data lokal, **Live Sync**, maupun **Notifikasi**, dilengkapi tombol **Ulang contoh** dan **Mulai atur akunku** / **Kembali ke akunku** untuk keluar kapan saja.

### Ditingkatkan

- **Penamaan otomatis akun kedua pada platform yang sama**: Saat menambah akun berikutnya di platform yang sama lewat **Tambah Akun** atau tombol tambah cepat, nama bawaannya kini otomatis bernomor urut (seperti `Claude 2`, `ChatGPT 2`, `Antigravity 2`) agar langsung jelas di kartu utama, **Pocket**, judul tab, dan notifikasi — dan tetap bebas diganti kapan saja.

[Bandingkan v0.9.0 dan v0.10.0](https://github.com/fajri-farid/your-next-reset/compare/v0.9.0...v0.10.0)

## [0.9.0] - 2026-12-26

Sinkronkan rencana **Planner Say Hi** lintas perangkat, dapatkan pengingat otomatis pas jam Say Hi, dan mulai sesi langsung sekali ketuk dari halaman utama maupun **Pocket**.

### Ditambahkan

- **Notifikasi pengingat jam Say Hi**: Saat **Notifikasi** aktif, HP dan laptop otomatis mengingatkan tepat di jam _Say Hi_ (termasuk saat aplikasi ditutup lewat Web Push, sementara nama akun tetap di perangkat). Jika akun sudah lebih dulu dimulai sebelum waktunya, pengingat otomatis dibatalkan.
- **Tombol 1-klik & pengingat Kalender di hasil rencana**: Setiap baris _Say Hi_ kini menyediakan tombol **Buka & Say Hi** / **Mulai Say Hi**, penanda **Sudah dimulai** begitu sesi berjalan, serta menu **Pasang pengingat** ke **Google Calendar** atau unduh **`.ics`**.
- **Strip ringkas Rencana Say Hi di Pocket**: Rencana _Say Hi_ aktif tampil sebagai 1 baris tipis terlipat di bagian atas **Pocket** dengan tombol 1-ketuk **Say Hi** saat waktunya tiba, lalu bisa diketuk untuk melihat daftar lengkapnya.

### Ditingkatkan

- **Sinkron lewat Live Sync, cadangan JSON, & penomoran akun ganda**: Rencana _Say Hi_ kini otomatis ikut tersinkron lewat **Live Sync**, ikut tersimpan saat **Ekspor/Impor** cadangan, memindahkan rencana lama yang masih aktif tanpa kehilangan data, serta menjaga penomoran akun bernama sama (seperti `Claude (1)` dan `Claude (2)`).

[Bandingkan v0.8.1 dan v0.9.0](https://github.com/fajri-farid/your-next-reset/compare/v0.8.1...v0.9.0)

## [0.8.1] - 2026-12-25

Jaga judul tab browser dan notifikasi tetap kompak dengan jadwal reset terdekat, serta buat **Planner Say Hi** lebih ringan saat halaman dibuka lama.

### Ditingkatkan

- **Planner Say Hi lebih ringan & hemat baterai**: Bagian **Planner Say Hi** kini hanya menyegarkan tampilan saat berganti menit atau saat kamu mengubah jadwal, dan berhenti bekerja di latar belakang saat kosong, tertutup, atau tab tidak sedang dibuka.

### Diperbaiki

- **Judul tab browser ikuti jadwal reset terdekat**: Judul tab di halaman utama dan **Pocket** kini menampilkan sisa waktu **Global Reset** atau **Banked / Voucher** terjadwal yang lebih dekat dari timer normal, termasuk status `Soon` saat tinggal 30 menit atau kurang.
- **Notifikasi browser ikuti jadwal terdekat & tanpa alarm palsu**: Notifikasi saat tab terbuka kini mengingatkan jadwal **Global Reset** dan bonus terjadwal terdekat, tidak terpicu saat kamu menekan **Reset timer** secara manual, serta tidak mengulang alarm lama saat **Notifikasi** dinyalakan kembali.
- **Waktu buka limit saat voucher hangus lebih cepat**: Saat akun sedang kena limit dan ada voucher _on-demand_ yang hangus lebih awal daripada **Global Reset**, waktu buka kembali kini tetap mengikuti **Global Reset** terdekat.

[Bandingkan v0.8.0 dan v0.8.1](https://github.com/fajri-farid/your-next-reset/compare/v0.8.0...v0.8.1)

## [0.8.0] - 2026-12-25

Tentukan kapan perlu Say Hi di setiap akun AI sebelum mulai kerja.

### Ditambahkan

- Buka **Planner Say Hi** dan pilih **Tambah rencana**. Isi jam mulai kerja dan pilih akun untuk melihat saran jam Say Hi beserta perkiraan reset masing-masing.
- Planner mengikuti aturan reset dan kondisi timer tiap akun. Secara bawaan, targetnya satu jam sebelum reset saat kerja dimulai, dengan jeda 30 menit untuk akun dari platform yang sama jika memungkinkan.
- Pilih **Simpan rencana** untuk membuka kembali jadwal di browser yang sama. Rencana otomatis terhapus saat jam mulai kerja tiba.

## [0.7.0] - 2026-12-25

Atur pemakaian kuota mingguan dengan melihat berapa persen yang bisa kamu pakai per hari sampai reset.

### Ditambahkan

- Lihat patokan harian di kartu akun, daftar ringkas, dan **Pocket**. Jika sisa kuota `30%` dan reset dalam 2 hari 12 jam, patokannya `≈12% per hari`.
- Saat reset tinggal kurang dari 24 jam, lihat persentase yang tersisa sampai reset. Catatan kuota berumur 12 jam atau lebih menampilkan kapan terakhir diperbarui.

## [0.6.3] - 2026-12-19

Perkuat perlindungan keamanan browser & **Live Sync**, tingkatkan keandalan layanan notifikasi latar belakang saat trafik ramai, dan perbarui dependensi patch terbaru.

### Ditambahkan

- **Perlindungan Header Keamanan Browser (CSP & HSTS)**: Menambahkan header `Content-Security-Policy` dan `Strict-Transport-Security` untuk membantu melindungi kunci **Live Sync** serta token notifikasi yang tersimpan di browser.
- **Aturan Keamanan Firestore Resmi (`firestore.rules`)**: Menyertakan file aturan Firestore resmi di repository yang memisahkan otorisasi tulis (`syncRoomAuth`) agar tidak bisa dibaca browser serta membatasi masa berlaku room maksimal 91 hari (aplikasi menetapkan 90 hari).

### Ditingkatkan

- **Ketahanan Layanan Notifikasi Latar Belakang**: Pembatasan laju permintaan kini dipisah per pemanggil sebelum membaca isi permintaan, antrean besar dipecah otomatis agar tidak melampaui batas batch, pemeliharaan harian mendukung pagination lintas halaman, dan langganan perangkat yang ditolak permanen langsung dibersihkan.
- **Pembaruan Patch & Pengecekan Keamanan**: Memperbarui **Next.js** (`16.5.3`) dan **Tailwind CSS** (`4.3.5`) serta memperluas pemindaian keamanan repo publik agar mencakup `docs/`, `vercel.json`, `firestore.rules`, dan semua varian header private key PEM.

[Bandingkan v0.6.2 dan v0.6.3](https://github.com/fajri-farid/your-next-reset/compare/v0.6.2...v0.6.3)

## [0.6.2] - 2026-12-19

Jaga notifikasi tetap sinkron dari **Pocket**, perluas pembacaan **Smart Paste** untuk desimal & zona waktu, dan perbaiki celah kuota mingguan serta notifikasi latar belakang.

### Ditambahkan

- **Sinkron Notif Web Push dari Pocket**: Memulai timer, menandai limit, atau mengubah waktu dari **Pocket** kini ikut memperbarui jadwal notifikasi latar belakang dan label akun di perangkat meski tab utama ditutup.
- **Smart Paste Durasi Desimal & Zona Waktu**: Tempel teks seperti `Resets in 1.5h`, `Reset dalam 1,5 jam`, `4:00 PM UTC`, `10:00 AM PST`, atau `Besok 07:00 WIB` kini dibaca dan dikonversi akurat ke jam lokal perangkat.
- **Pembaruan Otomatis Langganan Push**: Notifikasi latar belakang kini otomatis memperbarui langganan saat browser memutar token push di belakang layar.

### Diperbaiki

- **Jadwal Mingguan Terdekat di Pocket**: Kartu akun di **Pocket** kini menampilkan waktu reset mingguan yang lebih cepat saat **Global Reset** atau **Banked / Voucher** aktif (selaras dengan halaman utama).
- **Lepas Kunci Kuota Mingguan `0%`**: Menghapus angka sisa kuota mingguan setelah sempat disetel ke `0%` kini langsung melepas status `HIT LIMIT` mingguan.
- **Pertahankan Aturan Mingguan Saat Edit Akun**: Mengubah nama atau tautan akun di form **Edit** tidak lagi menimpa aturan durasi mingguan kustom kembali ke `7` hari.
- **Teks `$` & Coba Ulang Notifikasi**: Nama akun dengan karakter `$` kini tampil utuh pada notifikasi, dan kegagalan pendaftaran awal Service Worker bisa langsung dicoba ulang tanpa perlu memuat ulang halaman.

[Bandingkan v0.6.1 dan v0.6.2](https://github.com/fajri-farid/your-next-reset/compare/v0.6.1...v0.6.2)

## [0.6.1] - 2026-12-19

Buat **YourNextReset** terasa lebih ringan dipakai seharian, lebih stabil saat sinkron lintas perangkat, dan lebih rapi saat tautan dibagikan atau terjadi kendala halaman.

### Ditambahkan

- **Halaman Pemulihan & 404 yang Rapi**: Jika terjadi kendala tak terduga atau tautan yang dibuka tidak ditemukan, kini muncul layar pemulihan yang jelas dengan tombol langsung kembali ke **Tracker** atau **Pocket** tanpa kehilangan timer yang tersimpan di perangkat.
- **Pratinjau Tautan Khusus `/pocket` & `/changelog`**: Membagikan tautan **Pocket** atau **Changelog** kini menampilkan judul dan keterangan yang sesuai dengan halamannya.

### Ditingkatkan

- **Tampilan Timer Lebih Ringan di HP & Laptop**: Hitung mundur 1-detik kini hanya memperbarui area kartu dan jadwal aktif tanpa memuat ulang seluruh halaman, sementara tampilan QR **Live Sync** baru dimuat saat kamu membuka **Sinkron**.
- **Koneksi Live Sync Lebih Tenang**: Memperbarui timer atau menarik data kini tidak lagi memutus lalu menyambungkan ulang koneksi **Live Sync** di belakang layar.

### Diperbaiki

- **Ringkasan Pocket Ikut Menghitung Global Reset**: Jumlah status akun di bar atas **Pocket** kini ikut memperhitungkan jadwal **Global Reset** yang aktif.
- **Keamanan Edit Offline & Putus Sesi Live Sync**: Perubahan lokal saat sinyal sempat putus terlindungi agar tidak tertimpa lebih awal saat menyambung kembali, dan menekan **Putuskan** saat proses sinkron berjalan tidak lagi menghidupkan ulang sesi lama.

[Bandingkan v0.6.0 dan v0.6.1](https://github.com/fajri-farid/your-next-reset/compare/v0.6.0...v0.6.1)

## [0.6.0] - 2026-12-19

Dapatkan notif reset di HP dan laptop walau **YourNextReset** sedang ditutup.

### Ditambahkan

- **Notif Saat Aplikasi Ditutup**: Ketuk **Notifikasi** untuk dapat pemberitahuan 5 menit sebelum kuota sesi atau mingguan reset, lalu sekali lagi saat kuota sudah siap dipakai.
- **Notif Global Reset, Bonus & Voucher**: Notif juga mencakup **Global Reset**, bonus reset terjadwal, serta voucher yang belum dipakai dan akan hangus dalam 24 jam.
- **Notif Lintas Perangkat lewat Live Sync**: Saat **Live Sync** aktif, memulai sesi di laptop ikut menjadwalkan notif untuk HP (dan sebaliknya) pada semua perangkat di ruang sync yang sudah mengaktifkan **Notifikasi**.
- **Nama Akun Tetap di Perangkat**: Notif menampilkan nama akunmu, tetapi nama akun tidak pernah dikirim ke server.

### Ditingkatkan

- **Panduan iPhone**: Di iPhone, tambahkan YourNextReset ke **Layar Utama**, buka dari ikonnya, lalu ketuk **Notifikasi**.
- **Notif Tab Terbuka di iPhone & Android**: Notif saat tab terbuka kini juga muncul di aplikasi Layar Utama iPhone dan Android.

[Bandingkan v0.5.1 dan v0.6.0](https://github.com/fajri-farid/your-next-reset/compare/v0.5.1...v0.6.0)

## [0.5.1] - 2026-12-13

Jaga **Pocket** dan **Live Sync** agar tidak menimpa timer yang lebih baru dari perangkat lain.

### Ditambahkan

- **Pilihan Aman Saat Segarkan di Pocket**: Di **Pocket**, jika perangkat ini masih punya perubahan yang belum terkirim saat kamu menekan **Segarkan**, kini muncul pilihan **Ambil terbaru**, **Kirim layar ini**, atau **Batal** agar data tidak saling menimpa tanpa sengaja.

### Diperbaiki

- **Tombol Segarkan Khusus Ambil Data Terbaru**: Menekan **Segarkan** di **Pocket** kini hanya mengambil data terbaru dari ruang sync dan tidak lagi diam-diam mengirim data lama dari layar saat ini.
- **Cek Data Terbaru Dulu Saat Buka Ulang**: Membuka ulang **Pocket** atau menyalakan kembali layar HP kini mengecek apakah ada pembaruan dari perangkat lain lebih dulu sebelum mengirim perubahan otomatis.
- **Tetap Akurat Walau Jam HP & Laptop Selisih Detik**: **Live Sync** tetap sinkron meski jam HP dan komputer berbeda beberapa detik, menjaga jendela mini **Pocket** tetap selaras dengan tab utama, serta mendeteksi perubahan **Global Reset** dengan andal.

[Bandingkan v0.5.0 dan v0.5.1](https://github.com/fajri-farid/your-next-reset/compare/v0.5.0...v0.5.1)

## [0.5.0] - 2026-12-13

Catat sisa kuota AI tiap akun dan lihat akun mana yang siap dipakai berikutnya saat estafet.

### Ditambahkan

- **Catat Sisa Kuota Sesi & 7-Hari (`Sisa %`)**: Gunakan tombol **Sisa %** pada kartu akun atau di **Pocket** untuk mencatat persentase sisa kuota sesi pendek dan 7-hari secara terpisah.
- **Tempel Persentase & Waktu Reset Sekaligus**: Di **Atur Jam**, tempel teks persentase pemakaian beserta waktu reset dari aplikasi AI. Pratinjau otomatis mengubah persentase _terpakai_ (`% used`) menjadi _sisa kuota_ sebelum kamu menyimpan.
- **Saran Akun Estafet Berikutnya**: Saat kuota salah satu akun menipis atau kena limit, strip estafet menyarankan akun terbaik berikutnya. Jika semua akun sedang cooldown, ditampilkan waktu buka kembali paling awal yang diketahui.

### Ditingkatkan

- **Kunci Akun Mengikuti Batas Terlama**: Jika limit sesi dan limit mingguan sama-sama habis, akun tetap terkunci sampai keduanya pulih, dan **Jadwal Hari Ini** ikut memperhitungkan limit mingguan saat menyusun sesi berikutnya.
- **Reset Kuota Lama Otomatis**: Setelah jendela reset selesai, catatan persentase kuota lama otomatis dibersihkan agar siap diisi ulang, sedangkan limit mingguan tanpa jam reset tetap ditandai terkunci.

[Bandingkan v0.4.0 dan v0.5.0](https://github.com/fajri-farid/your-next-reset/compare/v0.4.0...v0.5.0)

## [0.4.0] - 2026-12-12

Pantau sisa kuota AI kamu lebih cepat lewat mode **Pocket** (`/pocket`) — tampilan ringkas ramah HP dan jendela mini desktop untuk aksi paling penting dalam satu ketukan.

### Ditambahkan

- **Mode Pocket (`/pocket`) untuk HP & Jendela Mini Desktop**: Klik tombol **Pocket** di header untuk membuka tampilan ringkas tanpa distraksi, atau klik ikon panah di sebelahnya pada desktop untuk membukanya sebagai jendela mini mengambang di samping layar kerjamu.
- **Kartu Timer Cepat Ramah Jempol**: Setiap akun langsung menampilkan status, hitung mundur besar, bilah progres sesi, jam reset, dan jadwal 7-hari (jika aktif) beserta tombol 1-ketuk (**Mulai Timer**, **Hit Limit**, **Sudah siap**, **Reset timer**, dan **Atur Jam**).
- **Tombol Segarkan 2-Arah**: Tekan **Segarkan** di bar atas Pocket untuk sekaligus mengambil pembaruan terbaru dari perangkat lain dan mengirim perubahan yang baru kamu buat (tetap berjalan rapi untuk menyegarkan data lokal bila belum terhubung ke ruang sync).
- **Jaga Layar Tetap Menyala**: Aktifkan ikon cangkir di bar atas Pocket agar layar HP tidak otomatis mati saat dipakai sebagai jam meja pemantau kuota (mengikuti dukungan browser perangkat).

## [0.3.0] - 2026-12-12

Pantau **Global Reset** dan **Banked / Voucher Reset** agar kamu langsung tahu waktu reset terdekat dan bisa memaksimalkan kuota sebelum hangus.

### Ditambahkan

- **Jadwal Global Reset (Input 1× untuk Banyak Akun)**: Klik tombol **Global Reset** di atas daftar akun untuk mencatat reset global per platform (**Claude**, **ChatGPT**, **Gemini Antigravity**) atau **Semua akun** dengan cakupan `7h + 5j`, `5j saja`, atau `7h saja`. Selama ada jadwal aktif, strip ringkas otomatis muncul di bagian atas.
- **Banked & Voucher Reset per Akun**: Klik ikon tiket pada kartu akun untuk menambah **Voucher** atau **Banked** dalam 2 pilihan waktu: **Jam pasti** (terjadwal) atau **Pakai kapan saja** (plus opsional tanggal hangus dan tombol **Tandai dipakai**).
- **Countdown Otomatis Pakai Waktu Terdekat**: Kartu akun membandingkan timer normal dengan jadwal Global Reset dan Banked/Voucher yang aktif lalu menyorot waktu terdekat beserta pembanding jadwal normalnya. Fitur ini hanya sebagai penanda, jadi timer normal tidak akan berubah otomatis saat entri lewat atau hangus.
- **Penanda Reset Khusus di Jadwal Hari Ini**: Jika ada Global Reset atau Banked/Voucher yang jatuh hari ini, pin pengingatnya langsung tampil di bagian **Jadwal Hari Ini**.

### Ditingkatkan

- **Tampilan Pill 1 Baris, Tab Tersimpan/Tambah & Tempel Teks Cepat**: Kartu akun dan **Jadwal Hari Ini** hanya menampilkan pill terdekat untuk Global dan Banked/Voucher lengkap dengan badge ikon `+N` yang bisa diklik untuk langsung melihat daftar lengkapnya. Modal Global Reset dan Banked/Voucher memisahkan tab **Tersimpan** dan **Tambah**, mendukung **Tempel teks reset dari aplikasi** (mis. `Besok 07:00`, `15 Des 07:00`, atau `Reset dalam 1hari 4j`), otomatis menghapus entri yang hangus/terpakai setelah > 24 jam, serta menampilkan peringatan batas kapasitas saat daftar penuh.

## [0.2.1] - 2026-12-10

Live Sync lintas perangkat lebih andal dengan tombol manual **Ambil terbaru** / **Kirim data ini** serta info waktu real **Terakhir dikirim** & **Terakhir sinkron**.

### Ditambahkan

- **Tombol Sync Manual (Ambil terbaru & Kirim data ini)**: Buka **Live Sync** di header lalu pakai **Ambil terbaru** untuk menarik data cloud terbaru atau **Kirim data ini** untuk memastikan data perangkat saat ini langsung terkirim ke perangkat lain.
- **Waktu Real Terakhir Dikirim & Terakhir Sinkron**: Modal **Live Sync** kini menampilkan jam asli **Terakhir dikirim** dan **Terakhir sinkron** secara terpisah (tersimpan lintas reload) agar kamu tidak bingung kapan data benar-benar berubah.

### Ditingkatkan

- **Auto-Sync Lebih Hemat & Responsif**: Koneksi realtime otomatis dijeda setelah 60 detik di background lalu tersambung ulang saat tab dibuka kembali, dan perubahan cepat digabungkan menjadi satu kiriman agar lebih hemat kuota serta baterai.
- **Status Koneksi Jujur di Modal Sync**: Badge status di dalam modal **Live Sync** kini menampilkan kondisi sebenarnya (**Live**, **Menyinkron**, **Offline**, atau **Kendala sync**).

### Diperbaiki

- **Anti Timpa Data Lama Saat Reload**: Membuka ulang atau me-reload perangkat lain tidak lagi menimpa perubahan terbaru di cloud dengan data lokal lama.
- **Toleran Beda Jam Antar Perangkat & Flush Sebelum Tutup Tab**: Perubahan dari perangkat lain tetap diterima meski jam lokal antar perangkat sedikit berbeda, dan perubahan cepat langsung dikirim sebelum tab ditutup atau layar dikunci.

## [0.2.0] - 2026-12-06

Pengingat jadwal reset 1-klik ke Google Calendar / `.ics` dan notifikasi browser desktop.

### Ditambahkan

- **Pengingat 1-Klik ke Google Calendar & `.ics`**: Klik ikon kalender di kartu akun aktif/limit untuk langsung menambah jadwal reset ke **Google Calendar** atau mengunduh file **Apple / Outlook (`.ics`)** agar alarm HP tetap bunyi tepat waktu walau browser ditutup dan offline.
- **Notifikasi Browser Desktop**: Aktifkan tombol **Notifikasi** di atas daftar akun untuk menerima peringatan langsung di browser saat kuota berubah menjadi `READY` atau memasuki `RESET SOON`.

## [0.1.1] - 2026-12-05

Dukungan install sebagai aplikasi (PWA), pratinjau kartu tautan saat dibagikan, dan ikon tab browser yang mengikuti tema terang/gelap.

### Ditambahkan

- **Bisa dipasang sebagai aplikasi (PWA)**: Menambahkan manifest web app dan set ikon lengkap (`192px`, `512px`, maskable, serta ikon Apple) agar YourNextReset tampil rapi saat ditambahkan ke layar utama HP maupun desktop.
- **Pratinjau tautan di media sosial & chat**: Menambahkan gambar dan metadata OpenGraph serta Twitter Card sehingga tautan YourNextReset menampilkan kartu pratinjau saat dibagikan.

### Ditingkatkan

- **Favicon mengikuti tema Terang/Gelap**: Ikon di tab browser otomatis berganti menyesuaikan tema yang aktif saat kamu menekan tombol ganti tema atau saat tema sistem perangkat berubah.

## [0.1.0] - 2026-12-05

Sinkronkan timer kuota AI kamu secara langsung antara laptop, HP, dan perangkat lain tanpa perlu bikin akun.

### Ditambahkan

- **Live Sync tanpa login**: Buka **Sinkron** di header lalu pilih **Mulai di sini** untuk membuat ruang sinkron terenkripsi langsung di browser. Kunci enkripsi hanya tersimpan di perangkat kamu sendiri.
- **Hubungkan cepat lewat QR Code, Tautan Sync, atau Kode Sync**: Scan QR Code pakai kamera HP, atau klik **Salin Tautan** / **Salin Kode** lalu pilih **Gabung ruang** di perangkat lain untuk sinkronisasi langsung dua arah.
- **Pilihan aman saat pertama kali gabung**: Kalau perangkat yang baru gabung sudah punya timer sendiri, kamu bisa pilih mau **Pakai data ruang sync** atau **Pertahankan perangkat ini** supaya data tidak tertimpa tanpa sengaja.
- **Status sinkron di header & tetap jalan saat offline**: Lihat status koneksi sekilas (**Sinkron**, **Tersinkron**, **Menyinkron**, **Offline**) di header. Perubahan saat offline tetap tersimpan lokal lalu otomatis tersinkron begitu koneksi balik, dan kamu bisa klik **Putuskan** kapan saja.
- **Cadangan offline (Ekspor / Impor)**: Unduh (**Ekspor**) atau pulihkan (**Impor**) file cadangan langsung dari jendela **Live Sync**, termasuk kalau aplikasi dijalankan dalam mode lokal saja.

### Ditingkatkan

- **Navigasi cepat ke Jadwal Hari Ini & layout banyak akun**: Tambah tombol pintas **Jadwal Hari Ini** di atas daftar akun (plus tombol **Akun** di bagian jadwal untuk balik ke atas) serta klik strip bawah kartu akun untuk langsung loncat ke jadwalnya di HP. Saat akun sudah 3 atau lebih, tersedia tampilan **Daftar ringkas** dan filter platform agar tetap mudah dipindai.

## [0.0.1] - 2026-12-05

Cek kapan kuota AI 5-jam dan 7-hari kamu reset lagi hari ini di satu halaman simpel. Tersimpan di browser, tanpa login.

### Ditambahkan

- **Pantau banyak akun 5-jam & 7-hari**: Tambahkan satu atau lebih akun Claude, ChatGPT, dan Gemini Antigravity dengan aturan 5-jam dan 7-hari siap pakai yang bisa diubah kapan saja.
- **Empat status akun yang jujur**: Lihat status `READY`, `ACTIVE`, `RESET SOON`, dan `HIT LIMIT` sekilas, tanpa timer yang mulai ulang sendiri saat waktunya habis.
- **Atur waktu reset dengan cepat**: Mulai timer lewat **Buka & Mulai** atau **Mulai Timer**, atau buka **Atur Jam** untuk tempel teks reset dari aplikasi AI, pilih waktu mulai cepat (`Baru saja`, `15m lalu`, `30m lalu`, `1j lalu`), atau atur tanggal & jam **Reset 7-Hari** langsung.
- **Jadwal hari ini sampai jam tidur**: Lihat sisa sesi reset yang masih muat sebelum **Batas tidur** kamu (dilengkapi tombol info singkat), dan jadwal otomatis bergeser kalau sesi berikutnya mulai telat.
- **Mode Terang/Gelap & Bahasa EN/ID**: Mengikuti tema perangkat dengan tombol ganti di header, bisa ganti bahasa antara English dan Bahasa Indonesia kapan saja, plus sisa waktu aktif tampil di judul tab browser.
