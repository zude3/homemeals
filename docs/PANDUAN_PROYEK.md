# Panduan Proyek HomeMeals BI Web

Dokumen rujukan untuk pengembang dan agent coding (GitHub Copilot). Aturan ringkas yang selalu berlaku ada di `.github/copilot-instructions.md`. Dokumen ini berisi detailnya.

---

## 1. Konteks

**Tujuan.** Menyatukan data penjualan, stok, pemasok, dan retur HomeMeals dalam satu web dashboard yang mudah dibaca pemilik toko lanjut usia. Angka harus identik dengan Power BI (`HomeMeals.pbix`, mode Import).

**Alur data:** DBF/CSV → ETL (`ETL_HomeMeals.ipynb`) → PostgreSQL `homemeals_dw` (`stg`, `dw`) → FastAPI → Next.js.

**Dokumen sumber:** Milestone 2 (Business Analysis, 16 kebutuhan informasi) dan Milestone 3 (Design: DW dimensional, ETL). Pemetaan kebutuhan ke halaman:

| Item M2 | Halaman |
|---|---|
| 1-3 | Penjualan |
| 4-6 | Produk |
| 7-9 | Persediaan |
| 10-12 | Pemasok |
| 13-15 | Barang Dikembalikan (Retur) |
| 16 | Filter: periode, produk, supplier |

**Di luar ruang lingkup:** pencatatan transaksi/kasir, prediksi, notifikasi otomatis, kontak pemasok (datanya tidak dimuat di DW).

**Desain:** Figma (5 halaman, gaya soft-minimal oranye dengan menu pil di atas, diadaptasi untuk pengguna lanjut usia). Simpan ekspor PNG tiap frame di `docs/figma/` dan lampirkan ke chat Copilot saat mengerjakan halaman terkait.

---

## 2. Arsitektur dan struktur proyek

### Kondisi sekarang
```
app/                 layout.js, page.js, home-meals.js (sidebar + tab useState),
                     dashboard.js (sub-tab Penjualan/Produk/Persediaan/Supplier/Retur),
                     ui.js (format, request, useRead, Metrics, LoadState), style.css
backend/             main.py (endpoint), reports.py (query dashboard), database.py (koneksi,
                     impor, riwayat), sales.py (parse CSV penjualan), dbf_extract.py, run.py
next.config.mjs      rewrite /api/:path* → FastAPI (127.0.0.1:8000)
```
Dashboard saat ini satu halaman bertab tanpa URL, bergaya hijau tua dengan sidebar.

### Target struktur (tetap JavaScript)
```
app/
├─ layout.js                  # font, TopNav, footer data
├─ globals.css                # token + gaya dasar (menggantikan style.css)
├─ page.js                    # redirect ke /penjualan
├─ penjualan/page.js
├─ produk/page.js
├─ persediaan/page.js         └ grafik/page.js
├─ pemasok/page.js
├─ retur/page.js
├─ impor/page.js              # fitur impor yang sudah ada, digayakan ulang
├─ impor/riwayat/page.js
├─ components/
│  ├─ TopNav.js  PageHeader.js  KpiCard.js  ChartCard.js  PeriodButtons.js
│  ├─ FilterPanel.js  RankedList.js  StatusBadge.js  DataTable.js
│  ├─ InfoBox.js  EmptyState.js
│  └─ charts/ BarMonthly.js  Donut.js  Scatter.js
└─ lib/ api.js  format.js  periode.js  config.js  copy.js
```

**Pemetaan komponen lama → baru** (ubah dan pecah, jangan tulis dari nol):

| Lama | Baru |
|---|---|
| `Metrics` (ui.js) | `KpiCard` |
| `Panel` (dashboard.js) | `ChartCard` |
| `Ranking` | `RankedList` |
| `Table` | `DataTable` |
| `MonthlyChart` | `charts/BarMonthly` |
| `Contribution` | `charts/Donut` + daftar persentase |
| `StockScatter` | `charts/Scatter` (halaman `/persediaan/grafik`) |
| `request`, `useRead`, `LoadState` | `lib/api.js` + `EmptyState`/error |
| Sidebar di `home-meals.js` | `TopNav` (pil di atas) |

**Navigasi:** ganti `useState(page)` dengan rute Next.js. Filter disimpan di **URL** (`useSearchParams` + `router.replace`) agar tombol Kembali berfungsi dan halaman bisa di-bookmark. Pintu masuk `/` mengarah ke `/penjualan`. Logika `POWER_BI_REPORT_URL` di `page.js` dipertahankan sebagai tombol opsional "Buka Power BI" di header.

**Impor Data dan Riwayat Impor** tidak ada di desain. Pertahankan perilakunya, pindahkan ke `/impor` dan `/impor/riwayat`, dan tampilkan sebagai tautan kecil "Perbarui Data" (pojok kanan atas atau footer), bukan menu utama.

---

## 3. Data warehouse (ringkas)

Database `homemeals_dw`, skema `dw` (Kimball). 3 fakta, 4 dimensi.

| Tabel | Kolom penting |
|---|---|
| `dim_waktu` | `waktu_id` (di kode impor berbentuk `YYYYMMDD`), `tanggal`, `hari`, `nama_hari`, `bulan`, `nama_bulan`, `kuartal`, `tahun`, `is_weekend` |
| `dim_produk` | `produk_id`, `barcode`, `nama_produk`, `kelompok_produk` (pemetaan manual dari nama barang), `harga_beli`, `harga_jual` |
| `dim_supplier` | `supplier_id`, `kode_supplier`, `nama_supplier`, `keterangan`. **`supplier_id = 0` = "Tidak Diketahui"** (dipakai backend) |
| `dim_status_transaksi` | `status_id`, `status` (`OPEN`/`CLOSED`), `keterangan` |
| `fact_penjualan` | `penjualan_id`, `waktu_id`, `produk_id`, `status_id`, `nomor_transaksi`, `kuantitas`, `harga_jual`, `subtotal`, `flag_anomali`, `flag_harga_tidak_wajar` |
| `fact_persediaan` | `persediaan_id`, `waktu_id` (tanggal snapshot), `produk_id`, `supplier_id`, `jumlah_stok` (bisa negatif/null), `flag_negatif`, `flag_zero`; kolom `jumlah_stok_imputasi` dibaca opsional oleh backend |
| `fact_retur` | `retur_id`, `waktu_id`, `produk_id`, `supplier_id`, `nomor_retur`, `jumlah_retur`, `harga_beli`, `nilai_retur` |

**Catatan kualitas data:**
- Penjualan: kuantitas tidak wajar sudah dikeluarkan di ETL; baris `flag_anomali` tetap dimuat. Status `OPEN` ±9,4% baris, maknanya belum terkonfirmasi.
- Stok: banyak produk bernilai negatif; sekitar 43% produk tanpa kode supplier valid.
- Retur: sedikit baris (puluhan), sebagian tanpa pemasok valid, ada satu retur tahun 2020.
- Kontak pemasok tidak dimuat.

---

## 4. Aturan bisnis

| Topik | Aturan |
|---|---|
| Total penjualan | `SUM(f.subtotal)` pada periode |
| Jumlah penjualan | `COUNT(DISTINCT (nomor_transaksi, waktu_id))` |
| Patokan periode | `MAX(tanggal)` penjualan (dari endpoint meta), bukan hari ini |
| Periode | Di Penjualan dan Produk tersedia Semua (tanggal penjualan paling awal sampai terakhir), Bulan ini, 3 bulan, Tahun ini, serta bulan+tahun pilihan pengguna di "Filter lainnya". Rentang bulanan custom mencakup satu bulan kalender penuh. Rentang terbatas memakai pembanding **sama panjang** tepat sebelum `awal`; untuk Semua, pembandingnya adalah rentang sama panjang tepat sebelum tanggal penjualan paling awal. |
| Naik/turun | `(sekarang - sebelumnya) / sebelumnya`; jika `sebelumnya` kosong atau 0 → tampil "-" |
| Status transaksi | Pilihan Semua (parameter `status` tidak dikirim), Open (`status=OPEN`), atau Close (`status=CLOSED`). Default Semua jika `CONFIG.STATUS_OPEN_DEFAULT` aktif. |
| Status stok | `Negatif` → Stok minus · `Nol` → Habis · `Positif` ≤ `AMBANG_MENIPIS` → Menipis · `Positif` > `AMBANG_MENIPIS` → Aman · `Tidak tercatat` → Belum tercatat (baris tambahan, tampil hanya jika jumlahnya > 0) |
| Snapshot stok | Selalu snapshot terbaru; tampilkan tanggalnya; tanpa filter periode |
| Stok banyak, jarang laku | Dari `slow_moving`: `stok > AMBANG_STOK_BANYAK`, urut `terjual` naik lalu `stok` turun, ambil 5 |
| Kurang laku | Produk yang terjual minimal sekali pada periode, urut terendah (backend sudah memakai `nilai > 0`) |
| Pemasok tak dikenal | `supplier_id = 0`. Dipisah dari peringkat (baris khusus putus-putus, abu), tidak dihitung di "Total Pemasok" |
| Retur | Nilai dari `nilai_retur`; hanya terkait penjualan lewat produk |
| Grafik retur | Custom menampilkan Januari–Desember pada tahun yang dipilih; periode selain Semua dan Custom menampilkan 12 bulan terakhir; Semua menampilkan total per tahun dari tahun pertama sampai terakhir di dataset |
| Top N | 5 di layar utama |
| Donut kelompok | 4 kelompok teratas + "Lainnya" |

`app/lib/config.js`:
```js
export const CONFIG = {
  AMBANG_MENIPIS: 5,          // TODO(konfirmasi) ke pemilik toko
  AMBANG_STOK_BANYAK: null,   // null = median stok positif; TODO(konfirmasi)
  STATUS_OPEN_DEFAULT: true,  // TODO(konfirmasi): samakan dengan Power BI
  TOP_N: 5,
  BULAN_GRAFIK: 12,
};
```

---

## 5. Kontrak API

### Yang sudah ada

`GET /dashboard/{page}` dengan `page` ∈ `penjualan|produk|persediaan|supplier|retur` dan query `awal`, `akhir`, `status`, `supplier`. Saat ini hanya `penjualan` dan `retur` yang memakai filter.

| Page | Bentuk respons sekarang |
|---|---|
| penjualan | `{ total: {omzet, transaksi}, tren: [{bulan, omzet, omzet_sebelumnya, pertumbuhan}] }` |
| produk | `{ terlaris: [{nama, barcode, nilai}], terendah: [...], kelompok: [{nama, nilai, bagian}] }` (semua periode, hingga 10 baris) |
| persediaan | `{ snapshot, stok: [{nama, barcode, snapshot, stok, status, imputasi}], akhir_periode, slow_moving: [{nama, barcode, terjual, stok}] }` |
| supplier | `{ total: {supplier, nilai_retur}, produk: [{nama, nilai}], retur: [{nama, nilai}] }` |
| retur | `{ total: {nilai_retur, unit_retur}, tren: [{bulan, nilai}], supplier: [nama...] }` |

Halaman `/penjualan/tabel` memakai `GET /dashboard/penjualan/tabel` untuk membaca baris penjualan sesuai periode dan filter aktif. Endpoint menerima `awal`, `akhir`, `status`, `supplier`, `produk`, `cari`, `halaman`, dan `ukuran`, serta mengembalikan `{baris, total, limit, offset}` dengan pencarian dan paginasi di backend.

### Perubahan backend yang dibutuhkan desain

Semua perubahan di `backend/reports.py` (dan `backend/main.py`). **Jangan** menyentuh logika impor.

1. **Endpoint meta** (`GET /dashboard/meta`, dideklarasikan sebelum `/dashboard/{page}`):
   ```json
   { "penjualan": {"awal": "YYYY-MM-DD", "akhir": "YYYY-MM-DD"},
     "retur": {"awal": "YYYY-MM-DD", "akhir": "YYYY-MM-DD"},
     "stok_snapshot": "YYYY-MM-DD" }
   ```
2. **penjualan:** tambah `sebelumnya: {omzet, transaksi}` untuk rentang pembanding (`awal_pembanding`, `akhir_pembanding` sebagai query tambahan, dihitung frontend dari `lib/periode.js`), `tren12`: 12 bulan terakhir **tanpa** filter tanggal, serta `tren`: agregat bulanan seluruh rentang data (tren tetap menghormati filter status, pemasok, dan produk).
3. **produk:** terima `awal`, `akhir`, `status`; terapkan pada `fact_penjualan` (sekarang semua periode).
4. **supplier:** terima `awal`, `akhir` untuk bagian retur; tambah `unit` pada `retur[]`; tambah `tak_dikenal` (boolean, `supplier_id = 0`) pada `produk[]` dan `retur[]`.
5. **retur:** tambah `unit` pada `tren[]`; tambah `dokumen` (`COUNT(DISTINCT nomor_retur)`); tambah `per_produk: [{nama, barcode, supplier, unit, nilai}]` dan `per_supplier: [{nama, tak_dikenal, unit, nilai}]`; `tren` untuk grafik 12 bulan dan `tren_semua` untuk total tahunan tidak mengikuti `awal`/`akhir` (keduanya tetap mengikuti `supplier` dan `produk`).
6. **persediaan:** tidak ada perubahan wajib. Klasifikasi Menipis/Aman dilakukan di frontend dari `CONFIG`.

Aturan teknis: query berparameter, tetap dalam transaksi `READ ONLY` (`dashboard_report`), kembalikan tanggal sebagai ISO `YYYY-MM-DD`.

---

## 6. Design token

Isi `app/globals.css` (ganti seluruh gaya hijau lama):

```css
:root{
  --bg-page:#F3F3F4; --card:#FFFFFF; --border:#E4E0DC; --track:#F0EEEC; --zebra:#F7F5F3;
  --text:#2E2A27; --text-muted:#5E5852;
  --charcoal:#33302D; --charcoal-card:#3A3633; --charcoal-row:#46413D; --on-charcoal:#FAF6F2;
  --accent:#F26A1B;        /* batang, progress, ikon (bukan teks kecil) */
  --accent-text:#C2410C;   /* teks oranye */
  --accent-card:#E25A0C;
  --ok:#2E7D32; --warn:#B7791F; --zero:#5E5852; --danger:#C62828;
  --info-bg:#FBF1DC; --info-border:#E9D3A3; --muted-bar:#8A8480;
  --radius-card:24px; --radius-pill:999px;
  --font-base:16px;        /* ukuran dasar teks; ubah token ini untuk menyesuaikan */
}
html{font-size:var(--font-base)}
body{background:var(--bg-page);color:var(--text)}
:focus-visible{outline:3px solid var(--charcoal);outline-offset:3px}
```

- Font: Inter atau Plus Jakarta Sans (satu keluarga). Angka: `font-variant-numeric: tabular-nums`.
- Kartu: putih solid, tanpa blur/transparansi, bayangan sangat halus, radius 24, padding 24, jarak antarkartu 24 (skala 8 px).
- Tombol: pil, tinggi minimal 48 px. Primer charcoal, sekunder `--track`. Menu atas: pil 56 px dengan ikon + teks 18 px; item aktif = pil charcoal.
- Donut: `#F26A1B, #F59E5B, #FAC9A0, #8A8480, #D9D4CF`, dengan jarak antar irisan; nama + persen selalu ada di daftar.
- Warna status stok: Aman `--ok` ✔ · Menipis `--warn` ⚠ · Habis `--zero` ○ · Stok minus `--danger` ✖.
- Tanpa hitam murni di mana pun.

---

## 7. Spesifikasi halaman

Semua halaman: desktop 1440 px, grid 12 kolom, margin 24, gutter 16; tablet (1024) dan ponsel (390) satu kolom. Footer: "Data penjualan sampai [tanggal]. Stok per [tanggal snapshot]." Pada Penjualan dan Produk, tombol periode: **Semua** (tanggal penjualan paling awal–terakhir) · **Bulan ini** (default) · **3 bulan** · **Tahun ini**. Pada Barang Dikembalikan, tombol **Semua** memakai tanggal retur paling awal–terakhir. Panel "Filter lainnya" menyediakan pemilih bulan dan tahun custom (contoh: Februari 2025), diterapkan bersama filter lain melalui tombol "Terapkan"; pada Barang Dikembalikan, pemilih dibatasi sampai bulan terakhir yang tersedia di data retur. **Atur Ulang** mengembalikan periode ke Bulan ini. Persediaan tetap tanpa filter periode karena datanya selalu snapshot terbaru. Pada halaman Penjualan dan Produk, panel menyediakan pilihan status transaksi **Semua**, **Open**, dan **Close**. Setiap halaman memiliki state kosong ("Belum ada data untuk periode ini" + tombol "Kembali ke bulan ini") dan state galat ("Data belum bisa dimuat" + tombol "Coba lagi").

### 7.1 Penjualan (`/penjualan`)
- Judul "Ringkasan Penjualan"; subjudul "Pantau penjualan toko Anda dengan mudah".
- Kartu besar **Total Penjualan** (angka Rupiah penuh, tanpa desimal) dengan delta "dibanding periode sebelumnya", dan pintasan "Lihat Produk Terlaris" (→ `/produk`) serta "Cek Stok Menipis" (→ `/persediaan`).
- Kartu **Naik atau Turun** (persen, panah + kata "naik"/"turun", dan nominal selisih terhadap periode sebelumnya) dan kartu **Jumlah Penjualan** (struk).
- Kalimat penjelasan, mis. "Penjualan Oktober naik 8% dibanding September.", lalu grafik garis perkembangan penjualan. Pilihan **Semua** menampilkan total per tahun dari tahun pertama sampai tahun terakhir pada dataset (`tren`); sumbu X hanya menampilkan tahun. Periode lain menampilkan 12 bulan terakhir (`tren12`). Tahun tanpa penjualan diisi 0 dan nilai memakai label; sumbu Y dalam "juta".
- Pilihan status di "Filter lainnya": Semua, Open, atau Close.
- Pintasan "Lihat tabel penjualan" membuka `/penjualan/tabel` dengan filter periode, status, produk, dan pemasok yang sedang aktif. Pilihan "Bulan ini" memakai satu bulan kalender pada bulan dari tanggal penjualan terakhir; bulan custom juga memakai rentang kalender penuh yang dipilih. Rentang tanggal aktif ditampilkan di atas tabel. Tabel merinci setiap baris penjualan (tanggal, nomor transaksi, produk, jumlah, harga, subtotal, status), dapat dicari, dan menggunakan paginasi.

### 7.2 Produk (`/produk`)
- Kartu **Peringkat Produk**: dua tab besar "Paling Laku" / "Kurang Laku", Top 5 (nomor, nama, bar horizontal, jumlah + "terjual"). Tab Kurang Laku memakai bar `--muted-bar`. Kalimat penjelasan di atas daftar. Tombol "Lihat detail lainnya" (→ `/produk/peringkat`, daftar lengkap).
- Kartu **Penjualan per Kelompok Produk**: donut (maks. 5 irisan, total di tengah) + daftar persentase.

### 7.3 Persediaan (`/persediaan`)
- **Tanpa tombol periode.** Chip statis "Kondisi stok per [tanggal snapshot]".
- Kartu **Ringkasan Status Stok**: donut (total produk di tengah) + 4 baris (✖ Stok minus, ○ Habis, ⚠ Menipis, ✔ Aman) dengan jumlah dan persen; baris "Belum tercatat" hanya jika ada.
- Info box amber "Catatan Stok Minus": "Stok minus bisa terjadi karena pencatatan barang masuk atau keluar belum sesuai. Mohon dicek, belum tentu barangnya habis."
- Kartu **Stok banyak, jarang laku** (Top 5: nama, "Stok X · Terjual Y") + tombol "Lihat grafik" (→ `/persediaan/grafik`: scatter dengan titik besar, 5 titik ekstrem diberi label nama, kuadran stok-banyak/penjualan-rendah diarsir, tombol "Kembali").
- Kartu **Daftar Stok Produk**: tab status (Semua, Habis, Menipis, Stok minus, Aman; default **Menipis**), pencarian besar, tabel **3 kolom** (Produk + barcode, Stok, Status), 5 baris per halaman, pagination besar.

### 7.4 Pemasok (`/pemasok`)
- KPI **Total Pemasok** (tanpa "Tidak Diketahui").
- Info box catatan data pemasok (jumlah produk tanpa pemasok dan jumlah retur belum jelas pemasoknya, dihitung dari data).
- **Jumlah Produk per Pemasok** (Top 5 + baris khusus "Tanpa data pemasok"). Snapshot, tanpa tombol periode.
- **Barang Dikembalikan per Pemasok** (Top 5 + baris khusus; tombol periode sendiri; tampil unit dan Rp). Tombol "Lihat halaman Barang Dikembalikan".

### 7.5 Barang Dikembalikan (`/retur`)
- 2 KPI: **Jumlah Barang Dikembalikan** (unit) dan **Nilai Barang Dikembalikan** (Rp), dengan keterangan "dari N dokumen retur".
- Tombol periode: **Semua** (tanggal retur paling awal–terakhir) · **Bulan ini** (default) · **3 bulan** · **Tahun ini**. Tetap tampil pada state kosong agar periode lain bisa dipilih.
- **Warna delta dibalik**: naik = merah, turun = hijau, selalu dengan panah dan kata.
- **Perkembangan Setiap Bulan**: toggle "Jumlah Barang" / "Nilai (Rp)". Filter custom menampilkan bar chart Januari–Desember pada tahun yang dipilih; periode lain selain Semua menampilkan 12 bulan terakhir. Semua menampilkan total tahunan dari tahun pertama sampai tahun terakhir data retur, dengan sumbu X berisi tahun saja. Batang tertinggi oranye dengan label.
- **Paling Banyak Dikembalikan**: tab "Per Produk" (nama pemasok di baris bawah) / "Per Pemasok"; Top 5 + baris khusus "Tidak diketahui". Filter pemasok di "Filter lainnya".

### Istilah antarmuka
| Teknis | Tampilkan |
|---|---|
| Supplier | Pemasok |
| Retur | Barang dikembalikan |
| Slow-moving | Stok banyak, jarang laku |
| Stok negatif | Stok minus (perlu dicek) |
| Transaksi | Penjualan (struk) |
| Pertumbuhan | Naik atau turun |

---

## 8. Tahapan kerja dan prompt untuk Copilot

Gunakan **mode Agent** di Copilot Chat. Satu tahap = satu sesi chat = satu commit. Lampirkan gambar Figma yang relevan ke chat. Setelah tiap tahap, jalankan aplikasinya dan bandingkan dengan Figma sebelum lanjut.

### Tahap 0: Persiapan manual (tanpa agent)
Pilih satu folder proyek dan hapus salinan ganda `homemeals-web/` di dalamnya (isinya identik), `git init`, buat cabang `desain-figma`, jalankan backend dan frontend sesuai `README.md`, pastikan Dashboard lama menampilkan data. Ekspor frame Figma ke `docs/figma/`. Ambil angka acuan dari Power BI ke `docs/rekonsiliasi.md`.

### Tahap 1: Fondasi tampilan
```
Baca .github/copilot-instructions.md dan docs/PANDUAN_PROYEK.md (bagian 2, 6, 7).
Kerjakan HANYA fondasi tampilan, jangan ubah backend:
1. Buat app/globals.css dari blok token di bagian 6 dan hapus style.css lama
   (gaya sidebar hijau tidak dipakai lagi).
2. Buat app/lib/{api,format,periode,config,copy}.js. Pindahkan request, useRead,
   dan format angka dari app/ui.js. Isi config.js sesuai bagian 4.
3. Buat komponen di app/components/: TopNav, PageHeader,
   KpiCard, ChartCard, PeriodButtons, FilterPanel, StatusBadge, RankedList,
   DataTable, InfoBox, EmptyState.
4. Buat rute /penjualan, /produk, /persediaan, /pemasok, /retur dengan layout
   dan TopNav baru (isi halaman masih kosong), dan / mengarah ke /penjualan.
5. Pindahkan Impor Data dan Riwayat Impor ke /impor dan /impor/riwayat tanpa
   mengubah perilaku, hanya gaya.
6. Buat halaman sementara /uji-komponen yang menampilkan semua komponen.
Jalankan npm run build. Laporkan file yang diubah dan apa yang belum sesuai Figma.
```

### Tahap 2: Backend meta dan periode
```
Baca docs/PANDUAN_PROYEK.md bagian 4 dan 5. Tambahkan HANYA endpoint
GET /dashboard/meta di backend/main.py dan fungsi pendukungnya di
backend/reports.py (dideklarasikan SEBELUM /dashboard/{page}, transaksi READ ONLY).
Lalu implementasikan app/lib/periode.js: dari tanggal terakhir data dan kunci
("bulan-ini" | "3-bulan" | "tahun-ini") hasilkan {awal, akhir, awalPembanding,
akhirPembanding} sesuai aturan periode. Tulis fungsi dengan contoh uji
sederhana di komentar. Jalankan python -m compileall backend dan npm run build.
```

### Tahap 3: Halaman Penjualan
```
Lampirkan frame Figma halaman Penjualan. Baca bagian 5 dan 7.1.
Backend: ubah sales() di backend/reports.py sesuai perubahan nomor 2 (sebelumnya
dan tren12). Frontend: bangun /penjualan dari komponen bersama, filter di URL
(?periode=&open=), kalimat penjelasan otomatis, state kosong dan galat.
Jangan menambah elemen di luar spesifikasi. Jalankan build, lalu daftar
perbedaan yang masih ada terhadap Figma.
```

### Tahap 4: Halaman Produk
```
Lampirkan frame Figma halaman Produk. Baca bagian 5 dan 7.2.
Backend: products() menerima awal, akhir, status (perubahan nomor 3).
Frontend: /produk dengan tab Paling Laku/Kurang Laku (Top 5), donut kelompok
(4 teratas + Lainnya) beserta daftar persen, dan halaman /produk/peringkat.
```

### Tahap 5: Halaman Persediaan
```
Lampirkan frame Figma halaman Persediaan dan Grafik Stok. Baca bagian 4 dan 7.3.
Tanpa perubahan backend. Frontend: klasifikasi status stok dari CONFIG
(Negatif/Nol/Menipis/Aman, plus Belum tercatat bila ada), donut ringkasan,
info box stok minus, daftar Stok banyak jarang laku (Top 5), tabel stok
bertab (default Menipis) dengan pencarian dan pagination, dan halaman
/persediaan/grafik (scatter dengan label titik ekstrem). Tanpa filter periode.
```

### Tahap 6: Halaman Pemasok
```
Lampirkan frame Figma halaman Pemasok. Baca bagian 5 (perubahan nomor 4) dan 7.4.
Backend: tambahkan awal/akhir, unit, dan tak_dikenal di suppliers().
Frontend: /pemasok dengan baris khusus "Tanpa data pemasok" yang terpisah dari
peringkat, tombol periode hanya pada kartu retur, dan /pemasok/daftar.
```

### Tahap 7: Halaman Barang Dikembalikan
```
Lampirkan frame Figma halaman Retur. Baca bagian 5 (perubahan nomor 5) dan 7.5.
Backend: tambahkan unit di tren, dokumen, per_produk, per_supplier, dan tren
12 bulan serta tren tahunan yang tidak mengikuti awal/akhir. Frontend: /retur
dengan delta berwarna terbalik (naik = merah) + panah + kata, toggle
Jumlah/Nilai, tab Per Produk/Per Pemasok, dan /retur/daftar. Retur tahun 2020
tidak menarik sumbu grafik 12 bulan; grafik Semua memakai rentang semua tahun.
```

### Tahap 8: Filter produk dan pemasok (kebutuhan M2 item 16)
```
Baca bagian 1 dan 5. Tambahkan filter Produk dan Pemasok pada "Filter lainnya"
untuk halaman yang relevan, dengan parameter di URL dan backend berparameter.
Pada halaman Retur pakai fact_retur.supplier_id; pada halaman lain pakai
fact_persediaan.supplier_id. Tampilkan keterangan arti filter pemasok di panel.
```

### Tahap 9: Kinerja dan aksesibilitas
```
Audit aplikasi untuk komputer lambat (RAM 4 GB, HDD): ukuran bundle per halaman,
dependensi berat, dan re-render. Usulkan (jangan langsung terapkan) penggantian
Recharts dengan SVG sederhana untuk bar bulanan, donut, dan scatter. Periksa
aksesibilitas: teks >= 16px, area klik >= 48px, status = warna + ikon + teks,
navigasi keyboard, indikator fokus, serta keterbacaan pada lebar 390/1024/1440.
Tulis hasilnya sebagai daftar temuan.
```

Hasil audit dicatat di [TEMUAN_TAHAP_9.md](TEMUAN_TAHAP_9.md). Laporan ini tidak
mengubah implementasi grafik atau dependensi, sesuai instruksi tahap.

---

## 9. Definisi selesai dan pengujian

Sebuah halaman selesai jika:
1. Semua elemen di spesifikasi ada dan tidak ada elemen tambahan.
2. Tampilan cocok dengan frame Figma pada lebar 1440 (dan terbaca di 1024 dan 390).
3. Angka cocok dengan Power BI pada periode dan status OPEN yang sama (selisih 0), dicatat di `docs/rekonsiliasi.md`.
4. State loading, kosong, dan galat ada.
5. Aksesibilitas lolos: teks ≥ 16 px, klik ≥ 48 px, kontras tinggi, status = warna + ikon + teks, dan bisa dipakai dengan keyboard.
6. Tidak ada `#000`, tooltip-only, atau ambang yang ditanam di komponen.
7. `npm run build` dan `python -m compileall backend` sukses.

**Kasus tepi:** periode tanpa data; bulan pertama (tanpa pembanding); produk tanpa pemasok; stok minus; pemasok "Tidak Diketahui"; bulan retur kosong; retur 2020; nama produk sangat panjang; filter OPEN diganti.

**Uji pengguna** (setelah semua halaman jadi), dengan pengguna lanjut usia: (1) "Berapa penjualan bulan ini, naik atau turun?" (2) "Cari produk yang stoknya habis." (3) "Pemasok mana yang paling banyak mengembalikan barang?" Catat titik ragu dan salah klik.

---

## 10. Keputusan terbuka

Jangan menebak. Gunakan `config.js` dan catat di sini setelah diputuskan.

| # | Keputusan | Default sementara | Status |
|---|---|---|---|
| 1 | Ambang "Menipis" | 5 (stok 1-5) | Belum dikonfirmasi ke pemilik toko |
| 2 | Ambang "stok banyak" | Median stok positif | Belum ditentukan |
| 3 | Default status OPEN | Ikut (semua) | Samakan dengan model Power BI |
| 4 | Stok untuk status: nilai mentah atau imputasi | Mentah (`stok`) | Samakan dengan Power BI (README menyebut imputasi bila tersedia) |
| 5 | Baris "Belum tercatat" pada ringkasan stok | Tampil jika > 0 | Konfirmasi tim |
| 6 | Definisi periode pembanding | Rentang sama panjang tepat sebelum `awal` | Konfirmasi tim |
| 7 | Hosting | Belum dipilih: lokal / cloud | Putuskan sebelum deploy |
| 8 | Login | Tidak ada | Putuskan sebelum deploy (data bisnis sebaiknya tidak terbuka) |
| 9 | Item 1 M2 meminta Line Chart; desain memakai bar chart | Bar chart | Catat sebagai penyesuaian aksesibilitas di laporan |
| 10 | Item 9 M2 meminta Scatter | Daftar di layar utama, scatter di halaman rincian | Catat sebagai penyesuaian di laporan |
| 11 | Rentang tanggal data penjualan dan snapshot stok | Dibaca dari `/dashboard/meta` | Isi setelah dicek: ______ |
