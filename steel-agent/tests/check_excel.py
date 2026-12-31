"""Independently check actual Edge downloads against the SQLite snapshot."""
import sqlite3
from pathlib import Path

from openpyxl import load_workbook

data = Path(__file__).resolve().parents[1] / "data"
db = sqlite3.connect((data / "demo.sqlite").as_uri() + "?mode=ro", uri=True)
book = load_workbook(data / "checks" / "quote.xlsx", read_only=True, data_only=True)
assert book.sheetnames == ["Tổng hợp", "Báo giá", "Phương án giao", "Điều chuyển"]
price = db.execute("SELECT price FROM products WHERE sku='T10'").fetchone()[0]
assert book.worksheets[1]["E3"].value == price * 5000
available = db.execute(
    "SELECT available FROM inventory WHERE sku='T10' AND warehouse='Đồng Nai'"
).fetchone()[0]
assert book.worksheets[3]["E3"].value == 5000 - available
book.close()
late = load_workbook(data / "checks" / "late.xlsx", read_only=True, data_only=True)
rows = list(late.worksheets[1].iter_rows(min_row=3, values_only=True))
expected = db.execute("""
    SELECT o.id, o.customer, o.sku, p.name, o.warehouse, o.kg, o.due, o.kg*o.price
    FROM orders o JOIN products p USING(sku)
    WHERE o.delivered IS NULL AND o.due < (SELECT as_of FROM snapshot)
    ORDER BY o.due,o.id
""").fetchall()
assert rows == expected
late.close()
db.close()
print("Excel OK: 4 quote sheets,", len(rows), "overdue orders verified")
