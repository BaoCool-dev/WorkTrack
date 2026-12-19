#!/usr/bin/env python3
"""sql-check: quét tĩnh câu SQL (sqlc) và migration tìm chỗ dễ chậm.
   Chạy:  python3 scripts/scan/sql-check.py backend/db   (in TSV ra stdout). Không sửa file nào.

   Câu truy vấn (db/queries/*.sql, mỗi khối "-- name: X :many|:one|:exec"):
     NOLIMIT   :many không có LIMIT → trả về không giới hạn khi dữ liệu lớn
     LIKE%     LIKE/ILIKE với % ở đầu → không dùng được index B-tree
     FUNCWHERE lower()/upper()/date()/::date trên cột trong WHERE → bỏ qua index (trừ khi có index biểu thức)
     NOTIN     NOT IN (SELECT …) → chậm và sai khi có NULL; dùng NOT EXISTS
     OFFSET    phân trang OFFSET → trang càng sâu càng chậm
     SUBSEL    sub-select trong danh sách SELECT → chạy lại cho mỗi dòng
     STAR      SELECT * → lấy thừa cột
   Migration (db/migrations/*.sql):
     FKNOIDX   cột khóa ngoại (REFERENCES) không có index nào bắt đầu bằng cột đó → JOIN/DELETE chậm
"""
import glob
import os
import re
import sys

root = sys.argv[1] if len(sys.argv) > 1 else "backend/db"
rows = []


def add(kind, loc, name, detail):
    rows.append((kind, loc, name, detail))


def strip_comments(s):
    return re.sub(r"--[^\n]*", "", s)


# ---------- queries ----------
for path in sorted(glob.glob(os.path.join(root, "queries", "*.sql"))):
    text = open(path, encoding="utf-8").read()
    rel = os.path.relpath(path, os.path.dirname(root))
    parts = re.split(r"(?m)^-- name:\s*(\w+)\s*:(\w+).*$", text)
    # parts = [pre, name1, kind1, body1, name2, ...]
    offset_line = parts[0].count("\n") + 1
    for i in range(1, len(parts), 3):
        name, mode, body = parts[i], parts[i + 1], parts[i + 2]
        line = offset_line
        offset_line += body.count("\n")
        sql = strip_comments(body)
        low = " ".join(sql.lower().split())
        loc = f"{rel}:{line}"
        if not low.startswith(("select", "with")) and " returning " not in low:
            if mode != "many":
                continue
        if mode == "many" and low.startswith(("select", "with")) and " limit " not in f" {low} ":
            add("NOLIMIT", loc, name, ":many không có LIMIT")
        if re.search(r"i?like\s+'%|i?like\s+'%'\s*\|\||i?like\s+concat\('%", low):
            add("LIKE%", loc, name, "LIKE bắt đầu bằng % (không dùng index thường; cân nhắc pg_trgm)")
        where = low.split(" where ", 1)[1] if " where " in low else ""
        where = re.split(r" order by | group by | limit ", where)[0]
        if re.search(r"\b(lower|upper|date|unaccent)\s*\(\s*[a-z_]+\.?[a-z_]*\s*\)|[a-z_]+\.[a-z_]+::date", where):
            add("FUNCWHERE", loc, name, "hàm bọc cột trong WHERE")
        if re.search(r"not\s+in\s*\(\s*select", low):
            add("NOTIN", loc, name, "NOT IN (SELECT …) → NOT EXISTS")
        if re.search(r"\boffset\b", low):
            add("OFFSET", loc, name, "phân trang OFFSET")
        sel = re.match(r"(?:with .*?\)\s*)?select (.*?) from ", low)
        if sel and "(select" in sel.group(1) and not sel.group(1).lstrip().startswith("exists"):
            add("SUBSEL", loc, name, "sub-select trong danh sách cột (chạy theo từng dòng)")
        if re.search(r"select\s+(\w+\.)?\*\s", low):
            add("STAR", loc, name, "SELECT *")

# ---------- migrations: FK không có index ----------
fks = []  # (table, column, loc)
indexed = set()  # (table, first_col)
dropped = set()  # (table, col) bị DROP COLUMN ở migration sau
for path in sorted(glob.glob(os.path.join(root, "migrations", "*.sql"))):
    rel = os.path.relpath(path, os.path.dirname(root))
    raw = open(path, encoding="utf-8").read()
    # chỉ lấy phần Up của goose
    up = re.split(r"(?im)^--\s*\+goose\s+down", raw)[0]
    lines = up.split("\n")
    table = None
    for ln_no, ln in enumerate(lines, 1):
        l = strip_comments(ln).strip().lower()
        m = re.match(r"create table (?:if not exists )?(?:\w+\.)?(\w+)", l)
        if m:
            table = m.group(1)
        m = re.match(r"alter table (?:if exists )?(?:only )?(?:\w+\.)?(\w+)", l)
        if m:
            table = m.group(1)
        m = re.match(r"(?:add column (?:if not exists )?)?\"?(\w+)\"?\s+[a-z].*\breferences\b", l)
        if m and table and "foreign key" not in l and m.group(1) not in ("add", "constraint", "foreign", "primary", "unique"):
            fks.append((table, m.group(1), f"{rel}:{ln_no}"))
        m = re.search(r"drop column (?:if exists )?\"?(\w+)", l)
        if m and table:
            dropped.add((table, m.group(1)))
        m = re.search(r"foreign key\s*\(\s*(\w+)", l)
        if m and table:
            fks.append((table, m.group(1), f"{rel}:{ln_no}"))
        m = re.search(r"\b(\w+)\b[^,]*\bprimary key\b", l)
        if m and table and not l.startswith("primary key"):
            indexed.add((table, m.group(1)))
        m = re.search(r"(?:primary key|unique)\s*\(\s*(\w+)", l)
        if m and table:
            indexed.add((table, m.group(1)))
        if m is None:
            m2 = re.match(r"(\w+)\s+[a-z].*\bunique\b", l)
            if m2 and table:
                indexed.add((table, m2.group(1)))
    for m in re.finditer(
        r"(?is)create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if not exists\s+)?\w*\s*on\s+(?:only\s+)?(?:\w+\.)?(\w+)\s*(?:using\s+\w+\s*)?\(\s*\"?(\w+)",
        strip_comments(up),
    ):
        indexed.add((m.group(1).lower(), m.group(2).lower()))
seen = set()
for table, col, loc in fks:
    if (table, col) in indexed or (table, col) in dropped or (table, col) in seen:
        continue
    seen.add((table, col))
    add("FKNOIDX", loc, f"{table}.{col}", "khóa ngoại chưa có index bắt đầu bằng cột này (kiểm lại bằng DB)")

rank = {"FKNOIDX": 0, "NOLIMIT": 1, "LIKE%": 2, "FUNCWHERE": 3, "NOTIN": 4, "SUBSEL": 5, "OFFSET": 6, "STAR": 7}
rows.sort(key=lambda r: (rank.get(r[0], 9), r[1]))
print("kind\tlocation\tname\tdetail")
for r in rows:
    print("\t".join(r))
