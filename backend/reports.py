from .database import database


def rows(cursor, sql, params=None):
    cursor.execute(sql, params)
    return cursor.fetchall()


def sales(cursor, filters):
    filters = {**filters, "status": filters.get("status")}
    filtered = """
        FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_status_transaksi s USING (status_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(status)s::text IS NULL OR s.status = %(status)s)
    """
    total = rows(cursor, """
        SELECT coalesce(sum(f.subtotal), 0) AS omzet,
               count(DISTINCT (f.nomor_transaksi, f.waktu_id)) AS transaksi
    """ + filtered, filters)[0]
    trend = rows(cursor, """
        WITH bulan_aktif AS (
            SELECT date_trunc('month', w.tanggal)::date AS bulan,
                   sum(f.subtotal) AS omzet,
                   count(DISTINCT (f.nomor_transaksi, f.waktu_id)) AS transaksi
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_status_transaksi s USING (status_id)
            WHERE %(status)s::text IS NULL OR s.status = %(status)s
            GROUP BY 1
        ), bulan_penuh AS (
            SELECT date_trunc('month', w.tanggal)::date AS bulan, sum(f.subtotal) AS omzet
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_status_transaksi s USING (status_id)
            WHERE (%(status)s::text IS NULL OR s.status = %(status)s)
            GROUP BY 1
        )
        SELECT a.bulan, a.omzet, p.omzet AS omzet_sebelumnya,
               (a.omzet - p.omzet) / nullif(p.omzet, 0) AS pertumbuhan,
               a.transaksi
        FROM bulan_aktif a LEFT JOIN bulan_penuh p ON p.bulan = a.bulan - interval '1 month'
        ORDER BY a.bulan
    """, filters)
    return {"total": total, "tren": trend}


def products(cursor, _):
    ranking = rows(cursor, """
        WITH produk AS (
            SELECT p.nama_produk AS nama, p.barcode, sum(f.kuantitas) AS nilai
            FROM dw.fact_penjualan f JOIN dw.dim_produk p USING (produk_id)
            GROUP BY p.nama_produk, p.barcode
        ), per_nama AS (
            SELECT nama, sum(nilai) AS unit FROM produk GROUP BY nama
        ), nama_terlaris AS (
            SELECT nama FROM (SELECT nama, rank() OVER (ORDER BY unit DESC) AS urutan FROM per_nama) r
            WHERE urutan <= 10
        ), produk_paling_rendah AS (
            SELECT nama, barcode, nilai, dense_rank() OVER (ORDER BY nilai) AS urutan
            FROM produk WHERE nilai > 0
        )
        SELECT 'terlaris' AS jenis, p.nama, p.barcode, p.nilai
        FROM produk p JOIN nama_terlaris n ON p.nama IS NOT DISTINCT FROM n.nama
        UNION ALL
        SELECT 'terendah', nama, barcode, nilai FROM produk_paling_rendah WHERE urutan <= 10
    """)
    groups = rows(cursor, """
        SELECT coalesce(nullif(btrim(p.kelompok_produk), ''), 'Tanpa kelompok') AS nama,
               sum(f.subtotal) AS nilai, sum(f.subtotal) / nullif(sum(sum(f.subtotal)) OVER (), 0) AS bagian
        FROM dw.fact_penjualan f JOIN dw.dim_produk p USING (produk_id)
        GROUP BY 1 ORDER BY nilai DESC, nama
    """)
    top = sorted((r for r in ranking if r["jenis"] == "terlaris"), key=lambda r: (-r["nilai"], r["barcode"]))
    bottom = sorted((r for r in ranking if r["jenis"] == "terendah"), key=lambda r: (r["nilai"], r["barcode"]))
    return {"terlaris": top, "terendah": bottom, "kelompok": groups}


def inventory(cursor, _):
    stock = rows(cursor, """
        SELECT p.nama_produk AS nama, p.barcode, w.tanggal AS snapshot,
               f.jumlah_stok AS stok,
               CASE WHEN f.jumlah_stok IS NULL THEN 'Tidak tercatat'
                    WHEN f.jumlah_stok < 0 THEN 'Negatif' WHEN f.jumlah_stok = 0 THEN 'Nol'
                    ELSE 'Positif' END AS status,
               nullif(to_jsonb(f) ->> 'jumlah_stok_imputasi', '')::numeric AS imputasi
        FROM dw.fact_persediaan f JOIN dw.dim_produk p USING (produk_id)
        JOIN dw.dim_waktu w USING (waktu_id)
        WHERE w.tanggal = (SELECT max(w2.tanggal) FROM dw.fact_persediaan f2 JOIN dw.dim_waktu w2 USING (waktu_id))
        ORDER BY stok NULLS LAST, p.barcode
    """)
    snapshot = stock[0]["snapshot"] if stock else None
    end = None
    points = []
    if snapshot:
        end = rows(cursor, """
            SELECT CASE WHEN max(w.tanggal) IS NOT NULL
                        THEN least(max(w.tanggal), %(snapshot)s::date - 1) END AS tanggal
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
        """, {"snapshot": snapshot})[0]["tanggal"]
    if end:
        sold = rows(cursor, """
            SELECT p.barcode, sum(f.kuantitas) AS unit
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_produk p USING (produk_id)
            WHERE w.tanggal BETWEEN %(akhir)s::date - 29 AND %(akhir)s::date
            GROUP BY p.barcode
        """, {"akhir": end})
        by_barcode = {r["barcode"]: r["unit"] for r in sold}
        points = [
            {"nama": r["nama"], "barcode": r["barcode"], "terjual": by_barcode.get(r["barcode"], 0),
             "stok": r["imputasi"] if r["imputasi"] is not None else r["stok"]}
            for r in stock if r["stok"] is not None and r["stok"] > 0
        ]
    return {"snapshot": snapshot, "stok": stock, "akhir_periode": end, "slow_moving": points}


def suppliers(cursor, _):
    total = rows(cursor, """
        SELECT (SELECT count(*) FROM dw.dim_supplier WHERE supplier_id <> 0) AS supplier,
               (SELECT coalesce(sum(nilai_retur), 0) FROM dw.fact_retur) AS nilai_retur
    """)[0]
    stock = rows(cursor, """
        SELECT s.nama_supplier AS nama, count(DISTINCT f.produk_id) AS nilai
        FROM dw.fact_persediaan f JOIN dw.dim_supplier s USING (supplier_id)
        JOIN dw.dim_waktu w USING (waktu_id)
        WHERE w.tanggal = (SELECT max(w2.tanggal) FROM dw.fact_persediaan f2 JOIN dw.dim_waktu w2 USING (waktu_id))
        GROUP BY 1 ORDER BY nilai DESC, nama
    """)
    returns = rows(cursor, """
        SELECT s.nama_supplier AS nama, sum(f.nilai_retur) AS nilai
        FROM dw.fact_retur f JOIN dw.dim_supplier s USING (supplier_id)
        GROUP BY 1 ORDER BY nilai DESC, nama
    """)
    return {"total": total, "produk": stock, "retur": returns}


def returns(cursor, filters):
    filtered = """
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
    """
    total = rows(cursor, """
        SELECT coalesce(sum(f.nilai_retur), 0) AS nilai_retur,
               coalesce(sum(f.jumlah_retur), 0) AS unit_retur
    """ + filtered, filters)[0]
    trend = rows(cursor, """
        SELECT date_trunc('month', w.tanggal)::date AS bulan, sum(f.nilai_retur) AS nilai
    """ + filtered + " GROUP BY 1 ORDER BY 1", filters)
    options = rows(cursor, "SELECT DISTINCT nama_supplier AS nama FROM dw.dim_supplier ORDER BY nama")
    return {"total": total, "tren": trend, "supplier": [r["nama"] for r in options if r["nama"] is not None]}


REPORTS = {"penjualan": sales, "produk": products, "persediaan": inventory, "supplier": suppliers, "retur": returns}


def dashboard_report(page, **filters):
    with database() as cursor:
        cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        return REPORTS[page](cursor, filters)
