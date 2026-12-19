#!/usr/bin/env bash
# Tự chạy validation CRUD (16/12/2026): chốt vòng C1 → chạy C2 → rà và sửa Manager, Member, CEO
# theo nguyên tắc anh đã chốt. Mỗi vòng là một phiên `claude -p` mới (MCP tắt), script tự kiểm chứng
# và commit. KHÔNG merge, KHÔNG push. Lỗi sau 2 lần tự sửa thì dừng và ghi lý do.
#
#   ./scripts/role-run.sh                 chạy từ đầu (đang ở nhánh fix/validation-admin, C1 đã xong)
#   ./scripts/role-run.sh --from r2       chạy tiếp từ một bước (c1 c2 r0 r1 r2 r3 r4 gv ui r5 final)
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

STEPS=(c1 c2 r0 r1 r2 r3 r4 gv ui r5 final)
desc() { case "$1" in
  c1) echo "Kiểm chứng + commit vòng C1 (backend Admin) trên $ADMIN_BR" ;;
  c2) echo "Vòng C2 (frontend Admin) trên $ADMIN_BR" ;;
  r0) echo "Rà Manager/Member/CEO theo nguyên tắc → file audit (nhánh mới $ROLE_BR)" ;;
  r1) echo "Manager — backend" ;;
  r2) echo "Manager — frontend" ;;
  r3) echo "Member — backend + frontend" ;;
  r4) echo "CEO — backend + frontend" ;;
  gv) echo "12 nhận xét giảng viên: đối chiếu, phương án cho mục còn mở, chặn deploy ngoài main" ;;
  ui) echo "Test giao diện thật bằng Playwright (headless): make seed, chạy app, thử từng vai trò" ;;
  r5) echo "Tổng kết: tài liệu + báo cáo cho anh" ;;
  final) echo "Chạy toàn bộ test (run-all-tests.sh) + kiểm nhật ký AI" ;;
esac; }
echo "== Kế hoạch"; skip="$FROM"
for s in "${STEPS[@]}"; do [ -n "$skip" ] && [ "$s" != "$skip" ] && continue; skip=""; echo "   $s  $(desc "$s")"; done
[ -n "$skip" ] && { echo "✗ Không có bước '$FROM'"; exit 2; }
[ "$DRY" = 1 ] && exit 0

# ---- Chuẩn bị ---------------------------------------------------------------------------
RUN=".ai-log/role-run/$(date +%Y%m%d-%H%M)"; mkdir -p "$RUN"
REPORT="$RUN/bao-cao.md"
log() { echo "$*"; echo "- $(date +%H:%M) $*" >> "$REPORT"; }
notify() { command -v osascript >/dev/null && osascript -e "display notification \"$1\" with title \"WorkTrack role-run\"" >/dev/null 2>&1; log "$1"; }
stop() { [ -n "${APP_PID:-}" ] && kill -TERM -- -"$APP_PID" 2>/dev/null; notify "DỪNG: $1"; echo; echo "Chạy tiếp sau khi sửa: ./scripts/role-run.sh --from $CUR"; exit 1; }
{ echo "# Báo cáo tự chạy validation ($(date '+%d/%m/%Y %H:%M'))"; echo; } > "$REPORT"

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

# ---- Các bước ---------------------------------------------------------------------------
skip="$FROM"
for CUR in "${STEPS[@]}"; do
  [ -n "$skip" ] && [ "$CUR" != "$skip" ] && continue; skip=""
  echo; echo "================ $CUR: $(desc "$CUR") ================"; log "## $CUR — $(desc "$CUR")"
  case "$CUR" in
  c1|c2)
    [ "$(git branch --show-current)" = "$ADMIN_BR" ] || stop "cần đứng ở nhánh $ADMIN_BR (đang ở $(git branch --show-current))"
    ADMIN_LOG="$(ai_entry validation-admin "Validation thao tác Admin" "CF-01, CF-02")"
    if [ "$CUR" = c1 ]; then
      [ -z "$(git status --porcelain)" ] && { log "C1 không có thay đổi chưa commit — bỏ qua"; continue; }
      for i in 1 2 3; do
        gate be c1 && break
        [ $i -eq 3 ] && stop "C1 chưa qua kiểm chứng — xem $RUN/gate-c1.log"
        run_claude "c1-sua$i" "$(rules "$ADMIN_LOG")

Vòng C1 (backend validation Admin, xem docs/ai-log của entry trên) đã làm xong nhưng kiểm chứng toàn bộ đang lỗi. Cuối log:
$(tail -80 "$RUN/gate-c1.log")
Chỉ sửa cho qua, không mở rộng phạm vi."
      done
      commit "chore(scripts): script tự chạy validation (role-run.sh) và prompt C1, C2" "$ADMIN_LOG" "scripts/role-run.sh scripts/role-run"
      commit "feat(admin): validation backend — API ảnh hưởng, NFC, câu lỗi, khóa đổi Story Point [CF-01][CF-02]" "$ADMIN_LOG"
    else
      round c2 "$(rules "$ADMIN_LOG")

$(cat scripts/role-run/prompt-c2-frontend.md)" fe \
        "feat(admin): validation frontend — giới hạn tên, xóa báo trước, hộp xác nhận [CF-01][CF-02][CF-06][CF-12]" "$ADMIN_LOG"
    fi ;;

  r0)
    [ -n "$(git status --porcelain)" ] && stop "còn thay đổi chưa commit trước khi tách nhánh $ROLE_BR"
    if git show-ref --verify --quiet "refs/heads/$ROLE_BR"; then git switch -q "$ROLE_BR"; else git switch -q -c "$ROLE_BR" "$ADMIN_BR"; fi
    ROLE_LOG="$(ai_entry validation-role-khac "Validation thao tác cho Manager, Member, CEO" "CF-03..CF-12")"
    round r0 "$(rules "$ROLE_LOG")

Vòng R0 — RÀ, KHÔNG sửa code sản phẩm.
Mục tiêu: liệt kê mọi thao tác tạo/sửa/xóa/khóa/đổi trạng thái mà Manager, Member, CEO làm được, đối chiếu với nguyên tắc trên.
Xem trước cách Admin đã làm (mẫu chuẩn): git log --oneline $ADMIN_BR -3, git show --stat HEAD~1 HEAD, docs/review/kiem-tra/nguyen-tac-giao-dien.md mục 'Validation và hộp xác nhận'.
Nguồn rà: backend/internal/transport/httpapi/router.go (route và quyền), application/* (kiểm tra ở use case), errors.go (câu lỗi), db/migrations (ràng buộc); frontend: features/projects, kanban, tasks, reports, notifications, home, và các màn Admin mà CEO dùng chung.
Gợi ý chỗ cần soi (tự kiểm, không mặc định là lỗi): dự án (tạo/sửa/đổi trạng thái/hủy), thành viên dự án (thêm/bớt, bớt người đang có việc), cột Kanban (thêm/đổi tên/xóa cột có việc/sắp xếp/WIP), luật chuyển cột, nhãn dự án, công việc (tạo/sửa/giao/xóa nếu có), nghiệm thu (duyệt/từ chối), công việc con, bình luận (sửa/xóa nếu có), log giờ (sửa/xóa), CEO khóa Admin/CEO và gán vai trò CEO.
PHẦN B — validation các TRƯỜNG trong thao tác làm việc hằng ngày (không chỉ CRUD). Người dùng thật làm nhiều điều không đoán trước; với từng form/thao tác của Manager, Member, CEO, thử nghĩ theo danh sách sau và kiểm backend + frontend đã chặn chưa:
- Chữ: chỉ toàn khoảng trắng, dán cả đoạn có xuống dòng/tab vào ô một dòng, quá dài, emoji, thẻ HTML/script (phải hiện như chữ, không chạy), trùng tên chỉ khác hoa thường hoặc khoảng trắng.
- Số: âm, 0, số thập phân khi chỉ nhận số nguyên, số cực lớn, chữ trong ô số, để trống ô bắt buộc.
- Ngày giờ: ngày kết thúc trước ngày bắt đầu, hạn chót đã qua, log giờ cho ngày tương lai hoặc quá xa trong quá khứ, tổng giờ log một ngày vượt 24 giờ, hạn việc con sau hạn việc cha hoặc sau ngày kết thúc dự án.
- Bấm hai lần liên tiếp nút Lưu/Tạo (tạo trùng bản ghi): nút phải khóa khi đang gửi.
- Dữ liệu cũ: người khác vừa xóa/đổi bản ghi, dự án vừa bị đóng/hủy, người vừa bị bớt khỏi dự án hoặc bị khóa nhưng vẫn đang được giao việc → câu báo rõ, không lỗi UNKNOWN.
- Thao tác trên dự án đã hoàn thành/đã hủy, việc đã Done, việc của người khác.
Với mỗi điểm: nếu backend đã có luật mà frontend chưa báo trước/giới hạn lệch → AUTO. Nếu backend chưa có luật và cần chọn luật mới (vd. có cho log giờ ngày tương lai không, hạn chót trong quá khứ có cho không) → HOI, ghi rõ hiện tại hệ thống cho phép hay chặn. Riêng các lỗi hiển nhiên không có cách hiểu khác (số âm cho giờ/Story Point, ngày kết thúc trước ngày bắt đầu, khoảng trắng thay cho tên bắt buộc, bấm hai lần tạo trùng) → AUTO.

PHẦN C — kiểm lại 7 mục giảng viên đã yêu cầu (đã sửa ở nhánh fix/nhan-xet-gv, xem docs/ai-log/entries/2026-12-13-03-nhan-xet-gv.md mục 'Nội dung AI tạo ra', chỉ đọc mục đó): mở lại việc Done bắt buộc lý do; Story Point sửa được trước Done và khóa khi Done; tên cột trùng; câu lỗi 403; quá hạn N ngày + gia hạn bắt buộc lý do; checklist việc con; ẩn dự án đã lưu trữ. Với từng mục: còn đúng không, có áp đủ cho mọi vai trò và mọi lối vào không (vd. gia hạn từ Kanban lẫn từ form; mở lại việc Done bằng kéo thả lẫn bằng ô chọn cột), có hợp 5 nguyên tắc không. Thiếu thì thêm dòng AUTO/HOI như trên.

Ghi file docs/review/kiem-tra/audit-validation-role-khac.md gồm:
1. Bảng theo từng vai trò: Phần (A CRUD/B trường/C giảng viên) | Màn | Thao tác | Hiện có (backend/frontend) | Lệch nguyên tắc số mấy | Đề xuất | Loại | Vòng | Trạng thái.
   Loại = AUTO khi đề xuất suy ra thẳng từ nguyên tắc (giới hạn form lệch backend, thiếu hỏi lại khi xóa/khóa, câu lỗi không nói làm gì, form sửa dở không hỏi, nút xóa không báo trước khi đang dùng, trùng tên không chặn). Loại = HOI khi cần quyết định nghiệp vụ mới.
   Vòng = r1 (Manager backend), r2 (Manager frontend), r3 (Member), r4 (CEO). Thao tác dùng chung nhiều vai trò thì xếp vào vòng đầu tiên gặp. Trạng thái để trống.
   Mỗi vòng tối đa 20 mục AUTO; dư thì giữ mục mất dữ liệu/khóa/xóa trước, phần còn lại ghi Trạng thái = 'để sau'.
2. Mục 'Cần anh quyết' (các mục HOI, đánh số H1, H2…, mỗi mục có các lựa chọn và đề xuất của em).
3. Mục 'Kiểm tra tay tối nay': sidebar của Manager/Member/CEO sau khi bỏ tiêu đề nhóm; Kanban và chi tiết dự án ở bề rộng 1024px (Vòng 7b đổi min-width 1195→1024).
Mỗi dòng ghi đúng file:dòng làm chứng cứ. Không bịa." none \
      "docs(review): rà validation thao tác Manager, Member, CEO" "$ROLE_LOG" ;;

  r1|r2|r3|r4)
    [ "$(git branch --show-current)" = "$ROLE_BR" ] || git switch -q "$ROLE_BR" || stop "không chuyển được sang $ROLE_BR"
    ROLE_LOG="$(ai_entry validation-role-khac "Validation thao tác cho Manager, Member, CEO" "CF-03..CF-12")"
    case "$CUR" in
      r1) SCOPE="Manager — BACKEND"; KIND=be; TITLE="fix(api): validation thao tác của Manager" ;;
      r2) SCOPE="Manager — FRONTEND"; KIND=fe; TITLE="fix(ui): validation và hộp xác nhận cho Manager" ;;
      r3) SCOPE="Member — backend và frontend"; KIND=all; TITLE="fix: validation và hộp xác nhận cho Member" ;;
      r4) SCOPE="CEO — backend và frontend"; KIND=all; TITLE="fix: validation và hộp xác nhận cho CEO" ;;
    esac
    round "$CUR" "$(rules "$ROLE_LOG")

Vòng $(echo "$CUR" | tr a-z A-Z) — $SCOPE.
Đọc docs/review/kiem-tra/audit-validation-role-khac.md (grep -n '| $CUR |' để lấy đúng các dòng của vòng này). Làm TẤT CẢ mục Loại=AUTO của vòng $CUR có Trạng thái trống, không làm mục HOI hay 'để sau'.
Tái dùng cách Admin đã làm ở nhánh $ADMIN_BR (hộp xóa báo trước, hỏi khi form sửa dở, câu lỗi). Nếu component đó nằm trong features/admin mà vai trò này cần dùng, chuyển lên src/shared/ui (giữ nguyên hành vi, sửa import và test của Admin) thay vì chép lại.
Backend: mỗi chặn mới có test service + test API (và test tích hợp nếu là ràng buộc CSDL). Frontend: mỗi hành vi mới có test Vitest/Testing Library theo kiểu test sẵn có. Câu chữ mới đặt trong src/shared/lib/messages.ts.
Làm xong mục nào ghi Trạng thái = ✅ (kèm file chính đã sửa) trong file audit; mục làm không được ghi ❌ + lý do. Phát hiện thêm chỗ cần anh quyết thì thêm vào mục 'Cần anh quyết'.
Kiểm chứng cuối phiên (chỉ phần liên quan): backend gofmt -l, go vet, go test các package đã sửa; frontend npx prettier --check, npx eslint, npm run typecheck, npx vitest run các thư mục đã sửa." \
      "$KIND" "$TITLE" "$ROLE_LOG" ;;

  gv)
    [ "$(git branch --show-current)" = "$ROLE_BR" ] || git switch -q "$ROLE_BR" || stop "không chuyển được sang $ROLE_BR"
    ROLE_LOG="$(ai_entry validation-role-khac "Validation thao tác cho Manager, Member, CEO" "CF-03..CF-12")"
    EDIT_GITHUB=1
    round gv "$(rules "$ROLE_LOG")

Vòng GV — 12 nhận xét của giảng viên (anh chép nguyên văn ngày 16/12/2026):
 1. Trường hợp nếu done mà sau thì chưa thấy done thì phải giải quyết như thế nào
 2. Còn thêm thì phải cập nhật story point
 3. Thêm ràng buộc tạo cột không trùng tên
 4. Member sẽ báo lỗi, có gì liên hệ admin
 5. Nói về cách tính SP khi một task nằm ở 2 sprint
 6. Đổi việc con thành một checklist
 7. Nếu 1 task có sự cố cần phải thay phiên nhân viên thì lúc đó tính SP kiểu gì để phù hợp sau này tính lương
 8. Khi một người làm task mà trễ deadline thì giải quyết như nào cho hợp lý
 9. Khi một dự án mà mình lưu trữ
10. Nếu nhân sự 50 hay hơn thì làm sao cho AI biết tải công việc để phân bổ hợp lý
11. Deploy chỉ trên nhánh main
12. Đẩy lên internet có domain và host
Mục 1, 2, 3, 4, 6, 8, 9 đã sửa ngày 13/12 (docs/ai-log/entries/2026-12-13-03-nhan-xet-gv.md, chỉ đọc mục 'Nội dung AI tạo ra' và 'Kiểm chứng'; commit 3c4104c f04cc4f d8bae64 d7dfd60 e8a6c67 2f7fac9 5611589).

Việc cần làm:
A. Viết docs/review/kiem-tra/tra-loi-nhan-xet-gv.md (tiếng Việt, gọi anh/xưng em). Mỗi nhận xét một mục: câu hỏi; hiện trạng trong code (file:dòng làm chứng, không bịa); đã làm gì (commit) hoặc chưa; câu trả lời ngắn để anh nói với giảng viên.
B. Mục 5 và 7 (Story Point qua 2 sprint; đổi người giữa chừng và tính SP cho lương) là quyết định nghiệp vụ: KHÔNG code. Kiểm hệ thống hiện có khái niệm sprint chưa (grep -rni sprint), SP đang gắn với ai (assignee lúc Done?), báo cáo năng suất tính thế nào. Đưa 2–3 phương án, mỗi phương án nêu thay đổi CSDL/API/giao diện cần làm, ưu nhược, và đề xuất của em. Ghi thêm vào mục 'Cần anh quyết' của audit-validation-role-khac.md (H-GV5, H-GV7).
C. Mục 8: đối chiếu cách đã làm (quá hạn N ngày, gia hạn bắt buộc lý do) với báo cáo tuân thủ thời hạn (CF-10); nếu còn chỗ trễ hạn không được ghi nhận hay xử lý chưa hợp lý, đưa phương án (HOI), không code.
D. Mục 10: AI gợi ý người nhận đã gửi ActiveTasks và WeekMinutes (backend/internal/application/ai/ports.go). Kiểm khi dự án có 50+ thành viên: prompt có quá dài, có giới hạn số ứng viên chưa. Đưa phương án lọc trước (vd. xếp hạng theo khớp kỹ năng + tải thấp, gửi tối đa N người) — HOI, không code.
E. Mục 11: .github/workflows/deploy.yml đang cho chạy tay (workflow_dispatch) từ BẤT KỲ nhánh nào. Sửa (AUTO) điều kiện job deploy để chỉ chạy khi nhánh là main: với workflow_dispatch thì github.ref == 'refs/heads/main', với workflow_run thì github.event.workflow_run.head_branch == 'main' và conclusion success. Kiểm tương tự ci.yml/các workflow khác. Ghi vào docs/deploy.md một dòng 'Deploy chỉ chạy từ main'.
F. Mục 12: KHÔNG làm gì có thể tốn tiền hay cần tài khoản. Đọc docs/deploy.md và deploy/ (grep), liệt kê những gì anh phải tự chuẩn bị (VPS, domain, DNS, secret VPS_HOST/VPS_USER/VPS_SSH_KEY, HTTPS) và các bước còn thiếu, để vào file trả lời." none \
      "docs(review): trả lời 12 nhận xét giảng viên; deploy chỉ chạy từ main" "$ROLE_LOG"
    EDIT_GITHUB=0 ;;

  ui)
    [ "$(git branch --show-current)" = "$ROLE_BR" ] || git switch -q "$ROLE_BR" || stop "không chuyển được sang $ROLE_BR"
    ROLE_LOG="$(ai_entry validation-role-khac "Validation thao tác cho Manager, Member, CEO" "CF-03..CF-12")"
    if curl -s -o /dev/null http://localhost:8080/healthz || curl -s -o /dev/null http://localhost:5173; then
      log "⚠ Cổng 8080/5173 đang bận (make dev-local cũ còn chạy?) — bỏ qua test giao diện vì app cũ không có code mới."; continue
    fi
    [ "$PG_OK" = 1 ] || { log "⚠ Không có PostgreSQL — bỏ qua test giao diện."; continue; }
    make migrate-up > "$RUN/migrate.log" 2>&1 || { log "⚠ make migrate-up lỗi — bỏ qua test giao diện ($RUN/migrate.log)"; continue; }
    # make seed đặt lại mật khẩu 4 tài khoản mẫu (chỉ upsert, không xóa dữ liệu). Mật khẩu mới ở $RUN/seed.txt (không commit).
    ./scripts/seed.sh > "$RUN/seed.txt" 2>&1 || { log "⚠ make seed lỗi — bỏ qua test giao diện ($RUN/seed.txt)"; continue; }
    CREDS="$(grep -E '^ +(admin|ceo|manager|member) +[^ ]+@worktrack\.local' "$RUN/seed.txt" | awk '{print $1": "$2" / "$3}')"
    [ -n "$CREDS" ] || { log "⚠ Không đọc được mật khẩu mẫu từ seed — bỏ qua test giao diện"; continue; }
    log "Mật khẩu 4 tài khoản mẫu đã được đặt lại — xem $RUN/seed.txt"
    set -m; ./scripts/dev-local.sh > "$RUN/app.log" 2>&1 & APP_PID=$!; set +m
    up=0; for _ in $(seq 1 60); do
      curl -sf -o /dev/null http://localhost:8080/healthz && curl -sf -o /dev/null http://localhost:5173 && { up=1; break; }; sleep 5; done
    if [ "$up" = 0 ]; then kill -TERM -- -"$APP_PID" 2>/dev/null; log "⚠ App không lên sau 5 phút — bỏ qua test giao diện ($RUN/app.log)"; continue; fi
    mkdir -p "$RUN/ui"; UI_ABS="$(cd "$RUN/ui" && pwd)"
    UI_MCP="$RUN/mcp-playwright.json"
    printf '{"mcpServers":{"pwui":{"type":"stdio","command":"npx","args":["-y","@playwright/mcp@latest","--headless","--isolated","--output-dir","%s"]}}}\n' "$UI_ABS" > "$UI_MCP"
    round ui "$(rules "$ROLE_LOG")

Vòng UI — TEST GIAO DIỆN THẬT bằng công cụ mcp__pwui__* (Playwright) (trình duyệt headless). KHÔNG sửa code sản phẩm ở vòng này, chỉ ghi kết quả.
App đang chạy: web http://localhost:5173, API http://localhost:8080, Mailpit http://localhost:8025 (xem email kích hoạt).
Tài khoản mẫu (dev, KHÔNG ghi mật khẩu vào file nào):
$CREDS

Danh sách cần thử:
1. Admin (vòng C1, C2 — xem git log $ADMIN_BR và scripts/role-run/prompt-c2-frontend.md mục 'Việc cần làm'): tên 101 ký tự bị chặn; xóa chức danh/kỹ năng/phòng ban đang dùng thì nút khóa và có lý do; form sửa dở bấm Hủy thì hỏi; đổi vai trò người có/không có dự án; khóa Manager đang phụ trách dự án; tắt Trợ lý AI; Story Point khi có dự án chạy dở; trùng tên 'ĐIỆN TỬ' / '  điện   tử '.
2. Manager, Member, CEO: mọi mục Trạng thái ✅ trong docs/review/kiem-tra/audit-validation-role-khac.md, và mục 'Kiểm tra tay tối nay' (sidebar từng vai trò; Kanban và chi tiết dự án ở cửa sổ 1024px).
3. Vài thao tác 'người dùng ngớ ngẩn' ở Phần B của file audit (bấm Lưu hai lần, nhập toàn khoảng trắng, số âm, ngày ngược).
Quy tắc dữ liệu: dữ liệu tạo ra để thử đặt tên bắt đầu bằng 'AUTO-' và xóa đi khi thử xong nếu xóa được. KHÔNG khóa, hạ vai trò hay đổi mật khẩu 4 tài khoản mẫu; cần người để khóa/đổi vai trò thì tạo người mới 'AUTO-…' bằng Admin, kích hoạt qua email trong Mailpit. Không bấm nút xóa/hủy trên dự án không phải 'AUTO-'.
Mỗi bước: chụp màn hình (tên file có vai trò + mục, lưu trong $UI_ABS), so với kết quả mong đợi.
Ghi docs/review/kiem-tra/ket-qua-test-giao-dien-2026-12-16.md: bảng Vai trò | Mục | Bước làm | Mong đợi | Thực tế | ĐẠT/LỖI | Ảnh (đường dẫn trong .ai-log). Cuối file: danh sách LỖI tìm thấy (mô tả, cách tái hiện, file nghi ngờ) để anh hoặc vòng sau sửa. Không ghi mật khẩu." none \
      "test(ui): kết quả test giao diện tự động 16/12" "$ROLE_LOG"
    UI_MCP=""
    kill -TERM -- -"$APP_PID" 2>/dev/null; sleep 3; log "Đã tắt app chạy thử" ;;

  r5)
    [ "$(git branch --show-current)" = "$ROLE_BR" ] || git switch -q "$ROLE_BR" || stop "không chuyển được sang $ROLE_BR"
    ROLE_LOG="$(ai_entry validation-role-khac "Validation thao tác cho Manager, Member, CEO" "CF-03..CF-12")"
    round r5 "$(rules "$ROLE_LOG")

Vòng R5 — TỔNG KẾT, không sửa code sản phẩm.
1. docs/review/kiem-tra/nguyen-tac-giao-dien.md, mục 'Validation và hộp xác nhận': thêm một dòng 'Đã áp cho Manager, Member, CEO ngày 16/12/2026 (nhánh $ROLE_BR), trừ các mục chờ anh quyết trong audit-validation-role-khac.md'.
2. docs/review/kiem-tra/ban-giao-tien-do.md mục tiến độ: thêm dòng chưa tick '[ ] Validation CRUD các role khác — nhánh $ROLE_BR, chờ anh kiểm tay và chốt'. Không tick gì.
3. Viết docs/review/kiem-tra/bao-cao-tu-chay-2026-12-16.md (ngắn, tiếng Việt, gọi người đọc là anh, xưng em):
   - Tóm tắt: hai nhánh, thứ tự chốt ($ADMIN_BR trước, rồi $ROLE_BR), git log --oneline release/v1..$ROLE_BR.
   - Mỗi vòng đã làm gì (lấy từ file audit: số mục ✅/❌/để sau).
   - Kết quả test giao diện: tóm tắt docs/review/kiem-tra/ket-qua-test-giao-dien-2026-12-16.md (nếu có; số mục ĐẠT/LỖI, các LỖI). Nhắc anh mật khẩu 4 tài khoản mẫu đã được đặt lại, xem .ai-log/role-run/<thời gian>/seed.txt.
   - Kết quả kiểm lại 7 mục giảng viên (Phần C) và tóm tắt docs/review/kiem-tra/tra-loi-nhan-xet-gv.md (12 nhận xét: đã xong / cần anh quyết / anh tự làm).
   - 'Cần anh quyết': chép lại các mục H.
   - 'Kiểm tra tay tối nay': từng vai trò, từng bước bấm cụ thể (đăng nhập tài khoản nào, vào màn nào, làm gì, phải thấy gì) cho các thay đổi đã làm, cả Admin (C1, C2). Nhắc khởi động lại make dev-local trước khi kiểm (backend đã đổi).
   - Nhắc: mục 'Phần tôi đã sửa / hoàn thiện' trong hai entry nhật ký AI là của anh viết trước khi chốt." none \
      "docs(review): báo cáo tự chạy validation 16/12" "$ROLE_LOG" ;;

  final)
    log "Chạy toàn bộ test trên $(git branch --show-current)"
    ./scripts/run-all-tests.sh "$RUN/tests" > "$RUN/tests.log" 2>&1; log "run-all-tests.sh thoát mã $? — tóm tắt: $RUN/tests/summary.md"
    python3 scripts/ai-log/ai_log.py check > "$RUN/ai-log-check.log" 2>&1; log "ai_log.py check thoát mã $?"
    { echo; echo "## Commit"; git log --oneline release/v1..HEAD; } >> "$REPORT" ;;
  esac
done
notify "Xong toàn bộ. Báo cáo: docs/review/kiem-tra/bao-cao-tu-chay-2026-12-16.md và $REPORT"
