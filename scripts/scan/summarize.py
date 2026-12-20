#!/usr/bin/env python3
"""Gộp các file kết quả thô trong thư mục run thành bao-cao.md.
   Chạy:  python3 scripts/scan/summarize.py <thư mục run>"""
import collections
import csv
import json
import os
import sys

RUN = sys.argv[1]
out = []
totals = []  # (nhóm, mục, số lượng, file thô)
LIMIT = 40


def p(*lines):
    out.extend(lines)


def path(name):
    return os.path.join(RUN, name)


def read(name):
    try:
        with open(path(name), encoding="utf-8") as f:
            return f.read()
    except FileNotFoundError:
        return None


def tsv(name):
    t = read(name)
    if not t or not t.strip():
        return None
    rows = list(csv.reader(t.strip().split("\n"), delimiter="\t"))
    return rows[0], rows[1:]


def err_note(name):
    e = read(name)
    if e and e.strip() and "No circular dependency" not in e and "downloading" not in e.strip().split("\n")[-1]:
        tail = "\n".join(e.strip().split("\n")[-6:])
        p("", f"> ⚠ Công cụ báo lỗi (xem `{name}`):", "", "```", tail, "```")


def table(header, rows, limit=LIMIT):
    p("", "| " + " | ".join(header) + " |", "|" + "---|" * len(header))
    for r in rows[:limit]:
        p("| " + " | ".join(str(c).replace("|", "\\|") for c in r) + " |")
    if len(rows) > limit:
        p("", f"_… còn {len(rows) - limit} dòng nữa trong file thô._")


def section_tsv(group, title, name, kinds_desc):
    res = tsv(name)
    if res is None:
        return
    header, rows = res
    by = collections.Counter(r[0] for r in rows)
    for k, desc in kinds_desc.items():
        totals.append((group, desc, by.get(k, 0), name))
    p("", f"### {title}", "", f"File thô: `{name}` — tổng {len(rows)} dòng.")
    for k, desc in kinds_desc.items():
        sub = [r[1:] for r in rows if r[0] == k]
        if not sub:
            continue
        p("", f"**{k}: {desc}** ({len(sub)})")
        table(header[1:], sub)


meta = read("meta.txt") or ""
p("# Báo cáo quét code thừa / logic chậm", "", "```", meta.strip(), "```")
p("", "Đây là quét TĨNH bằng heuristic: mỗi dòng là chỗ *nên xem*, không phải lỗi chắc chắn.",
  "Gửi file này cho Claude để lọc báo động giả và xếp ưu tiên.")

# ================= BACKEND =================
if any(os.path.exists(path(n)) for n in ("go-loops.tsv", "go-lint.json", "sql.tsv")):
    p("", "## Backend (Go)")

section_tsv("Backend", "Vòng lặp & N+1 (n1check)", "go-loops.tsv", {
    "N1": "gọi hàm nhận ctx (DB/repo/API) trong vòng for — nghi N+1",
    "DEFER": "defer trong vòng for",
    "NEST3": "vòng for lồng ≥3 tầng",
    "SEARCH": "vòng trong chỉ dò tìm (O(n²), nên dùng map)",
})
err_note("go-loops.err")

dc = read("go-deadcode.txt")
if dc is not None:
    lines = [l for l in dc.strip().split("\n") if l.strip()]
    totals.append(("Backend", "hàm không bao giờ được gọi (deadcode)", len(lines), "go-deadcode.txt"))
    p("", "### Hàm chết (deadcode)", "",
      "Hàm không với tới được từ `main` (cmd/api, cmd/seed). Hàm chỉ test dùng cũng nằm ở đây.")
    table(["vị trí: hàm"], [[l] for l in lines], 80)
    err_note("go-deadcode.err")

gl = read("go-lint.json")
if gl:
    try:
        data = json.loads(gl)
        issues = data.get("Issues") or []
    except json.JSONDecodeError:
        issues = []
        p("", "> ⚠ go-lint.json không đọc được.")
    by = collections.defaultdict(list)
    for it in issues:
        pos = it.get("Pos", {})
        by[it.get("FromLinter", "?")].append(
            [f'{pos.get("Filename", "")}:{pos.get("Line", "")}', it.get("Text", "").replace("\n", " ")[:160]])
    desc = {
        "unused": "code không dùng", "unparam": "tham số/trả về thừa", "ineffassign": "gán vô ích",
        "wastedassign": "gán vô ích", "dupl": "khối code lặp", "goconst": "chuỗi lặp nên thành hằng",
        "gocognit": "hàm khó hiểu (cognitive complexity)", "gocyclo": "hàm nhiều nhánh",
        "nestif": "if lồng sâu", "funlen": "hàm quá dài", "prealloc": "slice nên cấp phát trước",
        "perfsprint": "Sprintf chậm không cần", "gocritic": "gocritic (hiệu năng/chẩn đoán)",
    }
    p("", "### golangci-lint (cấu hình quét riêng)")
    for linter in sorted(by, key=lambda k: -len(by[k])):
        totals.append(("Backend", f"{linter}: {desc.get(linter, '')}", len(by[linter]), "go-lint.json"))
        p("", f"**{linter}** — {desc.get(linter, '')} ({len(by[linter])})")
        table(["vị trí", "nội dung"], by[linter], 25)
err_note("go-lint.err")

section_tsv("Backend", "Câu SQL & migration", "sql.tsv", {
    "FKNOIDX": "khóa ngoại chưa có index (theo migration)",
    "NOLIMIT": ":many không LIMIT",
    "LIKE%": "LIKE bắt đầu bằng %",
    "FUNCWHERE": "hàm bọc cột trong WHERE",
    "NOTIN": "NOT IN (SELECT)",
    "SUBSEL": "sub-select trong danh sách cột",
    "OFFSET": "phân trang OFFSET",
    "STAR": "SELECT *",
})
db = tsv("db-fk-no-index.tsv")
if db is not None:
    header, rows = db
    rows = [r for r in rows if r and not r[0].startswith("(")]
    totals.append(("Backend", "khóa ngoại chưa có index (theo DB thật)", len(rows), "db-fk-no-index.tsv"))
    p("", "### Khóa ngoại chưa có index (hỏi thẳng PostgreSQL local)")
    table(header, rows)

# ================= FRONTEND =================
if os.path.exists(path("fe-eslint.json")) or os.path.exists(path("fe-loops.tsv")):
    p("", "## Frontend (React/TS)")

section_tsv("Frontend", "Vòng lặp lồng / O(n²)", "fe-loops.tsv", {
    "NEST3": "vòng lặp lồng ≥3 tầng",
    "AWAIT": "await trong vòng lặp (gọi tuần tự)",
    "SEARCH": ".find/.filter/.includes trong vòng lặp (O(n²))",
    "SORT": ".sort() trong vòng lặp",
})
err_note("fe-loops.err")

es = read("fe-eslint.json")
if es:
    try:
        files = json.loads(es)
    except json.JSONDecodeError:
        files = []
        p("", "> ⚠ fe-eslint.json không đọc được.")
    by = collections.defaultdict(list)
    for f in files:
        for m in f["messages"]:
            by[m["rule"]].append([f'{f["file"]}:{m["line"]}', m["msg"][:160]])
    p("", "### ESLint + luật độ phức tạp")
    for rule in sorted(by, key=lambda k: -len(by[k])):
        totals.append(("Frontend", f"eslint {rule}", len(by[rule]), "fe-eslint.json"))
        p("", f"**{rule}** ({len(by[rule])})")
        table(["vị trí", "nội dung"], by[rule], 25)
err_note("fe-eslint.err")

kn = read("fe-knip.md")
if kn is not None:
    p("", "### Code/file/package không dùng (knip)", "")
    lines = kn.strip().split("\n")
    heads = [l for l in lines if l.startswith("## ")]
    for h in heads:
        totals.append(("Frontend", "knip " + h[3:].strip(), "xem mục", "fe-knip.md"))
    p(*[("#" + l if l.startswith("## ") else l) for l in lines[:250]])
    if len(lines) > 250:
        p("", f"_… còn {len(lines) - 250} dòng trong `fe-knip.md`._")
    err_note("fe-knip.err")

ci = read("fe-circular.txt")
if ci is not None:
    lines = [l for l in ci.strip().split("\n") if l.strip()]
    p("", "### Import vòng tròn (madge)", "", "```", *lines[-60:], "```")
    err_note("fe-circular.err")

# ================= TRÙNG LẶP =================
jd = read("jscpd/jscpd-report.json")
if jd:
    try:
        rep = json.loads(jd)
        dups = rep.get("duplicates", [])
        stat = rep.get("statistics", {}).get("total", {})
        totals.append(("Chung", "khối code trùng lặp (jscpd)", len(dups), "jscpd/jscpd-report.json"))
        p("", "## Code trùng lặp (jscpd)", "",
          f'Tổng: {stat.get("duplicatedLines", "?")} dòng trùng / {stat.get("lines", "?")} dòng '
          f'({stat.get("percentage", "?")}%), {len(dups)} cặp.')
        rows = sorted(dups, key=lambda d: -d.get("lines", 0))
        table(["dòng", "chỗ 1", "chỗ 2"], [[
            d.get("lines"),
            f'{d["firstFile"]["name"]}:{d["firstFile"]["start"]}-{d["firstFile"]["end"]}',
            f'{d["secondFile"]["name"]}:{d["secondFile"]["start"]}-{d["secondFile"]["end"]}',
        ] for d in rows], 30)
    except (json.JSONDecodeError, KeyError) as e:
        p("", f"> ⚠ Không đọc được báo cáo jscpd: {e}")
err_note("jscpd.err")

# ================= TỔNG QUAN (chèn lên đầu) =================
summary = ["", "## Tổng quan", "", "| Nhóm | Mục | Số lượng | File thô |", "|---|---|---|---|"]
summary += [f"| {g} | {m} | {n} | `{f}` |" for g, m, n, f in totals]
out[8:8] = summary

with open(path("bao-cao.md"), "w", encoding="utf-8") as f:
    f.write("\n".join(out) + "\n")
print(path("bao-cao.md"))
