# Instruksi Copilot: HomeMeals BI Web

Dashboard Business Intelligence untuk **UMKM Toko Frozen Food HomeMeals** (tugas besar Business Intelligence, Kelompok 8, Universitas Andalas). Web membaca data warehouse PostgreSQL `homemeals_dw` (skema `dw`) lewat backend FastAPI, lalu menampilkan 5 dashboard: **Penjualan, Produk, Persediaan, Pemasok, Barang Dikembalikan**. Angka di web harus **sama** dengan dashboard Power BI tim.

> Detail lengkap (skema DW, kontrak API, spesifikasi halaman, tahapan kerja) ada di **`docs/PANDUAN_PROYEK.md`**. Baca bagian yang relevan sebelum mengerjakan tugas besar. Jika instruksi pengguna bertentangan dengan file ini, ikuti pengguna dan sebutkan konfliknya.

## Pengguna

Pemilik toko **berusia lanjut dan sulit membaca tampilan yang padat**. Perangkat toko lambat (RAM 4 GB, HDD). Ini kebutuhan utama desain, bukan tambahan.

## Stack dan struktur (kondisi nyata)

- **Frontend:** Next.js (App Router), React, **JavaScript** (`.js`), **CSS biasa** (`app/globals.css`, variabel CSS), Recharts. Panggilan data lewat `fetch('/api/...')` yang di-rewrite ke FastAPI (`next.config.mjs`).
- **Backend:** FastAPI + psycopg2 di `backend/`. Query dashboard ada di `backend/reports.py`; endpoint di `backend/main.py`.
- **Database:** PostgreSQL `homemeals_dw`, skema `dw` (model dimensional), `stg` (audit impor).
- **Fitur impor penjualan** (DBF/CSV) sudah ada dan teruji: `backend/sales.py`, `backend/dbf_extract.py`, `store_sales` dan `import_history` di `backend/database.py`.

## Perintah

```cmd
:: backend (minta password PostgreSQL; untuk non-interaktif set HOMEMEALS_DB_PASSWORD)
python -m backend.run
:: frontend
npm run dev
:: pemeriksaan setelah perubahan
npm run build
python -m compileall backend
```

## Aturan wajib

**Lakukan**
- Kerjakan per tahap kecil dan per halaman. Selesaikan satu halaman sebelum pindah.
- Pakai komponen bersama di `app/components/` (KpiCard, ChartCard, RankedList, DataTable, StatusBadge, PeriodButtons, FilterPanel, InfoBox, EmptyState). Jangan menulis ulang gaya per halaman.
- Semua warna, radius, dan ukuran font dari **token CSS** di `app/globals.css`.
- Semua format angka/tanggal lewat `app/lib/format.js` (`id-ID`). Semua teks antarmuka di `app/lib/copy.js`.
- Semua ambang bisnis di `app/lib/config.js`. Jangan menanam angka ambang di komponen.
- Setiap kartu/grafik punya state: loading, kosong, error.
- Query SQL **berparameter** (`%(nama)s`), tidak pernah menyambung string dari input pengguna.
- Setelah perubahan, jalankan `npm run build` dan `python -m compileall backend`, lalu laporkan hasilnya dan daftar file yang diubah.

**Jangan**
- Jangan mengubah logika impor (`backend/sales.py`, `backend/dbf_extract.py`, `store_sales`, `import_history`, endpoint `/impor*`) kecuali diminta eksplisit.
- Jangan menulis ke skema `dw` dari kode dashboard. Query dashboard hanya membaca (transaksi `READ ONLY`, seperti di `dashboard_report`).
- Jangan mengakses database langsung dari Next.js. Semua data lewat FastAPI.
- Jangan memasang dependensi baru (Tailwind, UI library, TypeScript, ORM) tanpa izin pengguna.
- Jangan membersihkan ulang data di web. Anomali dan duplikat sudah ditangani di ETL.
- Jangan memakai warna hitam murni (`#000`). Jangan membuat informasi yang hanya muncul saat hover.
- Jangan menambah elemen atau fitur di luar spesifikasi halaman.
- Jangan komit `.env*`, password, atau `__pycache__`.
- Di FastAPI, deklarasikan `/dashboard/meta` **sebelum** `/dashboard/{page}` (kalau tidak, "meta" ditangkap route `{page}`).

Saat ragu, tanyakan, atau tulis `TODO(konfirmasi)` dengan nilai default di `config.js`.

## Aturan bisnis ringkas

- **Total penjualan** = `SUM(subtotal)` dari `fact_penjualan` (jangan hitung ulang kuantitas × harga). Baris `flag_anomali` tetap dihitung.
- **Jumlah transaksi** = `COUNT(DISTINCT (nomor_transaksi, waktu_id))`.
- **Patokan "bulan ini"** = bulan terakhir yang punya data (`MAX(tanggal)` penjualan), **bukan tanggal hari ini**.
- **Naik/turun** dibanding periode sebelumnya dengan panjang sama. Jika pembanding kosong atau nol, tampilkan "-" (bukan Infinity).
- **Status OPEN** ikut/tidak lewat toggle; default harus sama dengan Power BI.
- **Persediaan = satu snapshot** (terbaru). Jangan menjumlahkan stok lintas waktu. Tanpa filter periode di halaman Persediaan.
- **Status stok:** Negatif → "Stok minus", Nol → "Habis", positif ≤ `AMBANG_MENIPIS` → "Menipis", sisanya "Aman".
- **Pemasok "Tidak Diketahui"** (`supplier_id = 0`): pisahkan dari peringkat dan dari "Total Pemasok".
- **Retur ↔ penjualan** hanya nyambung lewat produk. Retur tahun 2020 adalah satu catatan lama yang sengaja dipertahankan; jangan biarkan menarik sumbu grafik.
- Layar utama selalu **Top 5**; donut maksimal 5 irisan (4 teratas + "Lainnya").

## UX dan aksesibilitas

- Maksimal **3 KPI dan 1-2 grafik** per layar. Sisanya di balik "Lihat detail lainnya".
- Satu **kalimat penjelasan** otomatis di atas setiap grafik utama.
- Teks minimal **16 px** (isi 18 px, angka KPI 40-48 px tanpa desimal). Area klik minimal **48 px**. Kontras teks utama minimal 7:1.
- **Status tidak pernah hanya warna**: selalu warna + ikon + teks (✔ Aman, ⚠ Menipis, ○ Habis, ✖ Stok minus).
- Nilai penting di grafik tampil sebagai **label**, bukan tooltip hover.
- Ukuran teks dasar diatur manual lewat token `--font-base` di `app/globals.css`; tidak ada toggle ukuran teks.
- Istilah: "Pemasok" (supplier), "Barang dikembalikan" (retur), "Stok banyak, jarang laku" (slow-moving), "Stok minus (perlu dicek)". Jangan menampilkan istilah "KPI".
- Performa: hindari animasi berat dan dependensi besar; halaman harus terbaca cepat di komputer lambat.

## Gaya kode

- JavaScript modern, komponen fungsi, satu komponen per file di `app/components/`.
- Komponen yang memakai state/efek diberi `'use client'`.
- Komentar singkat dalam bahasa Indonesia atau Inggris, konsisten dengan file sekitar.
- Pesan galat untuk pengguna dalam bahasa Indonesia sederhana.
