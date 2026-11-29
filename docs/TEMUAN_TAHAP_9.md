# Temuan Tahap 9: Kinerja dan Aksesibilitas

Tanggal audit: 2026-11-28

## Ringkasan

Build produksi berhasil dengan `npm run build`. Semua 13 rute berhasil diprerender. Rute yang mengandung grafik menggunakan Recharts; belum ada penggantian SVG yang diterapkan.

## Temuan kinerja

1. **Tinggi - Recharts memperbesar beban JavaScript.**
   Recharts menjadi satu-satunya dependensi grafik berat dan dipakai oleh halaman penjualan, produk, persediaan, grafik persediaan, retur, serta dashboard gabungan. Total paket hanya memiliki Next.js, React, React DOM, dan Recharts sebagai dependensi langsung.
   Chunk JavaScript terbesar hasil build berukuran sekitar 335 KB, tetapi ukuran per rute Next.js belum diverifikasi dengan alat penganalisis bundle. Penggantian Recharts masih harus diprioritaskan sebagai kandidat besar, khususnya untuk perangkat RAM 4 GB/HDD.

2. **Sedang - Bundle grafik belum dibagi berdasarkan jenis grafik.**
   Impor Recharts tersebar ke beberapa halaman dan memuat komponen bar, line, pie, scatter, tooltip, dan responsive container. Belum ada pemuatan dinamis atau pemisahan implementasi grafik ringan.

3. **Sedang - Pemeriksaan ukuran per halaman masih perlu pengukuran jaringan.**
   Build berhasil, tetapi hasil build Next.js 16 tidak mencantumkan First Load JS per rute. Ukuran harus diukur dari Network panel pada 390, 1024, dan 1440, lalu dicatat untuk setiap rute.

4. **Sedang - Beberapa komponen dapat merender ulang seluruh visual.**
   Hook `useRead` memakai data state tersendiri dan membatalkan permintaan lama; perilakunya sudah aman untuk pergantian filter. Namun perubahan state lokal pada halaman dapat merender ulang grafik Recharts dan tabel sekaligus. Tambahkan `useMemo` hanya pada agregasi/data chart yang mahal setelah pengukuran; jangan menerapkan optimisasi spekulatif.

## Proposal penggantian Recharts

**Belum diterapkan**, sesuai batas Tahap 9.

| Visual | Ganti dengan | Catatan |
|---|---|---|
| Bar bulanan penjualan/retur/dashboard | `<svg>` + `<rect>` + `<text>` | Gunakan bar tetap proporsional, sumbu sederhana, dan tabel nilai sebagai sumber data alternatif. |
| Donut produk/persediaan | SVG `circle` dengan stroke/dash atau irisan SVG | Pertahankan legenda teks dan persentase; jangan mengandalkan warna saja. |
| Scatter persediaan | SVG `circle` atau markup `canvas` | SVG lebih mudah diakses secara teks, dengan daftar produk sebagai sumber nilai lengkap. |

## Temuan aksesibilitas

1. **Bagus - Fokus keyboard terlihat.**
   CSS global `:focus-visible` menyediakan outline 3 px dan offset 3 px untuk kontrol interaktif.

2. **Bagus - Kontrol utama memenuhi target setidaknya 48 px.**
   Tombol periode, filter, tab, ukuran teks, navigasi, pencarian, dan area aksi utama memakai tinggi/min-height 48 px atau lebih. Navigasi utama juga memakai indikator halaman aktif melalui `aria-current="page"`.

3. **Bagus - Status memakai teks dan ikon.**
   `StatusBadge` menambahkan ikon dan teks, tidak hanya warna. Penggunaan warna delta juga memiliki kata arah dan panah pada komponen retur.

4. **Sedang - Ukuran teks A++ belum diuji pada semua breakpoint.**
   Pengaturan A++ menggunakan 22 px melalui variabel `--font-size`. Pemeriksaan browser berhasil membuka halaman `/persediaan/grafik`, mengaktifkan tombol A++, dan membaca ulang aksesibilitasnya. Pengujian lebar 390, 1024, dan 1440 per seluruh rute serta overflow masih harus dicatat dengan pengujian otomatis/manual.

5. **Sedang - Beberapa teks dipaksa 16 px atau tetap 20 px.**
   Beberapa komponen memakai teks tetap 16 px, sedangkan `h2` tetap 20 px. Nilai ini berada di atas ambang minimum 16 px, tetapi dapat mengurangi keluwesan hierarchy pada mode A++.

6. **Sedang - Nilai titik scatter belum sepenuhnya keyboard-friendly.**
   Visual scatter memakai `role="img"` dan Recharts application tree, tetapi titik individu tidak dapat difokuskan sebagai kontrol. Nilai titik harus tetap tersedia sebagai tabel atau daftar yang dapat dinavigasi keyboard.

7. **Sedang - Tooltip tidak boleh menjadi satu-satunya sumber nilai.**
   Banyak grafik memakai tooltip Recharts. Pada halaman yang menyediakan tabel atau daftar pendamping, nilai tetap dapat dibaca. Scatter rinci perlu daftar/tabel nilai untuk memastikan tidak ada data penting yang hanya ada saat hover.

8. **Rendah - Target tombol `tag` masih 36 px.**
   `.tag` adalah elemen presentasional pada CSS saat ini, bukan kontrol. Jika nanti dipakai sebagai tombol atau filter, tingginya harus dinaikkan menjadi minimal 48 px.

## Verifikasi yang sudah dilakukan

- `npm run build` berhasil.
- Recharts terdeteksi pada 6 jalur implementasi: dashboard gabungan, penjualan, produk, persediaan, grafik persediaan, dan retur.
- Ukuran chunk terbesar hasil build: sekitar 335 KB.
- Kontrol teks A++ dapat ditekan dan state-nya tampil sebagai aktif (`aria-pressed="true"`).
- Struktur navigasi, heading, status, dan label grafik terdeteksi oleh snapshot aksesibilitas browser.

## Sisa pemeriksaan

- Ukur First Load JS dan transfer gzip setiap rute pada 390, 1024, dan 1440.
- Uji tab order seluruh halaman dan pastikan semua titik/data tersedia dari keyboard.
- Uji kontras otomasi dengan WCAG AA.
- Uji mode A++ pada 390/1024/1440 untuk memastikan tidak ada overlap, potongan teks, atau kontrol keluar viewport.
- Uji pengguna lanjut usia untuk tiga tugas pada bagian 9: penjualan, stok habis, dan pemasok yang paling banyak mengembalikan barang.
