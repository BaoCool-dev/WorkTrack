#!/usr/bin/env bash
# ĐỢT 2 (16/12/2026 23:30): làm các mục anh đã chốt trong audit-validation-role-khac.md
# (S1a, S2a, H1b, H2c, H3c, H4b, H5b, H6b, H7b, H8a, K1a, GV5a, GV7b, GV8b+d, GV10b) trên nhánh fix/validation-role-khac.
# Tự chờ đợt 1 (scripts/role-run.sh) chạy xong rồi mới bắt đầu. Mỗi vòng là một phiên `claude -p` mới (MCP tắt), script tự kiểm chứng
# và commit. KHÔNG merge, KHÔNG push. Lỗi sau 2 lần tự sửa thì dừng và ghi lý do.
#
#   ./scripts/role-run-2.sh               chạy (tự chờ đợt 1 xong)
#   ./scripts/role-run-2.sh --from r2       chạy tiếp từ một bước (c1 c2 r0 r1 r2 r3 r4 gv ui r5 final)
#   ./scripts/role-run.sh --dry-run       chỉ in kế hoạch
# Kết quả: .ai-log/role-run/<thời gian>/bao-cao.md (+ log từng vòng) và
#          docs/review/kiem-tra/bao-cao-tu-chay-2026-12-16.md (commit trên nhánh).
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"

ADMIN_BR=fix/validation-admin
ROLE_BR=fix/validation-role-khac
MAX_TURNS="${MAX_TURNS:-250}"
FROM=""; DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --from) FROM="$2"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    *) echo "Tham số không hợp lệ: $1"; exit 2 ;;
  esac
done

STEPS=(don d1 d2 d3 ui2 tk final)
desc() { case "$1" in
  don) echo "Chờ đợt 1 xong; xóa 2 file trùng ở features/admin" ;;
  d1) echo "Backend: dự án đã đóng, giới hạn log 24h/ngày, khóa sau Done, projectStatus trong DTO" ;;
  d2) echo "Backend: hạn gốc + số lần gia hạn, lọc báo cáo theo ngày, chia SP theo giờ log, xếp hạng ứng viên AI" ;;
  d3) echo "Frontend cho mọi mục đã chốt" ;;
  ui2) echo "Test giao diện các mục mới (Playwright headless)" ;;
  tk) echo "Tổng kết đợt 2 vào báo cáo" ;;
  final) echo "Chạy toàn bộ test + kiểm nhật ký AI" ;;
esac; }
echo "== Kế hoạch"; skip="$FROM"
for s in "${STEPS[@]}"; do [ -n "$skip" ] && [ "$s" != "$skip" ] && continue; skip=""; echo "   $s  $(desc "$s")"; done
[ -n "$skip" ] && { echo "✗ Không có bước '$FROM'"; exit 2; }
[ "$DRY" = 1 ] && exit 0

# ---- Chuẩn bị ---------------------------------------------------------------------------
RUN=".ai-log/role-run/$(date +%Y%m%d-%H%M)-dot2"; mkdir -p "$RUN"
REPORT="$RUN/bao-cao.md"
log() { echo "$*"; echo "- $(date +%H:%M) $*" >> "$REPORT"; }
notify() { command -v osascript >/dev/null && osascript -e "display notification \"$1\" with title \"WorkTrack role-run\"" >/dev/null 2>&1; log "$1"; }
stop() { [ -n "${APP_PID:-}" ] && kill -TERM -- -"$APP_PID" 2>/dev/null; notify "DỪNG: $1"; echo; echo "Chạy tiếp sau khi sửa: ./scripts/role-run-2.sh --from $CUR"; exit 1; }
{ echo "# Báo cáo tự chạy đợt 2 ($(date '+%d/%m/%Y %H:%M'))"; echo; } > "$REPORT"

need() { command -v "$1" >/dev/null || { echo "✗ Thiếu lệnh: $1"; exit 1; }; }
need claude; need git; need go; need node; need npx; need python3
# Dùng đăng nhập claude.ai thay vì API key (giống auto-run.sh).
if [ -z "${USE_API_KEY:-}" ]; then unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN; fi
# Mặc định dùng tài khoản đang đăng nhập trong Claude Code. Token Keychain chỉ dùng khi đặt USE_KEYCHAIN_TOKEN=1.
if [ "${USE_KEYCHAIN_TOKEN:-0}" = 1 ] && [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] && command -v security >/dev/null; then
  _t="$(security find-generic-password -s worktrack-claude-token -w 2>/dev/null || true)"
  [ -n "$_t" ] && export CLAUDE_CODE_OAUTH_TOKEN="$_t"
fi
[ "$(git config core.hooksPath || true)" = ".githooks" ] || git config core.hooksPath .githooks

# PostgreSQL cho test tích hợp (giống run-all-tests.sh). Không có thì vẫn chạy, ghi chú vào báo cáo.
IT_DB=worktrack_it_testcases
DEV_URL="postgres://worktrack:worktrack@localhost:5432/worktrack?sslmode=disable"
export TEST_DATABASE_URL="postgres://worktrack:worktrack@localhost:5432/$IT_DB?sslmode=disable"
PG_OK=0
if command -v psql >/dev/null && psql "$DEV_URL" -Atc "select 1" >/dev/null 2>&1; then
  PG_OK=1
  psql "$DEV_URL" -Atc "select 1 from pg_database where datname='$IT_DB'" | grep -q 1 \
    || psql "$DEV_URL" -qc "create database $IT_DB owner worktrack" >/dev/null
else
  log "⚠ Không kết nối được PostgreSQL localhost:5432 — bỏ qua test tích hợp (brew services start postgresql@16)."
fi

# Giữ Mac thức (nhớ cắm sạc, KHÔNG gập máy).
command -v caffeinate >/dev/null && { caffeinate -dims -w $$ & }

# ---- Quy tắc chung cho mọi phiên Claude --------------------------------------------------
NGUYEN_TAC='Nguyên tắc anh đã chốt (16/12/2026), áp cho mọi vai trò:
1. Backend là nơi chặn thật. Giao diện báo TRƯỚC khi biết chắc sẽ bị chặn: khóa nút + nói lý do (mẫu: DeleteLabelDialog, và các hộp xóa của Admin sau vòng C2).
2. Giới hạn ở form phải bằng đúng giới hạn backend (độ dài, khoảng giá trị). Tên: cắt và gộp khoảng trắng, trùng tên so không phân biệt hoa thường.
3. Thông báo lỗi tiếng Việt = vì sao + làm gì tiếp.
4. Hỏi lại (hộp xác nhận) cho thao tác xóa, khóa, đổi quyền, đổi cấu hình dùng chung; KHÔNG hỏi cho tạo mới, đổi tên.
5. Form đang sửa dở mà đóng thì hỏi "Bỏ thay đổi chưa lưu?".
Trường hợp cụ thể đã chốt: đổi vai trò chỉ hỏi khi người đó ở dự án còn hoạt động; hạ/khóa Manager đang phụ trách dự án vẫn cho làm nhưng cảnh báo tên dự án; khóa người có việc chưa xong thì nêu số việc; đổi giờ Story Point hỏi lại và bị chặn khi còn dự án in_progress/paused; tắt Trợ lý AI hỏi lại; tên phòng ban được trùng ở hai nhánh khác nhau.'

rules() { cat <<EOF
Chế độ tự chạy (CLAUDE.md §7c): anh không có mặt, KHÔNG hỏi, không chờ xác nhận.
Script lo commit/nhánh: KHÔNG commit, KHÔNG push, KHÔNG đổi nhánh, KHÔNG merge.

Cách làm (bắt buộc):
- Sửa file bằng Edit (file mới bằng Write). Không viết script sửa file, không sed -i, không subagent.
- Đọc file bằng công cụ Read có offset/limit, tối đa 40 dòng mỗi lần (KHÔNG có lệnh sed/cat/find trong phiên này); grep -n trước rồi đọc đúng đoạn. KHÔNG đọc nguyên docs/decisions.md (114KB) — dù CLAUDE.md bảo đọc đầu phiên, ở phiên này chỉ grep -n rồi Read đoạn cần. Không đọc .env*.
- Không sửa được scripts/, .githooks/, Makefile, package.json, file cấu hình công cụ (đã chặn). Cần đổi những file đó thì ghi vào 'Cần anh quyết' thay vì tìm đường vòng.
- Mọi lệnh kèm 2>&1 | tail -30. Chỉ chạy test liên quan; script sẽ chạy toàn bộ sau phiên.
- Không sửa sqlcgen/ bằng tay (sửa .sql rồi make sqlc). Không sửa migration cũ; cần thì make migrate-new name=... rồi make migrate-up.
- Typecheck frontend bằng npm run typecheck (KHÔNG dùng npx tsc --noEmit). TEST_DATABASE_URL đã có sẵn trong môi trường cho test -tags=integration.
- Không bỏ qua, xóa hay làm yếu test để cho qua.

$NGUYEN_TAC

Quy tắc ra quyết định:
- Lựa chọn kỹ thuật thuần (tên hàm, tách component, chỗ đặt code) → tự chọn theo CLAUDE.md §7c.
- Lựa chọn NGHIỆP VỤ/UX chưa có trong nguyên tắc trên (chặn hẳn hay chỉ cảnh báo, ai được làm gì, có hỏi lại không khi không thuộc nhóm ở nguyên tắc 4) → KHÔNG tự quyết, KHÔNG làm; ghi vào mục "Cần anh quyết" của docs/review/kiem-tra/audit-validation-role-khac.md (một dòng: vai trò, màn, tình huống, các lựa chọn, em đề xuất gì).
Nhật ký AI: chỉ append vào $1 (không tạo entry mới): tóm tắt prompt vòng này, nội dung đã làm, lỗi/ảo giác nếu có, kết quả kiểm chứng. KHÔNG đụng mục "Phần tôi đã sửa / hoàn thiện".
Cuối phiên in đúng một dòng cuối cùng: VONG=XONG hoặc VONG=DUNG: <lý do ngắn>.
EOF
}

# Quyền cho phiên tự chạy: chỉ lệnh đọc, kiểm chứng và sinh mã; KHÔNG cho sửa script, hook, Makefile,
# package.json, cấu hình công cụ hay workflow (trừ vòng gv được sửa .github/workflows/deploy.yml).
# Rủi ro còn lại: go test / vitest chạy chính code test mà phiên đó viết — chấp nhận vì cần kiểm chứng.
ALLOWED=(Read Edit Write Glob Grep
  "Bash(cd *)" "Bash(ls *)" "Bash(grep *)" "Bash(head *)" "Bash(tail *)" "Bash(wc *)"
  "Bash(go test *)" "Bash(go vet *)" "Bash(go build *)" "Bash(go mod tidy)" "Bash(gofmt -l *)" "Bash(golangci-lint run*)"
  "Bash(make sqlc)" "Bash(make migrate-up)" "Bash(make migrate-new *)"
  "Bash(npm run typecheck)" "Bash(npm run lint)" "Bash(npm run format:check)"
  "Bash(npx prettier --check *)" "Bash(npx prettier --write src/*)" "Bash(npx eslint *)" "Bash(npx vitest run*)"
  "Bash(git status*)" "Bash(git diff*)" "Bash(git log*)" "Bash(git show*)"
  "Bash(python3 scripts/ai-log/ai_log.py *)")
DENIED_BASE=("mcp__*" "AskUserQuestion" "Agent" "Task" "WebFetch" "WebSearch"
  "Bash(git push*)" "Bash(git commit*)" "Bash(git merge*)" "Bash(git switch*)" "Bash(git checkout*)"
  "Bash(git reset*)" "Bash(git rebase*)" "Bash(git stash*)" "Bash(git config*)" "Bash(rm *)" "Bash(make migrate-down*)"
  "Edit(scripts/**)" "Edit(.githooks/**)" "Edit(Makefile)" "Edit(CLAUDE.md)" "Edit(.claude/**)" "Edit(.env*)"
  "Edit(frontend/package.json)" "Edit(frontend/package-lock.json)" "Edit(frontend/*.config.*)" "Edit(frontend/.prettierrc*)"
  "Edit(backend/.golangci.yml)" "Edit(backend/sqlc.yaml)" "Edit(docker-compose.yml)" "Edit(deploy/**)")
EDIT_GITHUB=0   # vòng gv đặt 1 để được sửa .github/workflows/deploy.yml
UI_MCP=""      # vòng ui: file cấu hình MCP chỉ có Playwright, đặt tên pwui vì "playwright" đang bị tắt trong /mcp của anh

# run_claude <tên> <prompt> → RESULT. Hết giới hạn sử dụng thì chờ tới giờ mở lại (tối đa 6 lần).
run_claude() {
  local name="$1" prompt="$2" n=1 out
  while :; do
    out="$RUN/$name$([ $n -gt 1 ] && echo "-$n").jsonl"
    log "▶ Claude: $name"
    local denied=("${DENIED_BASE[@]}") allowed=("${ALLOWED[@]}") mcp=()
    if [ -n "$UI_MCP" ]; then
      denied=("${denied[@]/mcp__\*/mcp__noop}"); allowed+=("mcp__pwui__*"); mcp=(--mcp-config "$UI_MCP")
    fi
    if [ "$EDIT_GITHUB" = 1 ]; then denied+=("Edit(.github/workflows/ci.yml)"); else denied+=("Edit(.github/**)"); fi
    claude -p "$prompt" --strict-mcp-config ${mcp[@]+"${mcp[@]}"} --permission-mode acceptEdits \
      --allowedTools "${allowed[@]}" --disallowedTools "${denied[@]}" \
      --max-turns "$MAX_TURNS" --output-format stream-json --verbose \
      > "$out" 2> "${out%.jsonl}.err" < /dev/null
    RESULT="$(python3 - "$out" <<'PY'
import json,sys
last=""
for line in open(sys.argv[1],encoding="utf-8"):
    try: d=json.loads(line)
    except Exception: continue
    if d.get("type")=="result" and (d.get("result") or "").strip(): last=d["result"]
print(last)
PY
)"
    echo "$RESULT" | tail -8
    if printf '%s\n%s' "$RESULT" "$(tail -c 3000 "${out%.jsonl}.err" 2>/dev/null)" | grep -qiE "hit your .*limit|usage limit|limit reached|rate.?limit"; then
      [ $n -ge 6 ] && stop "hết giới hạn sử dụng quá 6 lần ở $name"
      local wait
      wait="$(printf '%s' "$RESULT" | python3 -c '
import re,sys,datetime
s=sys.stdin.read(); m=re.search(r"resets\s+(\d{1,2})(?::(\d{2}))?\s*([ap]m)",s,re.I); now=datetime.datetime.now()
if not m: print(3600); sys.exit()
h=int(m.group(1))%12+(12 if m.group(3).lower()=="pm" else 0); mi=int(m.group(2) or 0)
t=now.replace(hour=h,minute=mi,second=0,microsecond=0)
if t<=now: t+=datetime.timedelta(days=1)
print(int((t-now).total_seconds())+180)')"
      notify "Hết giới hạn ở $name — tự chạy tiếp sau $((wait/60)) phút"
      sleep "$wait"; n=$((n+1)); continue
    fi
    return 0
  done
}

# gate <be|fe|all> <tên> — kiểm chứng toàn bộ, log ở $RUN/gate-<tên>.log
gate() {
  local kind="$1" g="$RUN/gate-$2.log" bad=0
  : > "$g"
  if [ "$kind" != fe ]; then
    ( cd backend
      f="$(gofmt -l ./internal ./cmd)"; [ -z "$f" ] || { echo "gofmt chưa chuẩn:"; echo "$f"; exit 1; }
      go vet ./... && go test -count=1 ./... ) >> "$g" 2>&1 || bad=1
    if [ "$PG_OK" = 1 ]; then
      ( cd backend && go test -count=1 -tags=integration ./internal/infrastructure/postgres/... ) >> "$g" 2>&1 || bad=1
    fi
  fi
  if [ "$kind" != be ]; then
    ( cd frontend && npx prettier --check src && npx eslint src && npm run typecheck && npx vitest run ) >> "$g" 2>&1 || bad=1
  fi
  return $bad
}

# commit <tiêu đề> <entry nhật ký>
commit() {
  # Hook commit-msg đòi file nhật ký AI (trailer AI-Log) đã commit hoặc đang stage.
  if [ -n "${3:-}" ]; then git add -- $3 "$2"; else git add -A; fi
  git diff --cached --quiet && { log "(vòng $CUR không có thay đổi để commit)"; return 0; }
  local m; m="$(mktemp)"
  printf '%s\n\nTự chạy bằng scripts/role-run.sh, vòng %s. Kiểm chứng: %s.\n\nAI-Assisted: Claude Code\nAI-Log: %s\n' \
    "$1" "$CUR" "$RUN/gate-$CUR.log" "$2" > "$m"
  git commit -q -F "$m" || { rm -f "$m"; stop "commit vòng $CUR bị hook từ chối"; }
  rm -f "$m"; log "✓ commit $(git rev-parse --short HEAD): $1"
}

# round <tên> <prompt> <be|fe|all|none> <tiêu đề commit> <entry>
round() {
  local name="$1" prompt="$2" kind="$3" title="$4" entry="$5" i
  run_claude "$name" "$prompt"
  echo "$RESULT" | grep -q "VONG=DUNG" && stop "$name tự dừng: $(echo "$RESULT" | grep -o 'VONG=DUNG.*' | head -1)"
  if [ "$kind" != none ]; then
    for i in 1 2 3; do
      gate "$kind" "$name" && break
      [ $i -eq 3 ] && stop "$name chưa qua kiểm chứng sau 2 lần tự sửa — xem $RUN/gate-$name.log"
      log "✗ kiểm chứng $name lỗi, tự sửa lần $i"
      run_claude "$name-sua$i" "$(rules "$entry")

Vòng sửa lỗi sau vòng $name. Kiểm chứng toàn bộ đang lỗi, đây là cuối log:
$(tail -80 "$RUN/gate-$name.log")

Chỉ sửa cho qua kiểm chứng, không mở rộng phạm vi. Nếu lỗi do test cũ đúng mà code mới sai thì sửa code, không sửa test."
    done
  fi
  commit "$title" "$entry"
}

ai_entry() { # tìm entry theo slug, chưa có thì tạo
  local e; e="$(ls -1 docs/ai-log/entries/*"$1"*.md 2>/dev/null | tail -1)"
  [ -z "$e" ] && e="$(python3 scripts/ai-log/ai_log.py new --slug "$1" --title "$2" --scope "$3" --surface "terminal (tự chạy role-run.sh)")"
  echo "$e"
}

QD_TEXT='Quyết định anh đã chốt (16/12/2026 23:30), làm đúng như sau, không hỏi lại:
- S1 (a): Đổi giờ/Story Point chỉ áp dụng cho công việc đặt Story Point SAU khi đổi (giờ ước tính lưu trên từng việc, không tính lại việc cũ). Sửa câu trong hộp xác nhận của SettingsPanel cho khớp.
- S2 (a): giữ thứ bậc vai trò Admin 3 > Manager 2 > Member 1 = CEO 1 khi tô đỏ nút hạ quyền.
- H1 (b): backend chặn khi tổng phút log của MỘT người trong MỘT ngày (theo ngày log, cùng cách tính ngày đang dùng trong timelog) vượt 1440; kiểm trong cùng transaction lúc ghi (khóa hàng/khóa tư vấn để hai lần ghi song song không lọt).
- H2 (c): đặt hạn chót đã qua → chỉ CẢNH BÁO ở giao diện, không chặn.
- H3 (c): hạn việc con sau hạn việc cha, hoặc hạn việc sau ngày kết thúc dự án → chỉ CẢNH BÁO ở giao diện kèm ngày giới hạn.
- H4 (b): mở lại dự án completed/cancelled vẫn được nhưng giao diện hỏi lại.
- H5 (b): dự án completed/cancelled → backend chặn mọi sửa cấu hình (thông tin, cột, thành viên, WIP, luật chuyển cột, nhãn dự án), CHỈ cho đổi trạng thái để mở lại (các trường khác giữ nguyên giá trị). Dùng EnsureOpen và lỗi PROJECT_CLOSED sẵn có; câu lỗi riêng cho cấu hình nếu câu hiện tại nói "công việc".
- H6 (b): dự án đã đóng → chặn ghi/xóa log giờ và duyệt/từ chối nghiệm thu; bình luận VẪN cho.
- H7 (b): đổi trạng thái dự án sang completed/cancelled → giao diện hỏi lại, nêu hệ quả (khóa sửa cấu hình, log giờ, nghiệm thu, công việc).
- H8 (a): không thêm sửa/xóa bình luận.
- K1 (a): thêm projectStatus vào DTO công việc (danh sách Công việc của tôi và chi tiết), giao diện khóa nút trước ở mọi lối vào TaskDetailDialog.
- GV5 (a): không thêm sprint. Quy ước: SP ghi cho kỳ mà việc Done. API báo cáo dự án và báo cáo công ty nhận from/to (ngày, lọc theo thời điểm Done; không truyền = như cũ). Dashboard có bộ chọn khoảng ngày.
- GV7 (b): báo cáo theo người thêm "SP được ghi nhận" = SP của việc gốc × (phút người đó log trên việc gốc + việc con) / tổng phút đã log; việc không ai log thì ghi trọn cho người nhận. Làm tròn 1 chữ số thập phân. Giữ các cột cũ. Kèm (d) của GV7: khóa đổi người nhận khi việc ở nhóm done (409, mã mới TASK_ASSIGNEE_LOCKED).
- GV8 (b)+(d): migration mới thêm task.original_due_date (date, NULL được; backfill = due_date hiện tại) và task.extension_count (int NOT NULL DEFAULT 0). original_due_date ghi lần đầu đặt hạn và không đổi; extension_count tăng khi IsDeadlineExtension. Báo cáo thêm "Đúng hạn theo hạn gốc" bên cạnh chỉ số hiện tại (GIỮ công thức hiện tại) và số lần gia hạn theo người. Khóa đổi hạn khi việc ở nhóm done (409, mã mới TASK_DUE_DATE_LOCKED).
- GV10 (b): hàm thuần ở domain xếp hạng ứng viên: điểm = khớp kỹ năng (tên kỹ năng so với nhãn/tiêu đề việc, không phân biệt hoa thường, bỏ dấu không bắt buộc) trừ tải (việc in_progress, việc todo, SP còn mở, phút tuần này). Gửi tối đa N = 15 người vào prompt. AI lỗi/timeout thì trả 3 người đầu danh sách xếp hạng, lý do ghi rõ "Xếp hạng tự động do Trợ lý AI không phản hồi". Truy vấn thêm todo_tasks, open_story_points; không migration.
'

# ---- Các bước ---------------------------------------------------------------------------
skip="$FROM"
for CUR in "${STEPS[@]}"; do
  [ -n "$skip" ] && [ "$CUR" != "$skip" ] && continue; skip=""
  echo; echo "================ $CUR: $(desc "$CUR") ================"; log "## $CUR — $(desc "$CUR")"
  if [ "$CUR" != don ]; then
    [ "$(git branch --show-current)" = "$ROLE_BR" ] || git switch -q "$ROLE_BR" || stop "không chuyển được sang $ROLE_BR"
    QD_LOG="$(ai_entry quyet-dinh-validation "Làm các quyết định validation anh chốt 16/12" "CF-03, CF-06, CF-08, CF-09, CF-10, CF-12")"
  fi
  case "$CUR" in
  don)
    log "Chờ scripts/role-run.sh (đợt 1) chạy xong…"
    while pgrep -f "scripts/role-run.sh" >/dev/null; do sleep 60; done
    log "Đợt 1 đã xong."
    [ "$(git branch --show-current)" = "$ROLE_BR" ] || git switch -q "$ROLE_BR" || stop "không chuyển được sang $ROLE_BR"
    if [ -n "$(git status --porcelain)" ]; then
      git add -A; commit "chore: phần còn lại của đợt 1 (nhật ký, kết quả test giao diện)" "$(ai_entry validation-role-khac x x)"
    fi
    QD_LOG="$(ai_entry quyet-dinh-validation "Làm các quyết định validation anh chốt 16/12" "CF-03, CF-06, CF-08, CF-09, CF-10, CF-12")"
    for f in frontend/src/features/admin/hooks/useDiscardGuard.ts frontend/src/features/admin/components/DiscardButtons.tsx; do
      [ -f "$f" ] && ! grep -rq "admin/hooks/useDiscardGuard\|admin/components/DiscardButtons\|from './DiscardButtons'\|from '../hooks/useDiscardGuard'" frontend/src && git rm -q "$f"
    done
    gate fe don || stop "frontend lỗi sau khi xóa file trùng — xem $RUN/gate-don.log"
    commit "chore(ui): xóa bản trùng useDiscardGuard, DiscardButtons ở features/admin" "$QD_LOG" ;;

  d1)
    round d1 "$(rules "$QD_LOG")

$QD_TEXT
Vòng D1 — BACKEND, nhóm 'dự án đã đóng và khóa sau Done'. Làm: H1, H5, H6, K1 (phần backend), khóa đổi người nhận khi Done (GV7 d), khóa đổi hạn khi Done (GV8 d). Mỗi luật có test domain/service + test API (mã lỗi, HTTP status) + test tích hợp nếu là ràng buộc CSDL hoặc khóa transaction. Câu lỗi tiếng Việt theo mẫu vì sao + làm gì, đặt trong httpapi/errors.go.
Đầu vòng: ghi các quyết định trên vào docs/decisions.md, tiểu mục '### Quyết định validation đợt 2 (người dùng chốt 2026-12-16)' ngay trước '## B. Mặc định tạm' (grep -n), dạng bảng Ngày | Quyết định.
Cập nhật cột Trạng thái các dòng H/GV tương ứng trong docs/review/kiem-tra/audit-validation-role-khac.md: '✅ D1 (backend)'.
Kiểm chứng cuối phiên: gofmt -l, go vet, go test các package đã sửa, go test -tags=integration các test liên quan." be \
      "fix(api): khóa thao tác khi dự án đã đóng, giới hạn 24 giờ log/ngày, khóa người nhận và hạn sau Done" "$QD_LOG" ;;

  d2)
    round d2 "$(rules "$QD_LOG")

$QD_TEXT
Vòng D2 — BACKEND, nhóm 'báo cáo và AI'. Làm: GV8 (b) migration + ghi original_due_date/extension_count + chỉ số mới trong báo cáo; GV5 from/to cho API báo cáo dự án và công ty; GV7 (b) SP được ghi nhận theo người; GV10 (b) xếp hạng ứng viên + fallback.
Lưu ý: báo cáo đã có test so khớp 100% với bảng tính tay (KPI 3) — KHÔNG đổi kết quả các chỉ số cũ; chỉ thêm trường mới. Chạy lại test KPI 3. Bổ sung dòng dữ liệu tay cho chỉ số mới nếu fixture có chỗ phù hợp, nếu không thì test riêng.
Migration mới bằng make migrate-new name=task_original_due_date, có phần Down; make migrate-up; make sqlc.
Cập nhật Trạng thái trong file audit: '✅ D2 (backend)'.
Kiểm chứng: gofmt -l, go vet, go test các package đã sửa, go test -tags=integration ./internal/infrastructure/postgres/..." be \
      "feat(api): hạn gốc và số lần gia hạn, lọc báo cáo theo ngày, SP ghi nhận theo giờ log, xếp hạng ứng viên AI [CF-10][CF-12]" "$QD_LOG" ;;

  d3)
    round d3 "$(rules "$QD_LOG")

$QD_TEXT
Vòng D3 — FRONTEND cho mọi mục trên: S1 (sửa câu hộp xác nhận Story Point), H1 (hiện lỗi mới đúng ô), H2 và H3 (cảnh báo, không chặn), H4 và H7 (hỏi lại trong ProjectFormDialog khi đóng hoặc mở lại dự án), H5 và H6 (dự án đã đóng: khóa nút cấu hình dự án, cột, thành viên, WIP, luật, nhãn dự án, log giờ, nghiệm thu, kèm lý do; bình luận vẫn mở), K1 (dùng projectStatus ở Công việc của tôi), GV7 (ô người nhận khóa khi Done kèm lý do; cột 'SP được ghi nhận'), GV8 (ô hạn khóa khi Done; cột 'Đúng hạn theo hạn gốc' và 'Số lần gia hạn'), GV5 (bộ chọn khoảng ngày trên Dashboard dự án và Dashboard công ty), GV10 (hiện lý do 'Xếp hạng tự động…' khi fallback).
Tái dùng component sẵn có trong src/shared/ui (ConfirmDialog/hộp xác nhận, useDiscardGuard…). Câu chữ trong src/shared/lib/messages.ts. Mỗi hành vi mới có test Vitest/Testing Library.
Cập nhật Trạng thái trong file audit: '✅ D3 (frontend)'.
Kiểm chứng: npx prettier --check, npx eslint, npm run typecheck, npx vitest run các thư mục đã sửa." all \
      "feat(ui): giao diện cho các quyết định validation đợt 2" "$QD_LOG" ;;

  ui2)
    if curl -s -o /dev/null http://localhost:8080/healthz || curl -s -o /dev/null http://localhost:5173; then
      log "⚠ Cổng 8080/5173 đang bận — bỏ qua test giao diện."; continue
    fi
    [ "$PG_OK" = 1 ] || { log "⚠ Không có PostgreSQL — bỏ qua test giao diện."; continue; }
    make migrate-up > "$RUN/migrate.log" 2>&1 || { log "⚠ make migrate-up lỗi — bỏ qua ($RUN/migrate.log)"; continue; }
    ./scripts/seed.sh > "$RUN/seed.txt" 2>&1 || { log "⚠ make seed lỗi — bỏ qua ($RUN/seed.txt)"; continue; }
    CREDS="$(grep -E '^ +(admin|ceo|manager|member) +[^ ]+@worktrack\.local' "$RUN/seed.txt" | awk '{print $1": "$2" / "$3}')"
    [ -n "$CREDS" ] || { log "⚠ Không đọc được mật khẩu mẫu — bỏ qua"; continue; }
    log "Mật khẩu 4 tài khoản mẫu đã được đặt lại — xem $RUN/seed.txt"
    set -m; ./scripts/dev-local.sh > "$RUN/app.log" 2>&1 & APP_PID=$!; set +m
    up=0; for _ in $(seq 1 60); do
      curl -sf -o /dev/null http://localhost:8080/healthz && curl -sf -o /dev/null http://localhost:5173 && { up=1; break; }; sleep 5; done
    if [ "$up" = 0 ]; then kill -TERM -- -"$APP_PID" 2>/dev/null; log "⚠ App không lên — bỏ qua ($RUN/app.log)"; continue; fi
    mkdir -p "$RUN/ui"; UI_ABS="$(cd "$RUN/ui" && pwd)"
    UI_MCP="$RUN/mcp-playwright.json"
    printf '{"mcpServers":{"pwui":{"type":"stdio","command":"npx","args":["-y","@playwright/mcp@latest","--headless","--isolated","--output-dir","%s"]}}}\n' "$UI_ABS" > "$UI_MCP"
    round ui2 "$(rules "$QD_LOG")

$QD_TEXT
Vòng UI2 — TEST GIAO DIỆN THẬT các mục đợt 2 bằng công cụ mcp__pwui__* (Playwright headless). KHÔNG sửa code sản phẩm.
App: web http://localhost:5173, API http://localhost:8080, Mailpit http://localhost:8025.
Tài khoản mẫu (dev, KHÔNG ghi mật khẩu vào file nào):
$CREDS
Thử từng quyết định ở trên theo đúng vai trò (Manager: dự án, cột, thành viên, hạn, người nhận, báo cáo; Member: log giờ 24h, nghiệm thu, Công việc của tôi; CEO: Dashboard công ty, bộ lọc ngày; Admin: Story Point S1). Dữ liệu thử đặt tên 'AUTO-…', đóng/mở lại CHỈ dự án 'AUTO-…', không khóa/đổi vai trò/đổi mật khẩu 4 tài khoản mẫu.
Chụp màn hình từng bước vào $UI_ABS.
Ghi thêm vào CUỐI docs/review/kiem-tra/ket-qua-test-giao-dien-2026-12-16.md mục '## Đợt 2 (quyết định 23:30)': bảng Vai trò | Mục | Bước | Mong đợi | Thực tế | ĐẠT/LỖI | Ảnh, và danh sách LỖI. Không ghi mật khẩu." none \
      "test(ui): kết quả test giao diện đợt 2" "$QD_LOG"
    UI_MCP=""
    kill -TERM -- -"$APP_PID" 2>/dev/null; sleep 3; APP_PID=""; log "Đã tắt app chạy thử" ;;

  tk)
    round tk "$(rules "$QD_LOG")

Vòng TK — tổng kết đợt 2, không sửa code sản phẩm.
1. docs/review/kiem-tra/bao-cao-tu-chay-2026-12-16.md: thêm mục '## Đợt 2 — các quyết định anh chốt 23:30' ở đầu file (ngay sau tiêu đề): commit của đợt 2 (git log --oneline), mỗi quyết định đã làm ở đâu, kết quả test giao diện đợt 2 (số ĐẠT/LỖI, các LỖI), mục nào chưa làm được và vì sao, và 'Kiểm tra tay sáng mai' theo từng vai trò (bước bấm cụ thể). Nhắc chạy make migrate-up và khởi động lại make dev-local trước khi kiểm (có migration mới). Mật khẩu mẫu ở .ai-log/role-run/<thời gian>-dot2/seed.txt.
2. docs/review/kiem-tra/tra-loi-nhan-xet-gv.md: cập nhật mục 5, 7, 8, 10 thành 'đã làm theo phương án anh chốt' kèm commit và câu trả lời ngắn cho giảng viên.
3. ban-giao-tien-do.md: thêm dòng chưa tick cho đợt 2." none \
      "docs(review): tổng kết đợt 2" "$QD_LOG" ;;

  final)
    log "Chạy toàn bộ test trên $(git branch --show-current)"
    ./scripts/run-all-tests.sh "$RUN/tests" > "$RUN/tests.log" 2>&1; log "run-all-tests.sh thoát mã $? — tóm tắt: $RUN/tests/summary.md"
    python3 scripts/ai-log/ai_log.py check > "$RUN/ai-log-check.log" 2>&1; log "ai_log.py check thoát mã $?"
    { echo; echo "## Commit"; git log --oneline release/v1..HEAD; } >> "$REPORT" ;;
  esac
done
notify "Xong đợt 2. Báo cáo: docs/review/kiem-tra/bao-cao-tu-chay-2026-12-16.md và $REPORT"
