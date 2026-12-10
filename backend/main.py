import csv
import logging
from datetime import date
from pathlib import PureWindowsPath
from struct import error as StructError
from typing import Literal

import psycopg2
from dbfread import MissingMemoFile
from fastapi import FastAPI, Header, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .database import database, import_history, sales_dashboard, store_sales
from .dbf_extract import extract_sales_dbf
from .reports import dashboard_meta, dashboard_report, dashboard_sales_table
from .sales import parse_sales


app = FastAPI(title="HomeMeals BI")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
logger = logging.getLogger(__name__)
MAX_UPLOAD_SIZE = 25 * 1024 * 1024


@app.exception_handler(psycopg2.Error)
async def database_error(request, error):
    logger.error("Operasi PostgreSQL gagal: %s (%s)", type(error).__name__, error.pgcode)
    return JSONResponse(
        status_code=503,
        content={"detail": "Database belum siap. Periksa koneksi dan skema homemeals_dw."},
    )


@app.post("/impor/penjualan", status_code=201)
def import_sales(file: UploadFile, x_homemeals_client: str = Header(default="")):
    if x_homemeals_client != "web":
        raise HTTPException(403, "Gunakan halaman Impor Data HomeMeals.")
    filename = PureWindowsPath(file.filename or "").name
    extension = PureWindowsPath(filename).suffix.lower()
    if extension not in {".csv", ".dbf"}:
        raise HTTPException(415, "Pilih file penjualan berformat DBF atau CSV.")
    payload = file.file.read(MAX_UPLOAD_SIZE + 1)
    if len(payload) > MAX_UPLOAD_SIZE:
        raise HTTPException(413, "Ukuran file maksimal 25 MiB.")
    dbf_original = payload if extension == ".dbf" else None
    if dbf_original is not None:
        try:
            payload = extract_sales_dbf(dbf_original)
        except MissingMemoFile as error:
            raise HTTPException(422, "DBF ini memerlukan file memo. Ekspor tabel penjualan ke CSV terlebih dahulu.") from error
        except UnicodeError as error:
            raise HTTPException(422, "Encoding DBF tidak cocok. Periksa file dari sistem kasir.") from error
        except (ValueError, StructError, LookupError) as error:
            raise HTTPException(422, "DBF tidak bisa dibaca. Periksa file sumber penjualan.") from error
    try:
        parsed = parse_sales(payload)
    except UnicodeError as error:
        raise HTTPException(422, "Simpan ulang CSV dengan encoding UTF-8.") from error
    except csv.Error as error:
        raise HTTPException(422, "Struktur CSV tidak bisa dibaca.") from error
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    return store_sales(filename, payload, parsed, dbf_original=dbf_original)


@app.get("/impor")
def history():
    return import_history()


@app.get("/impor/{import_id}")
def details(import_id: int):
    result = import_history(import_id)
    if result is None:
        raise HTTPException(404, "Riwayat impor tidak ditemukan.")
    return result


@app.get("/dashboard")
def dashboard():
    return sales_dashboard()


@app.get("/dashboard/meta")
def meta():
    with database() as cursor:
        cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        return dashboard_meta(cursor)


@app.get("/dashboard/penjualan/tabel")
def sales_table_report(
    awal: date | None = None,
    akhir: date | None = None,
    status: Literal["OPEN", "CLOSED"] | None = None,
    supplier: str | None = None,
    produk: str | None = None,
    cari: str | None = Query(default=None, max_length=100),
    halaman: int = Query(default=1, ge=1),
    ukuran: int = Query(default=20, ge=1, le=100),
):
    if awal and akhir and awal > akhir:
        raise HTTPException(422, "Tanggal awal harus lebih kecil atau sama dengan tanggal akhir.")
    return dashboard_sales_table(
        awal=awal,
        akhir=akhir,
        status=status,
        supplier=supplier,
        produk=produk,
        search=cari,
        limit=ukuran,
        offset=(halaman - 1) * ukuran,
    )


@app.get("/dashboard/{page}")
def report(
    page: Literal["penjualan", "produk", "persediaan", "supplier", "retur"],
    awal: date | None = None,
    akhir: date | None = None,
    awal_pembanding: date | None = None,
    akhir_pembanding: date | None = None,
    status: Literal["OPEN", "CLOSED"] | None = None,
    supplier: str | None = None,
    produk: str | None = None,
    tahun_tren: int | None = Query(default=None, ge=1000, le=9999),
):
    if awal and akhir and awal > akhir:
        raise HTTPException(422, "Tanggal awal harus lebih kecil atau sama dengan tanggal akhir.")
    if awal_pembanding and akhir_pembanding and awal_pembanding > akhir_pembanding:
        raise HTTPException(422, "Tanggal awal pembanding harus lebih kecil atau sama dengan tanggal akhir pembanding.")
    return dashboard_report(
        page,
        awal=awal,
        akhir=akhir,
        awal_pembanding=awal_pembanding,
        akhir_pembanding=akhir_pembanding,
        status=status,
        supplier=supplier,
        produk=produk,
        tahun_tren=tahun_tren,
    )
