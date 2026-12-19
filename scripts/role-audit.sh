#!/usr/bin/env bash
# Rà nghiệp vụ 3 vai trò CEO, Manager, Member SONG SONG, theo mẫu đã làm với Admin (17/12).
# Mỗi vai trò một agent Claude, chỉ đọc code + ghi đúng 1 file kịch bản của mình. KHÔNG sửa code, KHÔNG commit.
#   ./scripts/role-audit.sh                  # chạy cả 3 vai trò song song
#   ./scripts/role-audit.sh ceo member       # chỉ chạy vai trò chọn
# Kết quả: docs/review/nghiep-vu/<vai-tro>-kich-ban.md (lên git khi anh commit)
# Log thô: .ai-log/role-audit/<thời gian>/<vai-tro>.jsonl, .err (không lên git)
set -uo pipefail
REPO="${REPO:-$(cd "$(dirname "$0")/.." && pwd)}"; cd "$REPO"
ROLES=("$@"); [ ${#ROLES[@]} -eq 0 ] && ROLES=(ceo manager member)

STAMP="$(date +%Y%m%d-%H%M)"
RUN=".ai-log/role-audit/$STAMP"; mkdir -p "$RUN" docs/review/nghiep-vu
LOG="$RUN/run.log"
say() { echo "$(date +%H:%M) $1" | tee -a "$LOG"; }
notify() { command -v osascript >/dev/null && osascript -e "display notification \"$1\" with title \"WorkTrack rà nghiệp vụ\"" >/dev/null 2>&1; say "$1"; }
command -v caffeinate >/dev/null && { caffeinate -dims -w $$ & }

BR="$(git branch --show-current)"; SHA="$(git rev-parse --short HEAD)"
say "Rà nghiệp vụ trên $BR @ $SHA, vai trò: ${ROLES[*]} → $RUN"
[ -f docs/review/nghiep-vu/admin-kich-ban.md ] || { say "Thiếu mẫu docs/review/nghiep-vu/admin-kich-ban.md"; exit 1; }

focus() {
  case "$1" in
    ceo) cat <<'T'
VAI TRÒ: CEO. Theo authz.go: CEO có toàn bộ quyền Admin (users.manage, org.manage, settings.manage, users.lock, projects.transfer) + users.assign_ceo + projects.view_all + dashboard.company.view. Quy tắc cứng: CEO chỉ XEM dự án, không sửa.
Gợi ý chỗ dễ hỏng: nhiều CEO cùng lúc; CEO khóa/hạ quyền CEO khác hoặc chính mình; CEO cuối cùng bị khóa thì ai tạo CEO; CEO tạo/sửa nhân sự (UI2-2 chưa chốt); CEO chuyển người phụ trách (A1) cho dự án đang chạy; ranh giới "chỉ xem" ở trang dự án, Kanban, chi tiết việc (có nút/API nào CEO gọi được mà lẽ ra không?); Dashboard toàn công ty: số liệu có khớp tổng các dự án không, khoảng ngày, dự án đã hủy/đã đóng có bị tính không, dữ liệu 150 nhân sự (chậm, phân trang).
T
;;
    manager) cat <<'T'
VAI TRÒ: Manager. Tạo dự án, chỉ sửa dự án mình phụ trách (RequireProjectManager): thông tin, thành viên, cột Kanban, WIP, luật chuyển, nhãn dự án, việc cha/con, giao việc, nghiệm thu/từ chối, trợ lý AI (tách việc, gợi ý người nhận), báo cáo dự án, đóng/mở lại dự án.
Gợi ý chỗ dễ hỏng: xóa/đổi nhóm cột làm việc "lạc" cột; luật chuyển khiến không còn đường tới Done; WIP nhỏ hơn số việc đang có; bỏ thành viên còn việc / còn log giờ; giao việc cho người bị khóa hoặc đã bị bỏ khỏi dự án; nghiệm thu việc còn việc con chưa xong; đóng dự án khi còn việc dở rồi mở lại; ngày dự án đổi làm việc cũ nằm ngoài khoảng; AI tách việc tạo trùng; Manager vừa bị chuyển mất dự án (A1) mà tab cũ vẫn mở; hai Manager/hai tab kéo cùng một thẻ. Lưu ý tồn đọng: Kanban/chi tiết dự án ở 1024px (Vòng 7b), sprint CF-13 không làm (GV5).
T
;;
    member) cat <<'T'
VAI TRÒ: Member. Xem dự án mình là thành viên, nhận việc (tasks.claim), kéo thẻ theo luật chuyển, việc con, log giờ, bình luận, thông báo, Công việc của tôi.
Gợi ý chỗ dễ hỏng: nhận việc đã có người nhận (hai người bấm cùng lúc); kéo thẻ vượt WIP / sai luật chuyển / vào Done khi chưa nghiệm thu; log giờ ngày tương lai, ngày trước khi tạo việc, cộng vượt 24h/ngày (H1), log vào việc của người khác, log sau khi bị bỏ khỏi dự án hoặc việc đã Done/dự án đã đóng (H6); bị khóa giữa chừng khi đang mở trang; bị bỏ khỏi dự án nhưng còn mở chi tiết việc/thông báo cũ trỏ tới; sửa việc con của người khác; bình luận rất dài hoặc chứa HTML; người nhận bị đổi sau Done (GV7).
T
;;
  esac
}

run_role() {
  local role="$1" out="docs/review/nghiep-vu/$1-kich-ban.md" attempt=1 al result wait
  local prompt
  prompt="CHẾ ĐỘ TỰ CHẠY, CHỈ ĐỌC (CLAUDE.md §7c). Không hỏi người dùng.

MỤC TIÊU: rà nghiệp vụ WorkTrack cho một vai trò, tìm chỗ NGƯỜI DÙNG THẬT thao tác sai (hoặc làm đúng nhưng trong hoàn cảnh thật: nghỉ việc, hai người cùng làm, mạng chậm, dữ liệu nhiều) mà làm hỏng hệ thống hoặc để lại dữ liệu kẹt không gỡ được. Không phải test validation nhập liệu (đã làm 16–17/12).

$(focus "$role")

MẪU BẮT BUỘC: đọc docs/review/nghiep-vu/admin-kich-ban.md và viết y hệt bố cục đó vào $out:
- Đầu file: mục tiêu, cách test, tài khoản dùng (theo seed, KHÔNG ghi mật khẩu), dặn không đổi dữ liệu mẫu, tạo dữ liệu tên bắt đầu bằng TEST-.
- Mục A 'Em đã thấy khi đọc code': mỗi dòng là một chỗ có thể làm kẹt/hỏng hệ thống, PHẢI có file:dòng làm bằng chứng, cột 'Em dự đoán' nói hậu quả cụ thể và cách gỡ hiện có (nếu có). Chỉ ghi khi đã đọc code thật; chưa chắc thì ghi 'CHƯA XÁC MINH' và cần thử gì để xác minh.
- Các mục B, C, D... theo nhóm chức năng của vai trò: bảng | # | Tình huống | Thao tác | Mong đợi | Kết quả | (cột Kết quả để trống cho người test tay). 15–25 dòng tổng, ưu tiên tình huống thật, mỗi thao tác bấm được trên giao diện.
- Mục cuối 'Cần anh quyết': mỗi chỗ là lựa chọn nghiệp vụ, đưa 2–3 phương án và đề xuất của em kèm lý do một câu.
- Mục 'Ghi chú thêm của anh' để trống.
Văn phong: tiếng Việt, xưng em, gọi người dùng là anh, câu ngắn, không dùng thuật ngữ khi không cần.

ĐÃ BIẾT, KHÔNG BÁO LẠI (chỉ tham chiếu mã nếu liên quan): A1 chuyển người phụ trách (đã làm 19/12), A2 sửa email tài khoản chờ kích hoạt; LỖI 1–5 trong docs/review/kiem-tra/ket-qua-test-giao-dien-2026-12-16.md; các mục UI2-*, D2-*, D3-*, H1–H9 trong docs/review/kiem-tra/audit-validation-role-khac.md; quyết định ở docs/decisions.md mục A/B (dùng grep, KHÔNG đọc cả file 114KB).

NGUỒN ĐỌC: backend/internal/application/** (luật nghiệp vụ, authz), backend/internal/transport/httpapi/router.go (route + quyền), backend/db/queries/*.sql, frontend/src/features/** (nút nào hiện với vai trò này). Không đọc thư mục sqlcgen. Đọc từng đoạn nhỏ, dùng Grep trước.

LUẬT: KHÔNG sửa code, KHÔNG commit, KHÔNG đổi nhánh, KHÔNG chạy app. Chỉ ghi đúng file $out. Không bịa file:dòng.
Cuối cùng in đúng một dòng: RA_SOAT=XONG"

  while :; do
    al="$RUN/$role$([ "$attempt" -gt 1 ] && echo "-$attempt").jsonl"
    say "[$role] agent bắt đầu (lần $attempt)"
    claude -p "$prompt" \
      --permission-mode "${PERMISSION_MODE:-default}" \
      --allowedTools "Read" "Glob" "Grep" "Bash(git log:*)" "Bash(git show:*)" "Bash(ls:*)" "Bash(wc:*)" \
        "Write(./$out)" "Edit(./$out)" \
      --disallowedTools "AskUserQuestion" "Bash(git commit:*)" "Bash(git push:*)" "Bash(git switch:*)" "Bash(git checkout:*)" "Bash(rm:*)" \
      --max-turns "${MAX_TURNS:-120}" \
      --output-format stream-json --verbose > "$al" 2> "${al%.jsonl}.err"
    result="$(python3 - "$al" <<'PY'
import json,sys
last=""
for line in open(sys.argv[1],encoding="utf-8"):
    try: d=json.loads(line)
    except Exception: continue
    if d.get("type")=="result" and (d.get("result") or "").strip(): last=d["result"]
print(last)
PY
)"
    if printf '%s\n%s' "$result" "$(tail -c 3000 "${al%.jsonl}.err" 2>/dev/null)" | grep -qiE "hit your .*limit|usage limit|limit reached|rate.?limit"; then
      [ "$attempt" -ge 6 ] && { say "[$role] hết giới hạn quá 6 lần, dừng"; return 1; }
      wait="$(printf '%s' "$result" | python3 -c '
import re,sys,datetime
s=sys.stdin.read(); now=datetime.datetime.now()
m=re.search(r"resets\s+(\d{1,2})(?::(\d{2}))?\s*([ap]m)",s,re.I)
if not m: print(3600); sys.exit()
h=int(m.group(1))%12+(12 if m.group(3).lower()=="pm" else 0); t=now.replace(hour=h,minute=int(m.group(2) or 0),second=0,microsecond=0)
if t<=now: t+=datetime.timedelta(days=1)
print(int((t-now).total_seconds())+180)')"
      say "[$role] hết giới hạn, chạy lại sau $((wait/60)) phút"; sleep "$wait"; attempt=$((attempt+1)); continue
    fi
    break
  done
  if echo "$result" | grep -q "RA_SOAT=XONG" && [ -f "$out" ]; then say "[$role] XONG → $out"; return 0; fi
  say "[$role] CHƯA XONG, xem $al"; return 1
}

pids=()
for r in "${ROLES[@]}"; do
  case "$r" in ceo|manager|member) run_role "$r" & pids+=($!);; *) say "Bỏ qua vai trò lạ: $r";; esac
  sleep 5
done
fail=0; for p in "${pids[@]}"; do wait "$p" || fail=1; done

[ "$fail" -eq 0 ] && notify "Rà nghiệp vụ xong ${ROLES[*]}. Đọc docs/review/nghiep-vu/" || notify "Có vai trò chưa xong, xem $LOG"
echo "File thay đổi (chưa commit):"; git status --short docs/review/nghiep-vu/
