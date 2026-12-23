---
title: ten mien ra soat
date: 2026-12-23
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01, CF-05, CF-09, UC01, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
<!-- 1–2 câu: định làm gì, gắn mã yêu cầu nào -->
Rà soát toàn bộ nhánh `fix/chot-ui` trước lần deploy cuối (chế độ tự chạy, CLAUDE.md §7c): cấu hình tên miền `worktrackvn.com`, chạy đủ test như CI, đọc diff so với `origin/main`, dựng bản production tách riêng trên máy và thử giao diện thật trên Chrome.

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> Chế độ tự chạy (CLAUDE.md §7c). Tôi ra ngoài, không trả lời được. Đây là plan đã duyệt: kiểm toàn bộ nhánh fix/chot-ui từ code tới giao diện thật trên Chrome, trước lần deploy cuối tối nay. … BƯỚC 2. Cấu hình tên miền worktrackvn.com (một commit riêng…) … BƯỚC 7. Sửa. Chỉ sửa lỗi frontend hoặc deploy đã tái hiện được, sửa nhỏ, không đổi thiết kế hay nghiệp vụ. Sửa hành vi thì viết test tái hiện trước. Mỗi lỗi một commit kèm nhật ký AI. [rút gọn]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
**Commit 1 — tên miền:**
- `deploy/Caddyfile`: khối `{$OLD_DOMAIN}` chuyển 302 sang `{$DOMAIN}`, giữ đường dẫn và `?token=` (nội dung do người dùng ghi sẵn trong plan).
- `deploy/docker-compose.prod.yml`: biến `OLD_DOMAIN` cho caddy, mặc định `http://old.invalid` để Caddy không xin chứng chỉ.
- `deploy/env.production.example`, `docs/deploy.md` (mục "Đổi tên miền", gồm lưu ý khi rollback).
- `scripts/audit-night.sh`, `docs/review/14-kiem-tra-bao-mat.md`: địa chỉ web thật đổi sang `https://worktrackvn.com`.

**Commit 2 — chi tiết công việc bị cũ khi người khác chuyển thẻ:**
- `frontend/src/features/kanban/hooks/useProjectSocket.ts`: sự kiện realtime của người khác giờ đánh dấu cũ cả cache chi tiết công việc, không chỉ bảng.
- `frontend/src/features/kanban/hooks/useProjectSocket.test.ts`: 3 test (người khác chuyển thẻ, người khác sửa việc, sự kiện của chính mình không tải lại).

## Phần tôi đã sửa / hoàn thiện
Tôi chọn và mua tên miền worktrackvn.com, trỏ DNS về máy chủ. Tôi yêu cầu rà soát lại toàn bộ code trước lần deploy cuối và đọc kết quả rà soát. Phần code do AI viết.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Hộp chi tiết của Manager vẫn ghi cột cũ, thiếu nút Nghiệm thu/Từ chối trong tối đa 30 giây sau khi Member kéo thẻ sang Chờ nghiệm thu (lỗi có từ trước nhánh này) | `applyBoardEvent` chỉ cập nhật cache của bảng, cache chi tiết giữ 30 giây | Chạy hai cửa sổ Chrome Manager và Member trên bản production dựng tại máy | Đánh dấu cũ `taskKeys.detail(taskId)` khi sự kiện mới hơn bản đang có; viết test đỏ trước |
| Lượt thử đầu của script báo không bấm được thẻ, suýt ghi nhầm là lỗi giao diện | Playwright không bấm phần tử có `aria-disabled`, còn chuột thật vẫn mở được | Bấm bằng tọa độ chuột thì hộp chi tiết mở bình thường | Sửa script, không sửa code |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- `caddy adapt` với `OLD_DOMAIN=172-197-178-142.sslip.io` và `OLD_DOMAIN=http://old.invalid`: cả hai hợp lệ; trường hợp hai chỉ nghe HTTP cho tên giả.
- Test mới: 2/3 đỏ trước khi sửa, 3/3 xanh sau khi sửa. `npm test`: 55 file, 671/671 đạt. `lint`, `typecheck`, `format:check`, `build` đều đạt.
- Backend (không sửa): `go build`, `golangci-lint`, `go test -race`, `go test -race -tags=integration` đều đạt.
- Dựng lại web ở stack riêng `worktrack-e2e` rồi thử lại luồng nhận việc → Chờ nghiệm thu → từ chối → làm lại → nghiệm thu với hai cửa sổ Chrome: đạt.
