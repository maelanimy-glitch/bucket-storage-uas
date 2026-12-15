# Bucket Storage — Simulasi Cloud Object Storage

Aplikasi web **Bucket Storage** adalah simulasi sistem penyimpanan awan berbasis objek (ala Amazon S3 / Google Cloud Storage) yang dirancang untuk pengelolaan dokumen akademik institusi pendidikan (data mahasiswa, data dosen, materi perkuliahan, dokumen administrasi, dan arsip).

Proyek ini dibuat untuk memenuhi **Ujian Akhir Semester (UAS) Mata Kuliah Cloud Computing**, **Program Studi Sistem Informasi, Universitas Pamulang**.

## Fitur Utama

1. **Manajemen Bucket (15%)**
   - Otomatis membuat 5 bucket bawaan saat pertama kali dijalankan: `bucket-akademik`, `bucket-dosen`, `bucket-materi`, `bucket-administrasi`, dan `bucket-arsip`.
   - Pembuatan bucket baru dengan validasi penamaan (huruf kecil `a-z`, angka `0-9`, tanda hubung `-`, minimal 3 karakter, dan harus unik).
   - Penghapusan bucket dengan dialog konfirmasi yang menampilkan nama bucket dan jumlah file yang akan ikut terhapus.

2. **Struktur Folder Bertingkat (20%)**
   - Otomatis menyediakan folder akademik bawaan pada masing-masing bucket.
   - Mendukung pembuatan folder baru dan subfolder tanpa batas kedalaman, serta validasi nama unik dalam satu level.
   - Navigasi breadcrumb interaktif dan tombol kembali, serta fitur ganti nama dan hapus folder secara rekursif.

3. **Unggah & Pengelolaan File (15%)**
   - Mendukung unggah file lewat zona *drag and drop* maupun tombol pilih file (multiple upload).
   - Validasi format khusus dokumen akademik: **PDF, DOCX, XLSX, dan JPG/JPEG**.
   - Batas ukuran per file **20 MB** dan kuota maksimal per bucket **50 MB** (dapat diubah di konstanta atas `js/storage-service.js`), lengkap dengan progress bar kuota di sidebar.
   - Fitur pratinjau langsung untuk **JPG** dan **PDF**, unduh file, ganti nama, dan hapus file.

4. **Pencarian Real-Time (20%)**
   - Pencarian instan (*debounce* 200ms, tidak *case-sensitive*) untuk folder dan file.
   - Menampilkan lokasi folder (*path*) setiap hasil dan menyoroti (*highlight*) kata kunci yang cocok secara aman dari XSS.
   - Dilengkapi toggle **Cari di semua bucket** serta tombol **X** untuk menghapus kata kunci.

5. **Penyimpanan Persisten & Siap Deploy (30%)**
   - Menggunakan **IndexedDB** sebagai lapisan penyimpanan lokal berkapasitas besar agar file tetap tersimpan saat halaman di-*refresh*.
   - Dibangun 100% dengan **HTML, CSS, dan JavaScript murni (vanilla)** tanpa framework maupun proses *build*, sehingga langsung berjalan di Vercel, Cloudflare Pages, dan GitHub Pages.
   - Dilengkapi tombol **Muat data contoh** (menghasilkan file PDF, DOCX, XLSX, dan JPG valid di setiap bucket) dan **Reset data**.

---

## Struktur Folder Proyek

```text
bucket-storage-uas/
├── index.html              # Halaman utama aplikasi & modal dialog
├── css/
│   └── style.css           # Tema pink pastel kalem & tata letak responsif
├── js/
│   ├── app.js              # Pengendali UI, event handler, render DOM aman XSS
│   ├── storage-service.js  # Lapisan simulasi backend & operasi IndexedDB + kuota
│   └── utils.js            # Validasi, format ukuran/tanggal, & generator file contoh
├── vercel.json             # Konfigurasi hosting statis & header keamanan Vercel
├── _headers                # Konfigurasi header keamanan untuk Cloudflare Pages
├── push.sh                 # Skrip bantu push ke GitHub (macOS / Linux)
├── push.bat                # Skrip bantu push ke GitHub (Windows)
├── .gitignore              # Daftar file yang diabaikan Git
└── README.md               # Dokumentasi proyek & diagram arsitektur
```

---

## Cara Menjalankan Secara Lokal

Karena aplikasi menggunakan JavaScript ES Module (`type="module"`), jalankan melalui web server statis lokal (pilih salah satu):

### Opsi 1: Menggunakan Python
```bash
python3 -m http.server 8080
```
Lalu buka `http://localhost:8080` di browser.

### Opsi 2: Menggunakan Node.js (`serve`)
```bash
npx serve .
```
Lalu buka alamat URL yang muncul di terminal.

### Opsi 3: Menggunakan VS Code Live Server
1. Buka folder proyek di Visual Studio Code.
2. Klik kanan `index.html` → pilih **Open with Live Server**.

---

## Diagram Alur Arsitektur Sistem

### 1. Alur Interaksi Pengguna & Penyimpanan IndexedDB

```mermaid
flowchart LR
    U[Pengguna / Administrator] -->|Klik, Drag & Drop, Cari| UI[Browser / UI<br/>index.html + js/app.js]
    UI -->|Validasi & Format| UT[Utilitas<br/>js/utils.js]
    UI -->|Operasi CRUD & Kuota| SS[Lapisan Backend Simulasi<br/>js/storage-service.js]
    SS -->|Transaksi Read/Write Blob & Metadata| IDB[(IndexedDB Browser<br/>BucketStorageUnpamDB)]
    IDB -->|Hasil Query & File Blob| SS
    SS -->|Render Aman textContent & Toast| UI
```

### 2. Alur Deployment ke Cloud Publik

```mermaid
flowchart LR
    DEV[Kode Statis Lokal<br/>HTML, CSS, Vanilla JS] -->|git push -u origin main| GH[Repositori GitHub<br/>bucket-storage-uas]
    GH -->|Auto-Import & Webhook| HOST[Cloud Static Hosting<br/>Vercel / Cloudflare Pages]
    HOST -->|Tanpa Build Step, Output Root| PUB[URL Publik HTTPS<br/>Dapat Diakses Semua Perangkat]
```
