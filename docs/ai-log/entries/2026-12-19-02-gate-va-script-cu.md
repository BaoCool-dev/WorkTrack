---
title: Cho skill feature-gate và script cũ khớp quy trình fix/*
date: 2026-12-19
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: docs
scope: CLAUDE.md §7c, §7d, skill feature-gate, scripts/
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Cho skill `feature-gate` và các script giai đoạn dựng tính năng khớp với `CLAUDE.md` §7c, §7d: làm trên nhánh `fix/*` từ `release/v1`, Claude không push, không mở PR, không chạy `fix.sh`. Việc về quy trình, không gắn mã CF/UC.

## Prompt đã dùng
> Theo CLAUDE.md §7. Việc: cho skill feature-gate và các script cũ khớp với §7c, §7d. Trình plan, chờ tôi duyệt rồi mới sửa.
>
> Bối cảnh: giai đoạn dựng tính năng đã xong. Giờ mọi sửa đổi đi trên nhánh fix/* tạo từ release/v1, Claude không push, không mở PR, không chạy fix.sh.
>
> [rút gọn: phạm vi từng mục của SKILL.md, dòng nghỉ hưu cho 3 script, danh sách ngoài phạm vi, cách kiểm]

Góp ý khi duyệt plan:
> Duyệt plan, thêm 2 chỗ:
> 1. Lát 2: thêm scripts/day-run.sh, cho nghỉ hưu giống 3 script kia (2 dòng sau shebang).
> 2. Thêm lát 3: CLAUDE.md:141, đổi "phiên chạy bằng `scripts/auto-run.sh`" thành "phiên chạy bằng `scripts/role-run*.sh` hoặc `scripts/audit-night.sh`". Chỉ sửa dòng đó.
>
> [rút gọn: các chỗ còn nhắc test-cases.sh chỉ ghi vào báo cáo, không sửa]

## Kế hoạch đã duyệt
- Lát 1: `feature-gate/SKILL.md` so diff với `release/v1`; bỏ push, PR và nhánh từ `main`; kết thúc bằng báo cáo 3 mục rồi dừng.
- Lát 2: `auto-run.sh`, `test-cases.sh`, `integrate.sh`, `day-run.sh` in dòng nghỉ hưu rồi `exit 1`; không sửa logic bên dưới, không xóa file.
- Lát 3: sửa đúng một dòng `CLAUDE.md:141`.
- Ngoài phạm vi: `role-run*.sh`, `audit-night.sh`, `fix.sh`, phần còn lại của `CLAUDE.md`, backend/frontend.

## Nội dung AI tạo ra
- `.claude/skills/feature-gate/SKILL.md`: viết lại description, quy ước đầu file, lệnh ở §0, ví dụ tên file và tiêu đề mẫu ở §6, các bước ở §7.
- `scripts/auto-run.sh`, `test-cases.sh`, `integrate.sh`, `day-run.sh`: thêm 2 dòng sau shebang (câu thông báo có sẵn trong prompt).
- `CLAUDE.md:141`: thay tên script theo nội dung có sẵn trong góp ý.
- Khi lập plan, tìm tham chiếu và thấy `day-run.sh` gọi `integrate.sh` và `auto-run.sh`.

## Phần tôi đã sửa / hoàn thiện
- Lần đầu chạy theo quy trình mới (CLAUDE.md §7): bật plan mode, đọc plan trước khi cho code.
- Chọn cho 3 script cũ "nghỉ hưu" (in thông báo rồi thoát) thay vì xóa hay sửa logic, vì giai đoạn dựng tính năng đã xong; các script tôi đang chạy ban đêm (role-run, audit-night) đã chặn push sẵn.
- Duyệt plan nhưng yêu cầu thêm 2 chỗ mà chính plan đã phát hiện: cho day-run.sh nghỉ hưu luôn (nó gọi 2 script cũ), và sửa CLAUDE.md:141 cho đúng script đang dùng. Các tài liệu còn nhắc test-cases.sh thì chỉ ghi lại, không sửa, để giữ đúng phạm vi.
- 2 lỗi lint có sẵn trong test Go (timelog_api_test.go:178, errors_guidance_test.go:34) để sửa ở nhánh riêng.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|

## Kiểm chứng
- `bash -n` cả 4 script: đạt. Chạy từng script: in đúng 1 dòng nghỉ hưu, thoát mã 1.
- `git diff --stat`: mỗi script +2 dòng, `CLAUDE.md` đổi 1 dòng; quyền file không đổi.
- `grep` push, gh pr, origin/main trong `feature-gate/SKILL.md`: chỉ còn 2 câu cấm (dòng 8, 95).
- `make test`: xanh (frontend 563 test).
- `make lint`: **đỏ** vì 2 lỗi golangci-lint ở `timelog_api_test.go:178` (bodyclose) và `errors_guidance_test.go:34` (errorlint). Nhánh này không đụng backend/frontend so với `release/v1`; chưa sửa vì ngoài phạm vi. Chạy riêng phần frontend (eslint, typecheck, prettier): xanh.
- Skill `code-review` mức low trên diff: không có phát hiện.
