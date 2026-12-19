#!/usr/bin/env bash
# Quét TĨNH toàn project tìm code thừa, logic lồng nhau làm chậm, N+1, code tệ → báo cáo markdown.
# CHỈ ĐỌC code: không sửa file app, không đổi nhánh, không commit. Không thêm gì vào go.mod/package.json
# (công cụ thiếu được gọi qua `go run …@latest` / `npx --yes`, lần đầu cần mạng).
#
#   ./scripts/scan-code.sh          # quét cả backend + frontend
#   ./scripts/scan-code.sh be       # chỉ backend Go
#   ./scripts/scan-code.sh fe       # chỉ frontend
# Kết quả: .ai-log/scan/<YYYYMMDD-HHMM>/bao-cao.md (+ file thô từng công cụ)
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"; cd "$ROOT"
PART="${1:-all}"
RUN=".ai-log/scan/$(date +%Y%m%d-%H%M)"; mkdir -p "$RUN"; RUN="$(cd "$RUN" && pwd)"
SCAN="$ROOT/scripts/scan"
DEV_URL="${DATABASE_URL:-postgres://worktrack:worktrack@localhost:5432/worktrack?sslmode=disable}"
has() { command -v "$1" >/dev/null 2>&1; }
step() { printf '\n-- %s\n' "$1"; }
t0=$SECONDS

{
  echo "Thời gian : $(date '+%Y-%m-%d %H:%M')"
  echo "Nhánh     : $(git branch --show-current) @ $(git rev-parse --short HEAD)"
  echo "Chưa commit: $(git status --porcelain | wc -l | tr -d ' ') file (kết quả gồm cả phần đang sửa dở)"
  echo "Phạm vi   : $PART"
} > "$RUN/meta.txt"
cat "$RUN/meta.txt"; echo "Kết quả → $RUN"

do_be() { [ "$PART" = all ] || [ "$PART" = be ]; }
do_fe() { [ "$PART" = all ] || [ "$PART" = fe ]; }

# ======================= BACKEND =======================
if do_be; then
  if ! has go; then
    echo "⚠ Không thấy lệnh go — bỏ qua backend."
  else
    step "Go: vòng lặp, N+1, defer trong vòng lặp (n1check)"
    go run "$SCAN/n1check/main.go" backend > "$RUN/go-loops.tsv" 2> "$RUN/go-loops.err"
    echo "   $(($(wc -l < "$RUN/go-loops.tsv") - 1)) chỗ"

    step "Go: hàm chết (deadcode)"
    ( cd backend && go run golang.org/x/tools/cmd/deadcode@latest ./... ) \
      > "$RUN/go-deadcode.txt" 2> "$RUN/go-deadcode.err"
    echo "   $(grep -c . "$RUN/go-deadcode.txt") hàm"

    step "Go: golangci-lint với cấu hình quét riêng"
    if has golangci-lint && golangci-lint version 2>/dev/null | grep -q 'version v\?2'; then
      GL=(golangci-lint)
    else
      echo "   (dùng go run golangci-lint v2 — lần đầu sẽ lâu)"
      GL=(go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest)
    fi
    ( cd backend && "${GL[@]}" run -c "$SCAN/golangci.scan.yml" \
        --output.json.path "$RUN/go-lint.json" --output.text.path stdout ./... ) \
      > "$RUN/go-lint.txt" 2> "$RUN/go-lint.err"
    echo "   xong ($(grep -c . "$RUN/go-lint.txt") dòng)"
  fi

  step "SQL: câu truy vấn sqlc + khóa ngoại thiếu index (tĩnh)"
  python3 "$SCAN/sql-check.py" backend/db > "$RUN/sql.tsv" 2> "$RUN/sql.err"
  echo "   $(($(wc -l < "$RUN/sql.tsv") - 1)) chỗ"

  step "SQL: khóa ngoại thiếu index (hỏi PostgreSQL local, chỉ đọc)"
  if has psql && psql "$DEV_URL" -Atc "select 1" >/dev/null 2>&1; then
    psql "$DEV_URL" -X -q -A -F $'\t' -P footer=off -f "$SCAN/fk-no-index.sql" \
      > "$RUN/db-fk-no-index.tsv" 2> "$RUN/db-fk-no-index.err"
    echo "   $(($(wc -l < "$RUN/db-fk-no-index.tsv") - 1)) khóa ngoại"
  else
    echo "   (bỏ qua: không kết nối được $DEV_URL)"
  fi
fi

# ======================= FRONTEND =======================
if do_fe; then
  if [ ! -d frontend/node_modules ]; then
    echo "⚠ frontend/node_modules chưa có (cd frontend && npm ci) — bỏ qua frontend."
  else
    step "FE: vòng lặp lồng / O(n²) / await trong vòng lặp"
    node "$SCAN/fe-nested-loops.mjs" frontend > "$RUN/fe-loops.tsv" 2> "$RUN/fe-loops.err"
    echo "   $(($(wc -l < "$RUN/fe-loops.tsv") - 1)) chỗ"

    step "FE: ESLint + luật độ phức tạp (1–3 phút)"
    node "$SCAN/fe-eslint.mjs" frontend > "$RUN/fe-eslint.json" 2> "$RUN/fe-eslint.err"
    echo "   xong"

    step "FE: file/export/package không dùng (knip)"
    ( cd frontend && npx --yes knip --no-exit-code --no-progress --reporter markdown ) \
      > "$RUN/fe-knip.md" 2> "$RUN/fe-knip.err"
    echo "   xong"

    step "FE: import vòng tròn (madge)"
    ( cd frontend && npx --yes madge --circular --no-spinner --no-color \
        --extensions ts,tsx --ts-config tsconfig.app.json src ) \
      > "$RUN/fe-circular.txt" 2> "$RUN/fe-circular.err"
    echo "   xong"
  fi
fi

# ======================= TRÙNG LẶP =======================
DIRS=()
do_be && DIRS+=(backend/internal backend/cmd)
do_fe && DIRS+=(frontend/src)
step "Code trùng lặp (jscpd) trên: ${DIRS[*]}"
npx --yes jscpd --silent --min-tokens 70 --reporters json --output "$RUN/jscpd" \
  --ignore "**/sqlcgen/**,**/node_modules/**,**/dist/**,**/*_test.go,**/*.test.ts,**/*.test.tsx" \
  "${DIRS[@]}" > /dev/null 2> "$RUN/jscpd.err"
echo "   xong"

# ======================= BÁO CÁO =======================
step "Gộp báo cáo"
python3 "$SCAN/summarize.py" "$RUN"
echo
echo "Xong sau $((SECONDS - t0)) giây."
echo "Báo cáo: $RUN/bao-cao.md"
