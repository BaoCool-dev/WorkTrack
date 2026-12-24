---
title: thống nhất câu lỗi server với giao diện
date: 2026-12-24
tool: Claude Code
model: claude-opus-5-6
surface: terminal
type: code
scope: CF-01, CF-03, CF-04, CF-06, CF-07, CF-08, CF-09
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Câu lỗi và email server trả ra gọi vai trò, nhóm cột đúng như giao diện (`messages.ts`). Chỉ đổi chữ hiển thị, giữ nguyên mã lỗi, mã HTTP, vai trò trong code, JSON, JWT, CSDL.

## Prompt đã dùng
> BỔ SUNG, đã duyệt, làm trước bước chạy lại script. Tôi mở backend CHỈ để đổi câu chữ thông báo lỗi. Trên nhánh fix/gop-y-giao-dien, không push.
> 1. Liệt kê mọi câu mà server trả cho người dùng (thông báo lỗi, email, thông báo trong app) còn chữ "Manager", "Admin", "Member", "Cần làm" hoặc tên cột, tên vai trò khác với giao diện.
> 2. Đổi cho khớp đúng cách gọi trong frontend/src/shared/lib/messages.ts. Tên cột do người dùng tự đặt thì không ghi cứng, gọi theo nhóm cột như giao diện.
> 3. CHỈ đổi chữ hiển thị. Giữ nguyên mã lỗi, mã HTTP, tên vai trò trong code, JSON, JWT và CSDL. Kiểm xem frontend có chỗ nào so sánh theo nguyên văn câu lỗi không, có thì báo trước khi đổi.
> 4. Sửa các test đang so đúng câu chữ và tài liệu API nếu có ghi câu đó. Không nới lỏng test.
> 5. Commit riêng kèm nhật ký AI, mục "Phần tôi đã sửa" ghi: "Tôi yêu cầu thống nhất cách gọi vai trò và cột trong thông báo lỗi. Phần code do AI viết."
> 6. Chạy bash ~/Downloads/test-toan-bo.sh trên commit cuối. In bảng câu cũ và câu mới, kết quả script, git status -sb, git log --oneline -5.

## Nội dung AI tạo ra
- `httpapi/errors.go`: đổi chữ ở 14 câu lỗi và câu hướng dẫn chung của lỗi 403 (`forbiddenHint`).
- `email/smtp.go`: câu cuối thư đặt lại mật khẩu viết "Quản trị viên" như tên vai trò trên giao diện.
- Test: `errors_forbidden_test.go`, `errors_guidance_test.go`, `smtp_test.go`, `Review.test.tsx` so đúng câu mới; thêm `TestErrorMessages_UseUIWording_CF01_CF04` chặn các chữ cũ quay lại.
- Tài liệu có trích câu cũ: `docs/testing/manual-test-guide.md`, `docs/review/kiem-tra/tra-loi-nhan-xet-gv.md`.

## Phần tôi đã sửa / hoàn thiện
Tôi yêu cầu thống nhất cách gọi vai trò và cột trong thông báo lỗi. Phần code do AI viết.

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Đổi câu trong email nhưng sót test đang so đúng câu đó | Lúc tìm câu cũ chỉ tìm "liên hệ quản trị viên", không tìm "báo quản trị viên" | `TestSMTPMailer_SendPasswordReset_CF01` đỏ | Sửa test theo câu mới, vẫn so đúng nguyên câu |

## Kiểm chứng
- Sửa test trước: 4 test câu chữ đỏ với câu cũ, xanh sau khi đổi.
- `make lint` và `make test` xanh (frontend 739 test).
- Tìm trong `frontend/src`: không có chỗ nào so nguyên văn câu lỗi, giao diện rẽ nhánh theo `code`.
- Skill `code-review` (mức low) trên diff: không có lỗi nào.
