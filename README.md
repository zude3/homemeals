# HomeMeals BI Web

Prototipe lokal Next.js dan FastAPI untuk mengimpor penjualan ke skema HomeMeals yang dibuat oleh `ETL_HomeMeals.ipynb`. Gunakan database `homemeals_dw` yang sudah memiliki skema `stg`, `dw`, dan tabel dimensi serta fakta. Kode ini tidak menjalankan ulang notebook atau membangun ulang database.

## Jalankan di Windows

Pasang Python 3.11+ dan Node.js 20.9+. Buka CMD atau PowerShell dari folder ini. Jalankan backend dalam terminal pertama.

```cmd
python -3.13 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m backend.run
```

Masukkan password PostgreSQL saat diminta. Input tidak ditampilkan atau disimpan ke file. Server memakai `127.0.0.1:5432`, database `homemeals_dw`, dan akun `postgres` jika pengaturan lain tidak diberikan. Untuk pengaturan lain, gunakan variabel `HOMEMEALS_DB_HOST`, `HOMEMEALS_DB_PORT`, `HOMEMEALS_DB_NAME`, `HOMEMEALS_DB_USER`, dan `HOMEMEALS_DB_PASSWORD`. Akun backend perlu akses membaca dan memperbarui tabel penjualan dan kalender serta membuat tabel audit di skema `stg`.

Di terminal kedua, jalankan frontend.

```cmd
npm.cmd ci
npm.cmd run dev
```

Buka `http://127.0.0.1:3000` di browser Windows. Biarkan kedua terminal terbuka. Aplikasi ini berjalan di loopback untuk demo lokal.

## Uji impor penjualan

1. Buka **Impor Data**, pilih `pos.dbf` atau CSV penjualan dari sistem kasir, lalu klik **Impor ke Database**. Backend mengonversi record aktif DBF ke CSV UTF-8 sebelum validasi. Baris baru masuk ke `dw.fact_penjualan`. Riwayat, CSV yang diproses, dan DBF asli jika ada dicatat di `stg.impor_penjualan` dalam satu transaksi.
2. Unggah ulang file yang sama. Baris penjualan yang identik tercatat sebagai **Sudah ada**. Periksa bahwa omzet dashboard tidak bertambah.
3. Buka **Riwayat Impor** dan klik nama file untuk membaca rincian. Nomor baris untuk DBF merujuk ke CSV hasil konversi. File dengan struktur atau kolom wajib yang tidak sesuai ditolak sebelum dimuat. Konflik, anomali kuantitas `OPEN` pada rentang aturan notebook, dan barcode yang belum tercatat di master produk dimasukkan ke daftar peninjauan. Catatan fakta yang sudah ada dipertahankan.

## Power BI

Halaman Dashboard membaca data dari PostgreSQL dan mengikuti isi lima tab `HomeMeals.pbix`. Penjualan memiliki filter periode dan status serta perbandingan omzet antarbulan. Produk menampilkan peringkat kuantitas dan kontribusi kelompok. Persediaan menampilkan snapshot terbaru, rincian status, dan kandidat slow-moving dengan imputasi stok bila tersedia. Supplier menampilkan jumlah produk dan nilai retur per pemasok. Retur memiliki filter tanggal dan supplier serta tren nilai retur. Laporan Power BI menggunakan model Import. Setelah ada transaksi baru, jalankan **Refresh** di Power BI Desktop.

Jika sudah memiliki alamat laporan privat yang bisa dibuka di Power BI Service, tambahkan `POWER_BI_REPORT_URL=https://app.powerbi.com/groups/me/reports/ID_LAPORAN` ke `.env.local` di folder ini, lalu restart Next.js. Halaman Dashboard akan menampilkan tombol untuk membuka laporan di tab baru dengan izin Power BI yang berlaku. Jika file `.pbix` masih lokal, buka di Power BI Desktop.

Versi ini mencakup impor penjualan. Unggahan stok, supplier, dan retur serta refresh Power BI otomatis dapat ditambahkan setelah alur penjualan tervalidasi.
