# Kasir Modern (Multi-Cabang PWA & Offline-First)

Aplikasi Point of Sale (POS) modern berbasis **SvelteKit**, **TypeScript**, dan **Tailwind CSS** dengan arsitektur fullstack di **Cloudflare Pages & Functions**. Dirancang khusus dengan pendekatan **Offline-First**, sehingga transaksi operasional kasir tetap berjalan lancar tanpa koneksi internet dan otomatis tersinkronisasi saat perangkat kembali online.

---

## 🚀 Fitur Utama

### 1. Pembagian Peran Pengguna (RBAC)
- **Peran Admin**:
  - Mengelola data master pengguna (tambah kasir, ubah status, penugasan cabang, reset PIN, hapus user).
  - Memantau log aktivitas kasir dan performa cabang secara real-time.
  - Mengelola dan memantau pengeluaran operasional lintas semua cabang toko.
  - Mengakses laporan penjualan komprehensif lintas semua cabang dengan analitik eksekutif dan laba bersih.
  - **Aturan Proteksi**: Admin **tidak dapat** mengakses entri transaksi kasir.
- **Peran Kasir**:
  - Antarmuka POS cepat & responsif untuk input transaksi kasir.
  - Pencarian produk instan berdasarkan nama, kategori, SKU, atau barcode scanner.
  - Pengurangan stok inventaris lokal seketika saat transaksi berhasil.
  - Cetak struk nota belanja siap cetak (*Thermal Receipt* ukuran 58mm / 80mm).
  - Manajemen produk & penyesuaian stok cabang.
  - Riwayat transaksi harian dan filter omset per cabang.
  - Pencatatan dan pengelolaan pengeluaran/beban operasional minimarket pada cabang penugasannya.
  - Mengakses laporan komprehensif untuk cabang penugasannya.
  - **Aturan Proteksi**: Kasir **tidak memiliki** akses ke panel administrasi sistem.

### 2. Autentikasi Dua Lapis: Toko (Perangkat) & Operator (Shift)

Aplikasi memisahkan dua hal yang berbeda — **perangkat/toko** dan **orang** — sehingga pergantian kasir tidak memerlukan login ulang.

- **Lapis 1 — Inisialisasi Toko/Perangkat**: sekali per perangkat. Mengikat terminal ke satu cabang (`device`), membuat sesi server berjenis `device`, dan menarik data cabang. Terminal tidak terikat pada satu orang.
  - *Penyiapan Awal*: bila sistem masih kosong, perangkat pertama membuat **admin pertama + cabang pertama + perangkat pertama** sekaligus.
  - *Inisialisasi Perangkat*: bila cabang sudah ada, cukup pilih cabang (atau buat cabang baru) lalu aktifkan perangkat.
- **Lapis 2 — Operator/Kasir (Shift)**: per pergantian kasir. Operator memilih namanya, memasukkan **PIN pribadi**, dan mengisi setoran awal untuk membuka shift. Identitas operator inilah yang tercatat pada setiap transaksi (`cashier_id`/`user_id`).
  - Menutup shift (Z-Report) melepas operator; kasir berikutnya cukup membuka shift baru.
  - Lapisan PIN per orang tetap menjaga akuntabilitas meski tidak ada "login" terpisah.
- **Pintu Admin**: terpisah dari alur di atas. Admin masuk dengan username + PIN khusus di layar inisialisasi untuk mengelola pengguna dan memantau aktivitas; admin tidak mengakses entri transaksi.

> Ringkasnya: **login = inisialisasi perangkat ke cabang**, sedangkan **shift = identitas operator** (pola Square/Loyverse/Pawoon).

### 3. Pengelolaan Pengeluaran Operasional (Expense Management)
- **Kategori Beban Minimarket Lengkap**:
  - Tagihan Listrik, Air & Internet (PLN, PDAM, WiFi).
  - Gaji & Upah Karyawan (kasir, staf gudang, lembur).
  - Sewa Tempat & Bangunan (ruko, kios, retribusi tempat).
  - Kebersihan & Sanitasi (sapu, pel, sabun cuci, pewangi ruangan, trash bag).
  - Kantong Plastik & Kertas Struk Thermal Kasir.
  - Perawatan & Servis Perlengkapan (AC minimarket, showcase chiller, freezer, rak).
  - Transportasi & Logistik (bensin kirim stok, kurir, parkir).
  - Konsumsi & Operasional Harian (air galon toko, konsumsi piket).
  - Biaya Operasional Lainnya.
- **Fitur Pengeluaran**:
  - Catat beban baru lengkap dengan tanggal, cabang, kategori, nominal, deskripsi, penerima/vendor, dan nomor bukti struk.
  - Edit dan hapus pengeluaran dengan konfirmasi.
  - Pencarian dan filter instan berdasarkan kata kunci, kategori, cabang, dan rentang tanggal.
  - Ekspor rekap biaya operasional ke format file CSV/Excel.
  - Dukungan Offline-First: pencatatan tetap dapat dilakukan saat internet terputus dan otomatis tersinkronisasi saat kembali terhubung.

### 3. Halaman Laporan Komprehensif (Analitik Bisnis & Laba Bersih)
- **Ringkasan Finansial Eksekutif**:
  - Total omset pendapatan (gross revenue), estimasi laba kotor (*gross profit*), dan persentase gross margin.
  - Total pengeluaran operasional minimarket dalam periode terpilih.
  - Perhitungan Laba Bersih Toko (*Net Profit* = Laba Kotor - Beban Operasional) dan persentase *Net Margin*.
- **Rincian Alokasi Beban**:
  - Visualisasi distribusi pengeluaran per kategori operasional lengkap dengan nominal, progress bar, dan persentase beban.
- **Filter Fleksibel & Kustomisasi Periode**:
  - Presets tanggal instan: Hari Ini, Kemarin, 7 Hari Terakhir, 30 Hari Terakhir, Bulan Ini, serta Rentang Tanggal Kustom.
  - Filter cabang toko (otomatis terkunci untuk kasir sesuai cabang penugasan; bebas dipilih atau semua cabang untuk admin).
  - Filter metode pembayaran (Semua, Tunai, QRIS Dinamis, Transfer Bank).
- **Ringkasan Metrik Finansial (Executive KPIs)**:
  - Total omset pendapatan (gross revenue), estimasi laba kotor (*gross profit*), dan persentase profit margin.
  - Total transaksi yang diselesaikan & rata-rata nilai transaksi (*Average Order Value* / AOV).
  - Total kuantitas item terjual, akumulasi diskon yang diberikan, dan pajak restoran (PB1).
- **Filter Fleksibel & Kustomisasi Periode**:
  - Presets tanggal instan: Hari Ini, Kemarin, 7 Hari Terakhir, 30 Hari Terakhir, Bulan Ini, serta Rentang Tanggal Kustom.
  - Filter cabang toko (otomatis terkunci untuk kasir sesuai cabang penugasan; bebas dipilih atau semua cabang untuk admin).
  - Filter metode pembayaran (Semua, Tunai, QRIS Dinamis, Transfer Bank).
- **Distribusi & Visualisasi Tren**:
  - Analisis distribusi metode pembayaran (*payment breakdown*) lengkap dengan nominal, persentase kontribusi, dan progress bar.
  - Grafik batang tren omset harian (*daily revenue trend*) interaktif dengan tooltip detail transaksi.
  - Analisis penjualan per kategori produk.
  - Peringkat produk terlaris (*Top 8 Selling Products*) beserta kuantitas, kontribusi omset, dan laba kotor.
- **Ekspor & Cetak Laporan**:
  - Unduh **laporan lengkap siap cetak dalam format PDF A4** (*Unduh PDF*): kop toko, ringkasan eksekutif (omset, laba kotor, biaya operasional, laba bersih), distribusi metode pembayaran, penjualan per kategori, produk terlaris, rincian biaya, dan tabel rincian transaksi — lengkap dengan nomor halaman serta kolom tanda tangan.
  - **Cetak Laporan** membuka pratinjau cetak PDF yang sama, sehingga hasil cetak konsisten dengan berkas yang diunduh (memakai viewer PDF bawaan browser).
  - Unduh rekapitulasi data penjualan ke file CSV/Excel (*Ekspor CSV*).
  - Bekerja secara penuh baik dalam mode offline (*IndexedDB*) maupun online (*Cloudflare D1 Backend*) — berkas PDF dibentuk di perangkat, jadi tidak butuh internet.

### 2. Arsitektur Offline-First & Mekanisme Sinkronisasi
- **Penyimpanan Lokal (IndexedDB via Dexie.js)**:
  - Seluruh data cabang, pengguna, produk, dan transaksi disimpan di browser perangkat lokal.
  - Aplikasi dapat dibuka dan digunakan sepenuhnya tanpa internet.
- **Service Worker PWA (Progressive Web App)**:
  - Caching aset statis (HTML, CSS, JS, aset grafis) sehingga aplikasi dapat di-install di Desktop, Tablet, atau Android/iOS.
- **Engine Sinkronisasi Otomatis**:
  - Event listener `online` dan `offline` browser.
  - Antrean perubahan (*sync queue*) dengan resolusi konflik berbasis *timestamp* dan *versioning*.
  - Sinkronisasi dua arah untuk seluruh entitas — termasuk `device` (perangkat/terminal) — sehingga perangkat baru yang dibuat offline tetap muncul di server dan sebaliknya.
  - Indikator status jaringan visual: Badge Online (Hijau), Offline (Merah), dan jumlah transaksi tertunda (*pending count*).
  - Tombol manual *“Sinkronkan Sekarang”* serta auto-sync di latar belakang.

---

## 📂 Struktur Direktori Proyek

```
kasir-modern/
├── schema.sql                 # Skema D1 SQLite Cloudflare (Tabel & Indeks)
├── wrangler.jsonc             # Konfigurasi Cloudflare Pages & D1 Database
├── vite.config.ts             # Konfigurasi Vite, Tailwind CSS v4 & Cloudflare Adapter
├── src/
│   ├── app.html               # Shell HTML & Web Manifest link
│   ├── app.css                # Styling Tailwind CSS & Struk Thermal Printer
│   ├── service-worker.ts      # Service Worker PWA untuk offline caching
│   ├── worker-configuration.d.ts # TypeScript types untuk Cloudflare Bindings (D1)
│   ├── lib/
│   │   ├── types/             # Definisi tipe TypeScript domain POS
│   │   ├── db/                # Inisialisasi Dexie IndexedDB & Seeding Data Awal
│   │   ├── stores/            # Reactive State Manajemen (Svelte 5 Runes) & Sesi Auth
│   │   ├── sync/              # Engine Sinkronisasi Offline-First & Queue Manager
│   │   ├── report/            # Pembangun PDF laporan (pdf.ts: A4 siap cetak, jsPDF + autotable)
│   │   └── components/        # Komponen UI Modular:
│   │       ├── Navbar.svelte           # Header navigasi, indikator jaringan & sync
│   │       ├── LoginScreen.svelte      # Inisialisasi perangkat/toko & pintu Admin
│   │       ├── OperatorLock.svelte     # Layar buka shift operator (pilih nama + PIN)
│   │       ├── CashierPOS.svelte       # Antarmuka kasir utama & katalog
│   │       ├── CashierProducts.svelte  # Kelola produk & stok cabang
│   │       ├── CashierHistory.svelte   # Riwayat nota & rekap harian
│   │       ├── ComprehensiveReport.svelte # Halaman laporan komprehensif & analitik POS
│   │       ├── ReceiptModal.svelte     # Modal struk belanja thermal
│   │       ├── AdminUsers.svelte       # Manajemen user & kasir
│   │       └── AdminMonitoring.svelte  # Dashboard monitoring kasir real-time
│   └── routes/
│       ├── +layout.svelte     # Layout root, seeding DB & inisialisasi state
│       ├── +page.svelte       # Router dua lapis: inisialisasi perangkat → shift operator / mode admin
│       └── api/
│           ├── auth/          # Endpoint sesi: bootstrap, device (toko), login (admin), logout, status
│           ├── reports/       # Endpoint agregasi laporan komprehensif D1
│           └── sync/          # Endpoint Cloudflare Pages Functions (+server.ts)
```

---

## 🛠️ Panduan Menjalankan Proyek Secara Lokal

1. **Clone & Masuk ke Direktori**:
   ```bash
   cd kasir-modern
   ```

2. **Install Dependensi**:
   ```bash
   npm install
   ```

3. **Jalankan Development Server**:
   ```bash
   npm run dev
   ```
   Buka peramban pada alamat `http://localhost:5173`.

4. **Cek Tipe & Kompilasi**:
   ```bash
   npm run check
   ```

5. **Build untuk Produksi**:
   ```bash
   npm run build
   ```

6. **Preview Runtime Cloudflare Pages Functions Secara Lokal**:
   ```bash
   npm run preview
   ```
   Akan menjalankan `wrangler pages dev .svelte-kit/cloudflare` dengan emulasi runtime Pages Functions dan database lokal.

---

## 🔑 Akun Bawaan & Cara Masuk

Sistem tidak lagi menanam akun demo. Saat pertama kali dijalankan, perangkat menampilkan **Penyiapan Awal** dan pemilik membuat akun admin pertama, cabang pertama, dan perangkat pertama sekaligus.

| Peran | Cara Masuk | Keterangan |
|---|---|---|
| **Admin** | Pintu Admin di layar inisialisasi perangkat (username + PIN) | Dibuat saat Penyiapan Awal; kelola user & monitoring real-time |
| **Kasir** | Buka **Shift** di perangkat toko (pilih nama + PIN pribadi) | Dibuat admin lewat menu *Kelola Pengguna*; tidak "login" terpisah |

Alur singkat:
1. **Penyiapan Awal** — isi nama, username, dan PIN admin, lalu kode/nama cabang pertama dan nama perangkat.
2. Setelah tersimpan, pemilik langsung berada di **mode Admin** untuk menambah akun kasir.
3. Menutup mode Admin mengembalikan layar ke **buka shift operator**. Kasir memilih namanya, memasukkan PIN pribadi, dan mengisi setoran awal untuk mulai bertransaksi.

> **Catatan autentikasi dua lapis:** akun **Admin** masuk melalui pintu Admin (username + PIN) di layar inisialisasi perangkat. Akun **Kasir** tidak lagi "login" secara terpisah — mereka mengidentifikasi diri saat **membuka shift** dengan memilih nama lalu memasukkan PIN pribadi.

---

## ☁️ Deployment ke Cloudflare Pages Functions

Proyek ini telah dikonfigurasi menggunakan `@sveltejs/adapter-cloudflare` yang secara otomatis mengompilasi rute dan server endpoints ke **Cloudflare Pages Functions** (`_worker.js` dan `_routes.json`).

### Opsi A: Deploy Langsung via CLI (Wrangler)

1. **Inisialisasi Database D1 di Cloudflare**:
   ```bash
   npx wrangler d1 create kasir_modern_db
   ```
   Salin `database_id` yang dihasilkan ke dalam file `wrangler.jsonc`:
   ```jsonc
   "d1_databases": [
     {
       "binding": "DB",
       "database_name": "kasir_modern_db",
       "database_id": "<ID_DATABASE_ANDA>"
     }
   ]
   ```

2. **Terapkan Skema Database**:
   ```bash
   npx wrangler d1 execute kasir_modern_db --remote --file=./schema.sql
   ```

3. **Build & Deploy ke Cloudflare Pages**:
   ```bash
   npm run deploy
   ```
   Perintah ini akan menjalankan `vite build` dan `wrangler pages deploy .svelte-kit/cloudflare`.

### Opsi B: Deploy Otomatis via Cloudflare Dashboard (Git Integration)

1. Sambungkan repositori Git Anda ke **Cloudflare Dashboard > Workers & Pages > Create application > Pages > Connect to Git**.
2. Konfigurasi build setting:
   - **Framework preset**: `SvelteKit`
   - **Build command**: `npm run build`
   - **Build output directory**: `.svelte-kit/cloudflare`
   - **Root directory**: `/` (atau lokasi root proyek)
3. Di tab **Settings > Functions > D1 database bindings**:
   - Tambahkan binding dengan nama variabel **`DB`**, pilih database D1 `kasir_modern_db`.
4. Jalankan deployment. Cloudflare Pages akan otomatis mendeteksi Pages Functions dan mendeploy aplikasi kasir PWA Anda secara global.

### Zona waktu nota
Di menu cabang, admin dapat memilih WIB, WITA, WIT, atau mengikuti jam perangkat kasir (bawaan untuk cabang lama). Setelah sinkronisasi, nomor nota baru mengikuti zona tersebut termasuk saat offline. Waktu transaksi tetap disimpan dalam UTC. Kolom opsional `branches.timezone` ditambahkan otomatis saat server memeriksa skema D1.

### Pengujian kasir
Gunakan Node.js 24 dan jalankan `npm ci`. Jalankan `npm test` untuk menguji nomor nota dan sinkronisasi penjualan dengan SQLite lokal. Untuk menguji pembayaran tunai offline di browser, jalankan `npx playwright install chromium` lalu `npm run test:e2e`. Jika Chromium sudah terpasang, gunakan `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e`. Playwright menjalankan server pengembangan sendiri di port 5188 dan menggunakan IndexedDB pada profil sementara.
