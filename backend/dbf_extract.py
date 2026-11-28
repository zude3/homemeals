import csv
import io
from datetime import datetime
from pathlib import Path
from struct import unpack_from
from tempfile import TemporaryDirectory

from dbfread import DBF


def csv_value(column, value):
    if isinstance(value, datetime):
        if column.upper() == "JAM":
            return value.time().isoformat()
        if column.upper() == "TANGGAL":
            return value.date().isoformat()
    return value


def extract_sales_dbf(payload):
    if len(payload) < 33:
        raise ValueError("Header DBF tidak lengkap.")
    count, header_length, record_length = unpack_from("<IHH", payload, 4)
    if header_length < 33 or record_length < 2 or header_length + count * record_length > len(payload):
        raise ValueError("Ukuran record DBF tidak sesuai dengan header.")

    # dbfread uses a file path and checks for companion files in the same directory.
    with TemporaryDirectory(prefix="homemeals-dbf-") as folder:
        source = Path(folder) / "penjualan.dbf"
        source.write_bytes(payload)
        table = DBF(str(source), char_decode_errors="strict")
        with io.StringIO(newline="") as output:
            writer = csv.writer(output)
            writer.writerow([column.upper() for column in table.field_names])
            for record in table:
                writer.writerow([csv_value(column, record[column]) for column in table.field_names])
            return output.getvalue().encode("utf-8")
