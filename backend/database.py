import os
from contextlib import contextmanager

import psycopg2
from psycopg2.extras import Json, RealDictCursor, execute_values


@contextmanager
def database():
    conn = psycopg2.connect(
        host=os.getenv("HOMEMEALS_DB_HOST", "127.0.0.1"),
        port=os.getenv("HOMEMEALS_DB_PORT", "5432"),
        dbname=os.getenv("HOMEMEALS_DB_NAME", "homemeals_dw"),
        user=os.getenv("HOMEMEALS_DB_USER", "postgres"),
        password=os.getenv("HOMEMEALS_DB_PASSWORD", ""),
        connect_timeout=5,
    )
    try:
        with conn, conn.cursor(cursor_factory=RealDictCursor) as cursor:
            yield cursor
    finally:
        conn.close()


AUDIT_FIELDS = "id, nama_file, waktu_impor, dibaca, dimuat, sudah_ada, perlu_ditinjau"


def store_sales(filename, payload, parsed, *, dbf_original=None):
    read_count, identical, records, issues = parsed
    with database() as cursor:
        # The notebook assigned IDs directly and did not create a sequence.
        cursor.execute("SET LOCAL lock_timeout = '10s'")
        cursor.execute("LOCK TABLE dw.dim_waktu, dw.fact_penjualan IN SHARE ROW EXCLUSIVE MODE")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS stg.impor_penjualan (
                id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                nama_file text NOT NULL,
                waktu_impor timestamptz NOT NULL DEFAULT now(),
                dibaca integer NOT NULL,
                dimuat integer NOT NULL,
                sudah_ada integer NOT NULL,
                perlu_ditinjau integer NOT NULL,
                rincian jsonb NOT NULL,
                csv_asli bytea NOT NULL
            );
            CREATE TEMP TABLE penjualan_unggahan (
                baris integer, nomor_transaksi text, tanggal date, barcode text,
                status text, kuantitas numeric(10, 2), harga_jual numeric(15, 2),
                subtotal numeric(15, 2), flag_anomali boolean, flag_harga_tidak_wajar boolean
            ) ON COMMIT DROP;
        """)
        if dbf_original is not None:
            cursor.execute("ALTER TABLE stg.impor_penjualan ADD COLUMN IF NOT EXISTS dbf_asli bytea")
        if records:
            execute_values(cursor, "INSERT INTO penjualan_unggahan VALUES %s", records, page_size=3000)

        cursor.execute("""
            CREATE TEMP TABLE penjualan_hasil ON COMMIT DROP AS
            SELECT u.*, p.produk_id, s.status_id,
                   COALESCE(w.waktu_id, to_char(u.tanggal, 'YYYYMMDD')::integer) AS waktu_id,
                   CASE
                       WHEN p.produk_id IS NULL THEN 'Barcode belum terdaftar di dimensi produk'
                       WHEN s.status_id IS NULL THEN 'Status belum terdaftar di dimensi transaksi'
                       WHEN f.penjualan_id IS NULL THEN 'baru'
                       WHEN ROW(f.status_id, f.kuantitas, f.harga_jual, f.subtotal,
                                f.flag_anomali, f.flag_harga_tidak_wajar) IS NOT DISTINCT FROM
                            ROW(s.status_id, u.kuantitas, u.harga_jual, u.subtotal,
                                u.flag_anomali, u.flag_harga_tidak_wajar) THEN 'sudah_ada'
                       ELSE 'Kunci sudah ada di warehouse dengan isi berbeda'
                   END AS hasil
            FROM penjualan_unggahan u
            LEFT JOIN dw.dim_produk p ON p.barcode = u.barcode
            LEFT JOIN dw.dim_status_transaksi s ON s.status = u.status
            LEFT JOIN dw.dim_waktu w ON w.tanggal = u.tanggal
            LEFT JOIN dw.fact_penjualan f ON f.nomor_transaksi = u.nomor_transaksi
                AND f.produk_id = p.produk_id AND f.waktu_id = w.waktu_id;
        """)
        cursor.execute("SELECT baris, hasil FROM penjualan_hasil WHERE hasil NOT IN ('baru', 'sudah_ada')")
        issues.extend({"baris": row["baris"], "alasan": row["hasil"]} for row in cursor.fetchall())
        cursor.execute("SELECT count(*) AS total FROM penjualan_hasil WHERE hasil = 'sudah_ada'")
        identical += cursor.fetchone()["total"]

        cursor.execute("""
            WITH tanggal_baru AS (
                SELECT min(tanggal) AS awal, max(tanggal) AS akhir
                FROM penjualan_hasil WHERE hasil = 'baru'
            ), kalender AS (
                SELECT min(tanggal) AS awal, max(tanggal) AS akhir FROM dw.dim_waktu
            )
            INSERT INTO dw.dim_waktu (waktu_id, tanggal, hari, nama_hari, bulan, nama_bulan,
                                      kuartal, tahun, is_weekend)
            SELECT to_char(g.hari, 'YYYYMMDD')::integer, g.hari::date,
                   extract(day FROM g.hari)::integer,
                   (ARRAY['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'])
                       [extract(isodow FROM g.hari)::integer],
                   extract(month FROM g.hari)::integer,
                   (ARRAY['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus',
                          'September','Oktober','November','Desember'])[extract(month FROM g.hari)::integer],
                   extract(quarter FROM g.hari)::integer, extract(year FROM g.hari)::integer,
                   extract(isodow FROM g.hari) >= 6
            FROM tanggal_baru t CROSS JOIN kalender k
            CROSS JOIN LATERAL generate_series(least(t.awal, k.awal)::timestamp,
                greatest(t.akhir, k.akhir)::timestamp, interval '1 day') g(hari)
            WHERE t.awal IS NOT NULL
            ON CONFLICT (tanggal) DO NOTHING;
        """)
        cursor.execute("""
            INSERT INTO dw.fact_penjualan (penjualan_id, waktu_id, produk_id, status_id,
                nomor_transaksi, kuantitas, harga_jual, subtotal, flag_anomali, flag_harga_tidak_wajar)
            SELECT (SELECT COALESCE(max(penjualan_id), 0) FROM dw.fact_penjualan)
                    + row_number() OVER (ORDER BY h.baris),
                   w.waktu_id, h.produk_id, h.status_id, h.nomor_transaksi, h.kuantitas,
                   h.harga_jual, h.subtotal, h.flag_anomali, h.flag_harga_tidak_wajar
            FROM penjualan_hasil h JOIN dw.dim_waktu w ON w.tanggal = h.tanggal
            WHERE h.hasil = 'baru';
        """)
        loaded = cursor.rowcount
        issues.sort(key=lambda item: item["baris"])
        cursor.execute(f"""
            INSERT INTO stg.impor_penjualan
                (nama_file, dibaca, dimuat, sudah_ada, perlu_ditinjau, rincian, csv_asli)
            VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING {AUDIT_FIELDS}
        """, (filename, read_count, loaded, identical, len(issues), Json(issues), payload))
        result = dict(cursor.fetchone())
        if dbf_original is not None:
            cursor.execute("UPDATE stg.impor_penjualan SET dbf_asli = %s WHERE id = %s",
                           (dbf_original, result["id"]))
        result["rincian"] = issues[:50]
        return result


def import_history(import_id=None):
    with database() as cursor:
        cursor.execute("SELECT to_regclass('stg.impor_penjualan') AS tabel")
        if cursor.fetchone()["tabel"] is None:
            return [] if import_id is None else None
        if import_id is None:
            cursor.execute(f"SELECT {AUDIT_FIELDS} FROM stg.impor_penjualan ORDER BY id DESC LIMIT 100")
            return cursor.fetchall()
        cursor.execute(
            f"SELECT {AUDIT_FIELDS}, rincian FROM stg.impor_penjualan WHERE id = %s",
            (import_id,),
        )
        return cursor.fetchone()


def sales_dashboard():
    with database() as cursor:
        cursor.execute("""
            SELECT COALESCE(sum(subtotal), 0) AS omzet,
                   count(DISTINCT (nomor_transaksi, waktu_id)) AS transaksi,
                   COALESCE(sum(kuantitas), 0) AS unit
            FROM dw.fact_penjualan
        """)
        totals = cursor.fetchone()
        cursor.execute("""
            SELECT date_trunc('month', w.tanggal)::date AS bulan, sum(f.subtotal) AS omzet
            FROM dw.fact_penjualan f JOIN dw.dim_waktu w ON w.waktu_id = f.waktu_id
            GROUP BY 1 ORDER BY 1 DESC LIMIT 12
        """)
        return {"total": totals, "tren": list(reversed(cursor.fetchall()))}
