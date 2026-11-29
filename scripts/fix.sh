#!/usr/bin/env bash
# Quy trình TỰ SỬA → TỰ GHI NHẬT KÝ → CHỐT → LÊN MAIN.  Người dùng tự chạy (không giao cho AI chạy bước lên main).
#
#   ./scripts/fix.sh moi <ten>                 tạo nhánh fix/<ten> từ release/v1 để sửa
#   ./scripts/fix.sh luu "<tiêu đề>" "<lý do>"  commit phần bạn sửa (Human-Edit) → nhật ký AI tự cập nhật
#   ./scripts/fix.sh kiem                      chạy toàn bộ test + kiểm nhật ký AI
#   ./scripts/fix.sh chot [nhánh]              test lại rồi gộp nhánh (mặc định: nhánh hiện tại) vào release/v1
#   ./scripts/fix.sh bo [nhánh]                bỏ một nhánh sửa chưa chốt (chỉ xóa ở máy, không đụng release/v1)
#   ./scripts/fix.sh len-main                  release/v1 → main qua Pull Request (hỏi xác nhận trước khi gộp)
#   ./scripts/fix.sh trangthai                 xem các nhánh đang sửa, đã chốt, chưa lên main
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
BASE=release/v1
AILOG="python3 scripts/ai-log/ai_log.py"
say()  { printf '\033[1m%s\033[0m\n' "$*"; }
die()  { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
clean(){ [ -z "$(git status --porcelain)" ] || die "Còn thay đổi chưa commit. Chạy: ./scripts/fix.sh luu \"<tiêu đề>\" \"<lý do>\""; }
hooks(){ [ "$(git config core.hooksPath || true)" = ".githooks" ] || { git config core.hooksPath .githooks; say "Đã bật git hooks (.githooks)"; }; }

kiem() {
  say "▶ Chạy toàn bộ test"
  ./scripts/run-all-tests.sh || die "Test chưa qua — sửa xong rồi chạy lại."
  say "▶ Kiểm nhật ký AI"
  $AILOG check || die "Nhật ký AI còn lỗi (dòng ✗ ở trên)."
}

cmd="${1:-}"; shift || true
case "$cmd" in
  moi)
    ten="${1:?Thiếu tên. Ví dụ: ./scripts/fix.sh moi cong-thuc-tuan-thu}"
    hooks; clean
    git switch "$BASE" && git switch -c "fix/$ten"
    say "Đang ở nhánh fix/$ten (từ $BASE). Sửa code, rồi: ./scripts/fix.sh luu \"<tiêu đề>\" \"<lý do>\"" ;;

  luu)
    tieude="${1:?Thiếu tiêu đề. Ví dụ: ./scripts/fix.sh luu \"fix(reports): bỏ việc không hạn khỏi mẫu số [CF-10]\" \"Theo mục 4.2.6 của quyển…\"}"
    lydo="${2:-}"
    hooks
    br="$(git branch --show-current)"
    [ "$br" = "main" ] && die "Không commit thẳng lên main."
    [ -z "$(git status --porcelain)" ] && die "Không có gì thay đổi để lưu."
    [ -z "$lydo" ] && { printf "Lý do / bạn đã kiểm gì (sẽ vào nhật ký AI, Enter để bỏ qua): "; read -r lydo || true; }
    git add -A
    msg="$(mktemp)"
    { echo "$tieude"; [ -n "$lydo" ] && { echo; echo "$lydo"; }; echo; echo "Human-Edit: yes"; } > "$msg"
    git commit -F "$msg"; rm -f "$msg"
    say "✓ Đã lưu. Nhật ký AI đã tự ghi (xem dòng [ai-log] ở trên)." ;;

  kiem) kiem ;;

  chot)
    br="${1:-$(git branch --show-current)}"
    [ "$br" = "$BASE" ] || [ "$br" = "main" ] && die "Chọn nhánh sửa (fix/…), không phải $br."
    git rev-parse --verify -q "$br" >/dev/null || die "Không có nhánh $br"
    clean
    git switch -q "$br"; kiem
    git switch -q "$BASE"
    git merge --no-ff "$br" -m "merge: chốt $br vào $BASE" || { git merge --abort; die "Xung đột khi gộp $br — gộp tay hoặc nhờ Claude Code."; }
    say "▶ Test lại trên $BASE sau khi gộp"; kiem
    say "✓ Đã chốt $br vào $BASE. Đẩy lên GitHub: git push origin $BASE" ;;

  bo)
    br="${1:-$(git branch --show-current)}"
    case "$br" in fix/*) ;; *) die "Chỉ bỏ nhánh fix/…";; esac
    clean; git switch -q "$BASE"
    printf "Bỏ nhánh %s (mất các commit chưa chốt)? Gõ 'bo' để xác nhận: " "$br"; read -r ok </dev/tty
    [ "$ok" = "bo" ] && git branch -D "$br" && say "Đã bỏ $br" ;;

  trangthai)
    say "Nhánh sửa chưa chốt:"; git branch --list 'fix/*' --no-merged "$BASE" | sed 's/^/  /'
    say "Đã chốt vào $BASE:";    git branch --list 'fix/*' --merged "$BASE"   | sed 's/^/  /'
    say "Commit trên $BASE chưa có ở main:"; git log --oneline main.."$BASE" | wc -l | sed 's/^/  /'
    say "Các lần tự sửa (Human-Edit) chưa lên main:"
    git log main.."$BASE" --format='  %h %s' --grep='^Human-Edit: yes' ;;

  len-main)
    hooks; clean
    git switch -q "$BASE"
    kiem
    command -v gh >/dev/null || die "Cần gh (brew install gh; gh auth login)"
    git push origin "$BASE"
    body="$(mktemp)"
    {
      echo "## Gộp $BASE vào main"
      echo
      echo "### Các lần tự sửa (Human-Edit)"
      git log main.."$BASE" --format='- %h %s' --grep='^Human-Edit: yes' || true
      echo
      echo "### Checklist review (M23)"
      echo "- [x] \`./scripts/run-all-tests.sh\` xanh trên máy"
      echo "- [x] \`ai_log.py check\` không còn lỗi"
      echo "- [ ] CI trên PR xanh"
      echo "- [ ] Đã đọc diff các file nghiệp vụ (domain/, application/)"
      echo "- [ ] Không có secret (gitleaks trong CI)"
    } > "$body"
    pr="$(gh pr list --base main --head "$BASE" --state open --json number --jq '.[0].number' || true)"
    if [ -z "$pr" ]; then
      gh pr create --base main --head "$BASE" --title "release: gộp $BASE vào main" --body-file "$body"
    else
      gh pr edit "$pr" --body-file "$body"
    fi
    rm -f "$body"
    say "Mở PR trên GitHub, đợi CI xanh, đọc lại diff."
    printf "Gộp vào main NGAY BÂY GIỜ? Gõ 'main' để xác nhận (Enter để để sau): "; read -r ok </dev/tty || ok=""
    if [ "$ok" = "main" ]; then
      gh pr merge "$BASE" --merge
      git fetch origin main && git switch -q main && git merge --ff-only origin/main && git switch -q "$BASE"
      say "✓ main đã cập nhật. Gắn nhãn phiên bản nếu muốn: git tag -a v1.0.x -m '…' && git push origin v1.0.x"
    else
      say "Để sau: gộp bằng nút 'Merge pull request' (chọn Create a merge commit) trên GitHub."
    fi ;;

  *) sed -n '2,11p' "$0"; exit 1 ;;
esac
