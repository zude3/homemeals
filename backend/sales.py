import csv
import io
from collections import defaultdict
from datetime import date
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP


REQUIRED_FIELDS = {
    "NO_TRANS", "TANGGAL", "BARCODE", "QTTY", "HJUAL", "HBELI", "SUBTOTAL", "TRANS_STAT",
}
CENT = Decimal("0.01")


def number(value, maximum):
    result = Decimal(value)
    if not result.is_finite() or abs(result) >= maximum:
        raise ValueError("Nilai angka di luar kapasitas kolom")
    result = result.quantize(CENT, rounding=ROUND_HALF_UP)
    if abs(result) >= maximum:
        raise ValueError("Nilai angka di luar kapasitas kolom")
    return result


def parse_sales(payload):
    reader = csv.DictReader(io.StringIO(payload.decode("utf-8-sig"), newline=""), strict=True)
    fields = [name.strip().upper() for name in (reader.fieldnames or [])]
    missing = REQUIRED_FIELDS - set(fields)
    if missing:
        raise ValueError("Kolom wajib belum ada: " + ", ".join(sorted(missing)))
    if len(fields) != len(set(fields)):
        raise ValueError("Header CSV berisi nama kolom ganda.")
    reader.fieldnames = fields

    groups = defaultdict(list)
    issues = []
    read_count = 0
    for row in reader:
        line = reader.line_num
        read_count += 1
        try:
            if None in row or any(value is None for value in row.values()):
                raise ValueError("Jumlah kolom tidak sesuai header")
            tx, barcode = row["NO_TRANS"].strip(), row["BARCODE"].strip()
            if not tx or not barcode or '\x00' in tx + barcode:
                raise ValueError("Nomor transaksi atau barcode tidak valid")
            day = date.fromisoformat(row["TANGGAL"].strip())
            if day.year < 1000:
                raise ValueError("Tahun transaksi tidak valid")
            status = row["TRANS_STAT"].strip().upper()
            status = "CLOSED" if status == "CLOSE" else status
            if status not in {"OPEN", "CLOSED"}:
                raise ValueError("Status transaksi di luar OPEN dan CLOSED")
            qty = number(row["QTTY"].strip(), 10**8)
            price = number(row["HJUAL"].strip(), 10**13)
            cost = number(row["HBELI"].strip(), 10**13)
            subtotal = number(row["SUBTOTAL"].strip(), 10**13)
            if status == "OPEN" and 1012 <= qty <= 8997:
                raise ValueError("Anomali kuantitas OPEN menurut aturan ETL HomeMeals")
        except (ValueError, InvalidOperation) as error:
            reason = str(error) if isinstance(error, ValueError) else "Format angka tidak valid"
            issues.append({"baris": line, "alasan": reason})
            continue

        subtotal_hitungan = (qty * price).quantize(CENT, rounding=ROUND_HALF_UP)
        values = (status, qty, price, subtotal, subtotal_hitungan != subtotal, price == 0 or cost > price)
        groups[(tx, day, barcode)].append((line, values))

    if not read_count:
        raise ValueError("CSV hanya berisi header atau kosong.")

    records = []
    identical = 0
    for key, items in groups.items():
        line, values = items[0]
        if any(other != values for _, other in items):
            issues.extend({"baris": i, "alasan": "Isi berbeda untuk kunci yang sama di CSV"} for i, _ in items)
            continue
        identical += len(items) - 1
        records.append((line, *key, *values))
    return read_count, identical, records, issues
