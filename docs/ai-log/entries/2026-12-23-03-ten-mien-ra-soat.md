---
title: ten mien ra soat
date: 2026-12-23
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01, UC01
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

## Phần tôi đã sửa / hoàn thiện
[NGƯỜI DÙNG ĐIỀN]
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- `caddy adapt` với `OLD_DOMAIN=172-197-178-142.sslip.io` và `OLD_DOMAIN=http://old.invalid`: cả hai hợp lệ; trường hợp hai chỉ nghe HTTP cho tên giả.
