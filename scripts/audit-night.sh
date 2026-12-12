#!/usr/bin/env bash
# Kiểm tra toàn diện chạy qua đêm, sáng ra đọc báo cáo. KHÔNG sửa code, KHÔNG commit, KHÔNG đụng main.
#   ./scripts/audit-night.sh                 # đủ 3 phần
#   ./scripts/audit-night.sh --no-live       # bỏ phần gọi vào web thật (khi VPS đang tắt)
#   ./scripts/audit-night.sh --no-agent      # chỉ thu bằng chứng, không gọi Claude viết báo cáo
#
# Phần 1 (không AI): chạy test thật, quét N+1, quét bảo mật tĩnh, kiểm lỗ hổng thư viện.
# Phần 2 (không AI): gọi vào web đã deploy: header bảo mật, thử SQLi, body quá lớn, giới hạn tần suất.
# Phần 3 (agent):   Claude đọc toàn bộ bằng chứng + code, viết docs/audit/<ngày>-bao-cao-kiem-tra.md
#                   và điền bảng "Kết quả chạy thật" trong docs/review/14-kiem-tra-bao-mat.md.
# Kết quả thô: .ai-log/audit/<thời gian>/   (không lên git)
# Quyền của agent: chỉ đọc code + ghi docs/audit/** và docs/review/14-kiem-tra-bao-mat.md (mọi công cụ khác bị từ chối
# vì chạy -p không có người bấm cho phép).
set -uo pipefail
REPO="${REPO:-$(cd "$(dirname "$0")/.." && pwd)}"; cd "$REPO"
SITE="${SITE:-https://172-197-178-142.sslip.io}"
LIVE=1; AGENT=1
for a in "$@"; do case "$a" in --no-live) LIVE=0;; --no-agent) AGENT=0;; -h|--help) sed -n 2,11p "$0"; exit 0;; esac; done

STAMP="$(date +%Y%m%d-%H%M)"; DAY="$(date +%Y-%m-%d)"
RUN=".ai-log/audit/$STAMP"; mkdir -p "$RUN"; RUN="$(cd "$RUN" && pwd)"
LOG="$RUN/audit.log"
say() { echo "$(date +%H:%M) $1" | tee -a "$LOG"; }
notify() { command -v osascript >/dev/null && osascript -e "display notification \"$1\" with title \"WorkTrack audit\"" >/dev/null 2>&1; say "$1"; }
command -v caffeinate >/dev/null && { caffeinate -dims -w $$ & }

BR="$(git branch --show-current)"; SHA="$(git rev-parse --short HEAD)"
say "Kiểm tra nhánh $BR @ $SHA → $RUN"
[ -n "$(git status --porcelain)" ] && say "⚠ Có thay đổi chưa commit — kết quả phản ánh cả các thay đổi đó."

# ---------------------------------------------------------------- Phần 1: bằng chứng tĩnh
say "Phần 1/3: test tự động (Go unit, Go tích hợp, Vitest)"
./scripts/run-all-tests.sh "$RUN/tests" > "$RUN/tests.log" 2>&1 || true
tail -25 "$RUN/tests.log" | tee -a "$LOG"

say "Phần 1/3: quét N+1 (truy vấn CSDL nằm trong vòng lặp)"
python3 - backend/internal > "$RUN/n1-scan.txt" <<'PY'
import re,sys,glob,os
root=sys.argv[1]
call=re.compile(r'\b(?:s\.\w+|st|q|tx|r\.q)\.[A-Z]\w*\(ctx')
found=0
for f in sorted(glob.glob(os.path.join(root,'**/*.go'),recursive=True)):
    if f.endswith('_test.go') or 'sqlcgen' in f: continue
    src=open(f,encoding='utf-8').read(); lines=src.splitlines()
    for m in re.finditer(r'\bfor\b[^{\n]*\{',src):
        i=m.end(); d=1
        while d and i<len(src):
            d+={'{':1,'}':-1}.get(src[i],0); i+=1
        for c in call.finditer(src[m.end():i]):
            ln=src[:m.end()+c.start()].count('\n')+1
            print(f"{f}:{ln}: {lines[ln-1].strip()[:140]}"); found+=1
print(f"\nTỔNG: {found} lời gọi store/repo/query nằm trong vòng lặp (cần đọc từng chỗ: đọc hay ghi, số vòng có bị chặn không).")
PY
grep -n "ANY(@\|= ANY" backend/db/queries/*.sql > "$RUN/n1-batch-queries.txt" 2>/dev/null || true
cat "$RUN/n1-scan.txt" | tail -12 | tee -a "$LOG"

say "Phần 1/3: phân trang — liệt kê truy vấn danh sách và có LIMIT hay không"
python3 - backend/db/queries > "$RUN/pagination-scan.txt" <<'PY'
import re,sys,glob,os
for f in sorted(glob.glob(os.path.join(sys.argv[1],'*.sql'))):
    for blk in re.split(r'(?=-- name: )',open(f,encoding='utf-8').read()):
        m=re.match(r'-- name: (\w+) :many',blk)
        if not m: continue
        lim='LIMIT' in blk.upper()
        print(f"{os.path.basename(f)}\t{m.group(1)}\t{'CÓ LIMIT' if lim else 'KHÔNG LIMIT'}")
PY
grep -rln "<Pagination" frontend/src --include=*.tsx | grep -v test > "$RUN/pagination-ui.txt" 2>/dev/null || true

say "Phần 1/3: quét bảo mật tĩnh"
{
  echo "## SQL tự ghép chuỗi (mong đợi: không có)"
  grep -rnE 'Sprintf\(.*(SELECT|INSERT|UPDATE|DELETE|WHERE)|\.(Exec|Query|QueryRow)\(ctx, *"' backend --include=*.go | grep -v _test | grep -v sqlcgen || echo "(không có)"
  echo; echo "## Chèn HTML thô ở frontend (mong đợi: không có ngoài test)"
  grep -rnE 'dangerouslySetInnerHTML|\.innerHTML|eval\(|new Function' frontend/src | grep -v '\.test\.' || echo "(không có)"
  echo; echo "## Token trong localStorage/sessionStorage (mong đợi: không có)"
  grep -rnE 'localStorage|sessionStorage' frontend/src --include=*.ts --include=*.tsx | grep -v '\.test\.' | grep -v '^\s*//' || echo "(không có)"
  echo; echo "## Cờ cookie"
  grep -rn -A10 'http.Cookie{' backend/internal --include=*.go | grep -v _test | grep -E 'Name|HttpOnly|Secure|SameSite|Path'
  echo; echo "## Giới hạn tần suất đang gắn vào route"
  grep -n 'RL\.\|RateLimit{' backend/internal/transport/httpapi/router.go
  echo; echo "## Giới hạn body và timeout server"
  grep -rn 'MaxBytesReader\|maxBodyBytes *=' backend/internal --include=*.go | grep -v _test
  grep -n 'Timeout:' backend/cmd/api/main.go
  echo; echo "## Header bảo mật trong Caddyfile"
  sed -n '/header {/,/}/p' deploy/Caddyfile
  echo; echo "## Băm mật khẩu"
  grep -rn 'bcrypt\.' backend/internal/infrastructure/security/*.go | grep -v _test
} > "$RUN/security-static.txt" 2>&1

say "Phần 1/3: lỗ hổng trong thư viện"
( cd frontend && npm audit --omit=dev --json ) > "$RUN/npm-audit.json" 2>"$RUN/npm-audit.err" || true
if command -v govulncheck >/dev/null; then
  ( cd backend && govulncheck ./... ) > "$RUN/govulncheck.txt" 2>&1 || true
else
  echo "govulncheck chưa cài: go install golang.org/x/vuln/cmd/govulncheck@latest" > "$RUN/govulncheck.txt"
fi

# ---------------------------------------------------------------- Phần 2: gọi vào web thật
if [ "$LIVE" = 1 ]; then
  say "Phần 2/3: kiểm tra trên $SITE"
  L="$RUN/security-live.txt"; : > "$L"
  rec() { printf '\n### %s\n' "$1" >> "$L"; }
  rec "0. Web có chạy không (/healthz)"
  curl -s -m 10 -o /dev/null -w "HTTP %{http_code}\n" "$SITE/healthz" >> "$L" 2>&1
  rec "1. Header bảo mật trả về ở /login"
  curl -sI -m 10 "$SITE/login" >> "$L" 2>&1
  rec "2. SQLi ở form đăng nhập (mong đợi 401 hoặc 422; 200 hay 500 là LỖI)"
  curl -s -m 10 -w "\nHTTP %{http_code}\n" -X POST "$SITE/api/v1/auth/login" -H 'Content-Type: application/json' \
    -d "{\"email\":\"a@b.com' OR '1'='1\",\"password\":\"' OR '1'='1\"}" >> "$L" 2>&1
  rec "2b. SQLi kiểu chú thích (mong đợi 401 hoặc 422)"
  curl -s -m 10 -w "\nHTTP %{http_code}\n" -X POST "$SITE/api/v1/auth/login" -H 'Content-Type: application/json' \
    -d "{\"email\":\"admin@x.com'--\",\"password\":\"x\"}" >> "$L" 2>&1
  rec "3. Body 2 MB (mong đợi 400/413, server không sập)"
  head -c 2000000 /dev/zero | tr '\0' 'a' | sed 's/^/{"email":"/; s/$/","password":"x"}/' | \
    curl -s -m 30 -o /dev/null -w "HTTP %{http_code}\n" -X POST "$SITE/api/v1/auth/login" -H 'Content-Type: application/json' --data-binary @- >> "$L" 2>&1
  curl -s -m 10 -o /dev/null -w "Sau đó /healthz: HTTP %{http_code}\n" "$SITE/healthz" >> "$L" 2>&1
  rec "4. API cần đăng nhập mà không có token (mong đợi 401)"
  curl -s -m 10 -w "\nHTTP %{http_code}\n" "$SITE/api/v1/projects" >> "$L" 2>&1
  rec "5. Trang khác nhúng bằng iframe — xem X-Frame-Options / frame-ancestors ở mục 1"
  rec "6. Giới hạn tần suất đăng nhập: 15 lần sai liên tiếp (mong đợi chuyển sang 429)"
  for _ in $(seq 1 15); do curl -s -m 10 -o /dev/null -w "%{http_code} " -X POST "$SITE/api/v1/auth/login" \
    -H 'Content-Type: application/json' -d '{"email":"khong-co@example.com","password":"sai12345"}' >> "$L" 2>&1; done
  echo >> "$L"
  cat "$L" | tee -a "$LOG" | tail -20
else
  say "Phần 2/3: bỏ qua (--no-live)"
fi

# ---------------------------------------------------------------- Phần 3: agent viết báo cáo
[ "$AGENT" = 1 ] || { notify "Xong (không gọi agent). Bằng chứng ở $RUN"; exit 0; }
if [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] && command -v security >/dev/null; then
  _t="$(security find-generic-password -s worktrack-claude-token -w 2>/dev/null || true)"; [ -n "$_t" ] && export CLAUDE_CODE_OAUTH_TOKEN="$_t"
fi
claude -p "tra loi dung mot chu: OK" 2>&1 | grep -q OK || { notify "Claude chưa đăng nhập (claude auth login). Bằng chứng vẫn ở $RUN"; exit 1; }

OUT="docs/audit/$DAY-bao-cao-kiem-tra.md"; mkdir -p docs/audit
REL_RUN="${RUN#"$REPO"/}"
PROMPT="Bạn là người kiểm định độc lập cho đồ án WorkTrack (Go + React + PostgreSQL). Viết báo cáo kiểm tra bằng tiếng Việt cho sinh viên đọc sáng mai để hiểu và trả lời giảng viên phản biện.

NHÁNH: $BR @ $SHA. WEB THẬT: $SITE.
BẰNG CHỨNG ĐÃ THU (đọc hết): $REL_RUN/
  tests.log, tests/ (kết quả go test JSON, vitest), n1-scan.txt, n1-batch-queries.txt, pagination-scan.txt, pagination-ui.txt,
  security-static.txt, security-live.txt (nếu có), npm-audit.json, govulncheck.txt.
TÀI LIỆU SẴN CÓ: docs/review/14-kiem-tra-bao-mat.md (rà bảo mật lần trước), docs/review/13-bang-lech-thiet-ke.md, CLAUDE.md, docs/decisions.md.

NHIỆM VỤ
1. Ghi file $OUT với các mục:
   1. Tóm tắt: bảng (Hạng mục | Kết luận | Mức độ: Tốt/Cần lưu ý/Lỗi | Bằng chứng). Hạng mục: Test tự động, N+1, Phân trang, SQLi, XSS, CSRF, DDoS/lạm dụng, Phishing/clickjacking, Lỗ hổng thư viện.
   2. Test tự động: số pass/fail/skip từng bộ; mỗi test fail: tên, thông báo lỗi, nguyên nhân khả dĩ (đọc code để xác định), cách sửa đề xuất.
   3. N+1: đọc TỪNG dòng trong n1-scan.txt trong code thật, phân loại đọc/ghi, số vòng có chặn trên không, có phải N+1 không. Kiểm thêm các màn danh sách chính (danh sách công việc, Kanban, dự án, nhân sự, báo cáo) nạp dữ liệu liên quan thế nào (gộp bằng ANY, JOIN, view, hay từng dòng).
   4. Phân trang: bảng mọi truy vấn :many — có LIMIT không, có cần không (danh mục nhỏ thì không cần), màn hình nào hiển thị và đã có điều khiển phân trang chưa. Ghi rõ bảng Kanban dùng 'Xem thêm' theo cột + giới hạn an toàn 500.
   5. Bảo mật: mỗi loại (SQLi, XSS, CSRF, DDoS, Phishing, clickjacking) gồm: cơ chế phòng thủ trong code (file:dòng), kết quả chạy thật trong security-live.txt (trích mã HTTP), chỗ còn hở, mức rủi ro, đề xuất. Nếu header CSP chưa xuất hiện trên web thật thì ghi rõ là bản có CSP chưa được deploy.
   6. Lỗ hổng thư viện: tóm tắt npm audit và govulncheck (mức độ, gói, có ảnh hưởng thực tế không).
   7. Việc cần làm, xếp P0 (phải sửa trước bảo vệ) / P1 / P2, mỗi việc: file liên quan, ước lượng công.
   8. 8–12 câu giảng viên có thể hỏi về các hạng mục trên kèm gợi ý trả lời NGẮN, dựa trên code thật.
2. Điền bảng 'Kết quả chạy thật' trong docs/review/14-kiem-tra-bao-mat.md từ security-live.txt (ngày $DAY). Không sửa phần khác của file đó.

LUẬT
- KHÔNG sửa code, KHÔNG commit, KHÔNG push, KHÔNG đổi nhánh. Chỉ ghi 2 file nói trên.
- Mỗi kết luận phải có bằng chứng: đường dẫn file:dòng trong repo hoặc tên file trong $REL_RUN. Không bịa số liệu, không bịa nguồn.
- Chỗ không đủ bằng chứng ghi 'CHƯA XÁC MINH' và nói cần làm gì để xác minh.
- Văn phong rõ, ngắn, có bảng; giải thích thuật ngữ lần đầu xuất hiện (ví dụ N+1, CSP, SameSite).
Cuối cùng in đúng một dòng: AUDIT=XONG"

ATTEMPT=1
while :; do
  AL="$RUN/agent$([ "$ATTEMPT" -gt 1 ] && echo "-$ATTEMPT").jsonl"
  say "Phần 3/3: agent viết báo cáo (lần $ATTEMPT)"
  claude -p "$PROMPT" \
    --permission-mode "${PERMISSION_MODE:-default}" \
    --allowedTools "Read" "Glob" "Grep" "Bash(git log:*)" "Bash(git show:*)" "Bash(git diff:*)" "Bash(ls:*)" "Bash(wc:*)" \
      "Write(./docs/audit/**)" "Edit(./docs/audit/**)" "Edit(./docs/review/14-kiem-tra-bao-mat.md)" \
    --disallowedTools "AskUserQuestion" "Bash(git commit:*)" "Bash(git push:*)" "Bash(git switch:*)" "Bash(git checkout:*)" "Bash(rm:*)" \
    --max-turns "${MAX_TURNS:-120}" \
    --output-format stream-json --verbose > "$AL" 2> "${AL%.jsonl}.err"
  RESULT="$(python3 - "$AL" <<'PY'
import json,sys
last=""
for line in open(sys.argv[1],encoding="utf-8"):
    try: d=json.loads(line)
    except Exception: continue
    if d.get("type")=="result" and (d.get("result") or "").strip(): last=d["result"]
print(last)
PY
)"
  if printf '%s\n%s' "$RESULT" "$(tail -c 3000 "${AL%.jsonl}.err" 2>/dev/null)" | grep -qiE "hit your .*limit|usage limit|limit reached|rate.?limit"; then
    [ "$ATTEMPT" -ge 6 ] && { notify "Hết giới hạn quá 6 lần — dừng. Bằng chứng ở $RUN"; exit 1; }
    WAIT="$(printf '%s' "$RESULT" | python3 -c '
import re,sys,datetime
s=sys.stdin.read(); now=datetime.datetime.now()
m=re.search(r"resets\s+(\d{1,2})(?::(\d{2}))?\s*([ap]m)",s,re.I)
if not m: print(3600); sys.exit()
h=int(m.group(1))%12+(12 if m.group(3).lower()=="pm" else 0); t=now.replace(hour=h,minute=int(m.group(2) or 0),second=0,microsecond=0)
if t<=now: t+=datetime.timedelta(days=1)
print(int((t-now).total_seconds())+180)')"
    notify "Hết giới hạn sử dụng — tự chạy tiếp sau $((WAIT/60)) phút"; sleep "$WAIT"; ATTEMPT=$((ATTEMPT+1)); continue
  fi
  break
done

if echo "$RESULT" | grep -q "AUDIT=XONG" && [ -f "$OUT" ]; then
  notify "Xong. Đọc: $OUT (bằng chứng thô: $REL_RUN)"
else
  notify "Agent chưa hoàn tất — xem $AL và $RUN"; echo "$RESULT" | tail -15; exit 1
fi
echo "Các file thay đổi (chưa commit):"; git status --short docs/
