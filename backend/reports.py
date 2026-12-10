from .database import database


def rows(cursor, sql, params=None):
    cursor.execute(sql, params)
    return cursor.fetchall()


def sales(cursor, filters):
    filters = {
        **filters,
        "awal_pembanding": filters.get("awal_pembanding"),
        "akhir_pembanding": filters.get("akhir_pembanding"),
        "status": filters.get("status"),
        "supplier": filters.get("supplier"),
        "produk": filters.get("produk"),
    }
    relation_filter = """
          AND (%(supplier)s::text IS NULL OR EXISTS (
              SELECT 1 FROM dw.fact_persediaan fp JOIN dw.dim_supplier ds USING (supplier_id)
              WHERE fp.produk_id = f.produk_id AND ds.nama_supplier = %(supplier)s
          ))
          AND (%(produk)s::text IS NULL OR EXISTS (
              SELECT 1 FROM dw.dim_produk dp
              WHERE dp.produk_id = f.produk_id AND dp.barcode = %(produk)s
          ))
    """
    filtered = """
        FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_status_transaksi s USING (status_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(status)s::text IS NULL OR s.status = %(status)s)
    """ + relation_filter
    previous_filtered = """
        FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_status_transaksi s USING (status_id)
        WHERE (%(awal_pembanding)s::date IS NULL OR w.tanggal >= %(awal_pembanding)s)
          AND (%(akhir_pembanding)s::date IS NULL OR w.tanggal <= %(akhir_pembanding)s)
          AND (%(status)s::text IS NULL OR s.status = %(status)s)
    """ + relation_filter
    total = rows(cursor, """
        SELECT coalesce(sum(f.subtotal), 0) AS omzet,
               count(DISTINCT (f.nomor_transaksi, f.waktu_id)) AS transaksi
    """ + filtered, filters)[0]
    previous = rows(cursor, """
        SELECT coalesce(sum(f.subtotal), 0) AS omzet,
               count(DISTINCT (f.nomor_transaksi, f.waktu_id)) AS transaksi
    """ + previous_filtered, filters)[0]
    trend = rows(cursor, """
        WITH bulan_aktif AS (
            SELECT date_trunc('month', w.tanggal)::date AS bulan,
                   sum(f.subtotal) AS omzet,
                   count(DISTINCT (f.nomor_transaksi, f.waktu_id)) AS transaksi
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_status_transaksi s USING (status_id)
            WHERE %(status)s::text IS NULL OR s.status = %(status)s
""" + relation_filter + """
            GROUP BY 1
        ), bulan_penuh AS (
            SELECT date_trunc('month', w.tanggal)::date AS bulan, sum(f.subtotal) AS omzet
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_status_transaksi s USING (status_id)
            WHERE (%(status)s::text IS NULL OR s.status = %(status)s)
""" + relation_filter + """
            GROUP BY 1
        )
        SELECT a.bulan, a.omzet, p.omzet AS omzet_sebelumnya,
               (a.omzet - p.omzet) / nullif(p.omzet, 0) AS pertumbuhan,
               a.transaksi
        FROM bulan_aktif a LEFT JOIN bulan_penuh p ON p.bulan = a.bulan - interval '1 month'
        ORDER BY a.bulan
    """, filters)
    trend12 = rows(cursor, """
        WITH batas AS (
            SELECT date_trunc('month', max(w.tanggal))::date AS bulan_akhir
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_status_transaksi s USING (status_id)
            WHERE %(status)s::text IS NULL OR s.status = %(status)s
        ),
        bulan AS (
            SELECT generate_series(
                (SELECT bulan_akhir - interval '11 month' FROM batas),
                (SELECT bulan_akhir FROM batas),
                interval '1 month'
            )::date AS bulan
        ),
        bulanan AS (
            SELECT date_trunc('month', w.tanggal)::date AS bulan,
                   sum(f.subtotal) AS omzet
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_status_transaksi s USING (status_id)
            WHERE %(status)s::text IS NULL OR s.status = %(status)s
""" + relation_filter + """
            GROUP BY 1
        )
        SELECT bulan.bulan,
               coalesce(bulanan.omzet, 0) AS omzet
        FROM bulan
        LEFT JOIN bulanan USING (bulan)
        ORDER BY bulan
    """, filters)
    return {"total": total, "sebelumnya": previous, "tren": trend, "tren12": trend12}


def sales_table(cursor, filters):
    search = (filters.get("search") or "").strip()
    query_filters = {
        "awal": filters.get("awal"),
        "akhir": filters.get("akhir"),
        "status": filters.get("status"),
        "supplier": filters.get("supplier"),
        "produk": filters.get("produk"),
        "search": f"%{search}%" if search else None,
        "limit": filters["limit"],
        "offset": filters["offset"],
    }
    filtered = """
        FROM dw.fact_penjualan f
        JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_status_transaksi s USING (status_id)
        JOIN dw.dim_produk p USING (produk_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(status)s::text IS NULL OR s.status = %(status)s)
          AND (%(supplier)s::text IS NULL OR EXISTS (
              SELECT 1 FROM dw.fact_persediaan fp JOIN dw.dim_supplier ds USING (supplier_id)
              WHERE fp.produk_id = f.produk_id AND ds.nama_supplier = %(supplier)s
          ))
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
          AND (%(search)s::text IS NULL OR f.nomor_transaksi::text ILIKE %(search)s
               OR p.nama_produk ILIKE %(search)s OR coalesce(p.barcode, '') ILIKE %(search)s)
    """
    total = rows(cursor, "SELECT count(*) AS jumlah " + filtered, query_filters)[0]["jumlah"]
    result = rows(cursor, """
        SELECT f.penjualan_id AS id, w.tanggal, f.nomor_transaksi, p.nama_produk AS produk,
               p.barcode, f.kuantitas, f.harga_jual, f.subtotal, s.status
    """ + filtered + """
        ORDER BY w.tanggal DESC, f.nomor_transaksi DESC, f.penjualan_id DESC
        LIMIT %(limit)s OFFSET %(offset)s
    """, query_filters)
    return {"baris": result, "total": total, "limit": query_filters["limit"], "offset": query_filters["offset"]}


def products(cursor, filters):
    filters = {
        **filters,
        "awal": filters.get("awal"),
        "akhir": filters.get("akhir"),
        "status": filters.get("status"),
        "supplier": filters.get("supplier"),
        "produk": filters.get("produk"),
    }
    relation_filter = """
              AND (%(supplier)s::text IS NULL OR EXISTS (
                  SELECT 1 FROM dw.fact_persediaan fp JOIN dw.dim_supplier ds USING (supplier_id)
                  WHERE fp.produk_id = f.produk_id AND ds.nama_supplier = %(supplier)s
              ))
              AND (%(produk)s::text IS NULL OR EXISTS (
                  SELECT 1 FROM dw.dim_produk dp
                  WHERE dp.produk_id = f.produk_id AND dp.barcode = %(produk)s
              ))
    """
    ranking = rows(cursor, """
        WITH produk AS (
            SELECT p.nama_produk AS nama, p.barcode, sum(f.kuantitas) AS nilai
            FROM dw.fact_penjualan f
            JOIN dw.dim_produk p USING (produk_id)
            JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_status_transaksi s USING (status_id)
            WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
              AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
              AND (%(status)s::text IS NULL OR s.status = %(status)s)
""" + relation_filter + """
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
    """, filters)
    groups = rows(cursor, """
        SELECT coalesce(nullif(btrim(p.kelompok_produk), ''), 'Tanpa kelompok') AS nama,
               sum(f.subtotal) AS nilai, sum(f.subtotal) / nullif(sum(sum(f.subtotal)) OVER (), 0) AS bagian
        FROM dw.fact_penjualan f
        JOIN dw.dim_produk p USING (produk_id)
        JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_status_transaksi s USING (status_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(status)s::text IS NULL OR s.status = %(status)s)
""" + relation_filter + """
        GROUP BY 1 ORDER BY nilai DESC, nama
    """, filters)
    top = sorted((r for r in ranking if r["jenis"] == "terlaris"), key=lambda r: (-r["nilai"], r["barcode"]))
    bottom = sorted((r for r in ranking if r["jenis"] == "terendah"), key=lambda r: (r["nilai"], r["barcode"]))
    return {"terlaris": top, "terendah": bottom, "kelompok": groups}


def inventory(cursor, filters):
    filters = {
        **filters,
        "supplier": filters.get("supplier"),
        "produk": filters.get("produk"),
    }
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
          AND (%(supplier)s::text IS NULL OR EXISTS (
              SELECT 1 FROM dw.dim_supplier ds
              WHERE ds.supplier_id = f.supplier_id AND ds.nama_supplier = %(supplier)s
          ))
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
        ORDER BY stok NULLS LAST, p.barcode
    """, filters)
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
              AND (%(supplier)s::text IS NULL OR EXISTS (
                  SELECT 1 FROM dw.fact_persediaan fp JOIN dw.dim_supplier ds USING (supplier_id)
                  WHERE fp.produk_id = f.produk_id AND ds.nama_supplier = %(supplier)s
              ))
              AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
            GROUP BY p.barcode
        """, {**filters, "akhir": end})
        by_barcode = {r["barcode"]: r["unit"] for r in sold}
        points = [
            {"nama": r["nama"], "barcode": r["barcode"], "terjual": by_barcode.get(r["barcode"], 0),
             "stok": r["imputasi"] if r["imputasi"] is not None else r["stok"]}
            for r in stock if r["stok"] is not None and r["stok"] > 0
        ]
    return {"snapshot": snapshot, "stok": stock, "akhir_periode": end, "slow_moving": points}


def suppliers(cursor, filters):
    filters = {
        **filters,
        "awal": filters.get("awal"),
        "akhir": filters.get("akhir"),
        "awal_pembanding": filters.get("awal_pembanding"),
        "akhir_pembanding": filters.get("akhir_pembanding"),
        "supplier": filters.get("supplier"),
        "produk": filters.get("produk"),
    }
    period_filter = """
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        JOIN dw.dim_produk p USING (produk_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
    """
    total = rows(cursor, """
        SELECT (SELECT count(*) FROM dw.dim_supplier WHERE supplier_id <> 0) AS supplier,
               coalesce(sum(f.nilai_retur), 0) AS nilai_retur
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
    """, filters)[0]
    stock = rows(cursor, """
        SELECT s.nama_supplier AS nama,
               count(DISTINCT f.produk_id) AS nilai,
               (f.supplier_id = 0 OR s.nama_supplier IS NULL) AS tak_dikenal
        FROM dw.fact_persediaan f JOIN dw.dim_supplier s USING (supplier_id)
        JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_produk p USING (produk_id)
        WHERE w.tanggal = (SELECT max(w2.tanggal) FROM dw.fact_persediaan f2 JOIN dw.dim_waktu w2 USING (waktu_id))
          AND (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
        GROUP BY s.nama_supplier, f.supplier_id ORDER BY tak_dikenal ASC, nilai DESC, nama
    """, filters)
    returns = rows(cursor, """
        SELECT s.nama_supplier AS nama,
               coalesce(sum(f.nilai_retur), 0) AS nilai,
               coalesce(sum(f.jumlah_retur), 0) AS unit,
               (f.supplier_id = 0 OR s.nama_supplier IS NULL) AS tak_dikenal
    """ + period_filter + """
        GROUP BY s.nama_supplier, f.supplier_id
        ORDER BY tak_dikenal ASC, nilai DESC, nama
    """, filters)
    unknown_stock = rows(cursor, """
        SELECT count(DISTINCT f.produk_id) AS jumlah
        FROM dw.fact_persediaan f
        JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        WHERE w.tanggal = (SELECT max(w2.tanggal) FROM dw.fact_persediaan f2 JOIN dw.dim_waktu w2 USING (waktu_id))
          AND (f.supplier_id = 0 OR s.nama_supplier IS NULL)
    """)[0]["jumlah"]
    unknown_returns = rows(cursor, """
        SELECT count(DISTINCT f.produk_id) AS jumlah
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (f.supplier_id = 0 OR s.nama_supplier IS NULL)
    """, filters)[0]["jumlah"]
    options = rows(cursor, """
        SELECT DISTINCT nama_supplier AS nama
        FROM dw.dim_supplier
        WHERE supplier_id <> 0 AND nama_supplier IS NOT NULL
        ORDER BY nama
    """)
    snapshot = rows(cursor, """
        SELECT max(w.tanggal) AS tanggal
        FROM dw.fact_persediaan f JOIN dw.dim_waktu w USING (waktu_id)
    """)[0]["tanggal"]
    return {
        "total": total,
        "produk": stock,
        "retur": returns,
        "snapshot": snapshot,
        "tak_dikenal": {"produk": unknown_stock, "retur": unknown_returns},
        "supplier": [r["nama"] for r in options],
    }


def returns(cursor, filters):
    filters = {
        **filters,
        "awal": filters.get("awal"),
        "akhir": filters.get("akhir"),
        "awal_pembanding": filters.get("awal_pembanding"),
        "akhir_pembanding": filters.get("akhir_pembanding"),
        "supplier": filters.get("supplier"),
        "produk": filters.get("produk"),
        "tahun_tren": filters.get("tahun_tren"),
    }
    filtered = """
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        JOIN dw.dim_produk p USING (produk_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
    """
    total = rows(cursor, """
        SELECT coalesce(sum(f.nilai_retur), 0) AS nilai_retur,
               coalesce(sum(f.jumlah_retur), 0) AS unit_retur,
               count(DISTINCT f.nomor_retur) AS dokumen
    """ + filtered, filters)[0]
    previous = rows(cursor, """
        SELECT coalesce(sum(f.nilai_retur), 0) AS nilai_retur,
               coalesce(sum(f.jumlah_retur), 0) AS unit_retur
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        JOIN dw.dim_produk p USING (produk_id)
        WHERE (%(awal_pembanding)s::date IS NULL OR w.tanggal >= %(awal_pembanding)s)
          AND (%(akhir_pembanding)s::date IS NULL OR w.tanggal <= %(akhir_pembanding)s)
          AND (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
    """, filters)[0]
    trend = rows(cursor, """
        WITH batas AS (
            SELECT CASE
                       WHEN %(tahun_tren)s::integer IS NOT NULL
                           THEN make_date(%(tahun_tren)s, 1, 1)
                       ELSE (date_trunc('month', max(w.tanggal)) - interval '11 month')::date
                   END AS bulan_awal,
                   CASE
                       WHEN %(tahun_tren)s::integer IS NOT NULL
                           THEN make_date(%(tahun_tren)s, 12, 1)
                       ELSE date_trunc('month', max(w.tanggal))::date
                   END AS bulan_akhir
            FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_supplier s USING (supplier_id)
            JOIN dw.dim_produk p USING (produk_id)
            WHERE (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
              AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
        ),
        bulan AS (
            SELECT generate_series(
                (SELECT bulan_awal FROM batas),
                (SELECT bulan_akhir FROM batas),
                interval '1 month'
            )::date AS bulan
        ),
        bulanan AS (
            SELECT date_trunc('month', w.tanggal)::date AS bulan,
                   sum(f.jumlah_retur) AS unit,
                   sum(f.nilai_retur) AS nilai
            FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
            JOIN dw.dim_supplier s USING (supplier_id)
            JOIN dw.dim_produk p USING (produk_id)
            WHERE (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
              AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
            GROUP BY 1
        )
        SELECT bulan.bulan,
               coalesce(bulanan.unit, 0) AS unit,
               coalesce(bulanan.nilai, 0) AS nilai
        FROM bulan LEFT JOIN bulanan USING (bulan)
        ORDER BY bulan
    """, filters)
    trend_all = rows(cursor, """
        SELECT date_trunc('year', w.tanggal)::date AS tahun,
               sum(f.jumlah_retur) AS unit,
               sum(f.nilai_retur) AS nilai
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        JOIN dw.dim_produk p USING (produk_id)
        WHERE (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
        GROUP BY 1
        ORDER BY 1
    """, filters)
    per_produk = rows(cursor, """
        SELECT p.nama_produk AS nama, p.barcode,
               coalesce(nullif(btrim(s.nama_supplier), ''), 'Tidak diketahui') AS supplier,
               sum(f.jumlah_retur) AS unit,
               sum(f.nilai_retur) AS nilai
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_produk p USING (produk_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
        GROUP BY p.nama_produk, p.barcode, s.nama_supplier
        ORDER BY unit DESC, nilai DESC, nama
    """, filters)
    per_supplier = rows(cursor, """
        SELECT coalesce(nullif(btrim(s.nama_supplier), ''), 'Tidak diketahui') AS nama,
               (f.supplier_id = 0 OR s.nama_supplier IS NULL) AS tak_dikenal,
               sum(f.jumlah_retur) AS unit,
               sum(f.nilai_retur) AS nilai
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
        JOIN dw.dim_supplier s USING (supplier_id)
        JOIN dw.dim_produk p USING (produk_id)
        WHERE (%(awal)s::date IS NULL OR w.tanggal >= %(awal)s)
          AND (%(akhir)s::date IS NULL OR w.tanggal <= %(akhir)s)
          AND (%(supplier)s::text IS NULL OR s.nama_supplier = %(supplier)s)
          AND (%(produk)s::text IS NULL OR p.barcode = %(produk)s)
        GROUP BY s.nama_supplier, f.supplier_id
        ORDER BY tak_dikenal ASC, unit DESC, nilai DESC, nama
    """, filters)
    options = rows(cursor, """
        SELECT DISTINCT nama_supplier AS nama
        FROM dw.dim_supplier
        WHERE supplier_id <> 0 AND nama_supplier IS NOT NULL
        ORDER BY nama
    """)
    return {
        "total": total,
        "sebelumnya": previous,
        "tren": trend,
        "tren_semua": trend_all,
        "per_produk": per_produk,
        "per_supplier": per_supplier,
        "supplier": [r["nama"] for r in options],
    }


REPORTS = {"penjualan": sales, "produk": products, "persediaan": inventory, "supplier": suppliers, "retur": returns}


def dashboard_meta(cursor):
    penjualan = rows(cursor, """
        SELECT min(w.tanggal) AS awal, max(w.tanggal) AS akhir
        FROM dw.fact_penjualan f JOIN dw.dim_waktu w USING (waktu_id)
    """)[0]
    retur = rows(cursor, """
        SELECT min(w.tanggal) AS awal, max(w.tanggal) AS akhir
        FROM dw.fact_retur f JOIN dw.dim_waktu w USING (waktu_id)
    """)[0]
    stok_snapshot = rows(cursor, """
        SELECT max(w.tanggal) AS tanggal
        FROM dw.fact_persediaan f JOIN dw.dim_waktu w USING (waktu_id)
    """)[0]["tanggal"]
    suppliers = rows(cursor, """
        SELECT DISTINCT nama_supplier AS nama
        FROM dw.dim_supplier
        WHERE supplier_id <> 0 AND nama_supplier IS NOT NULL
        ORDER BY nama
    """)
    products = rows(cursor, """
        SELECT barcode AS value, nama_produk AS label
        FROM dw.dim_produk
        WHERE barcode IS NOT NULL
        ORDER BY nama_produk, barcode
    """)

    def iso_range(value):
        if value["awal"] is None or value["akhir"] is None:
            return {"awal": None, "akhir": None}
        return {"awal": value["awal"].isoformat(), "akhir": value["akhir"].isoformat()}

    return {
        "penjualan": iso_range(penjualan),
        "retur": iso_range(retur),
        "stok_snapshot": stok_snapshot.isoformat() if stok_snapshot is not None else None,
        "pemasok": [{"value": r["nama"], "label": r["nama"]} for r in suppliers],
        "produk": [{"value": r["value"], "label": r["label"]} for r in products],
    }


def dashboard_report(page, **filters):
    with database() as cursor:
        cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        return REPORTS[page](cursor, filters)


def dashboard_sales_table(**filters):
    with database() as cursor:
        cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        return sales_table(cursor, filters)
