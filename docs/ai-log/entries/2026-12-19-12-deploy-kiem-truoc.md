---
title: Kiểm cấu hình Gemini trước khi deploy, sao lưu hỏng thì dừng
date: 2026-12-19
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-12, M33, M35
---
## Mục tiêu
Hai lỗi rà soát chốt backend. VANHANH-1: production bắt buộc có key Gemini và đúng tên mô hình nhưng `deploy.sh` không kiểm, thiếu là cả hệ thống ngừng sau khi deploy. VANHANH-3: sao lưu hỏng vẫn chạy migration.

## Prompt đã dùng
> Tiếp tục sửa lỗi chốt backend [rút gọn] Anh ĐÃ DUYỆT plan VANHANH-1 + VANHANH-3, làm trên nhánh fix/deploy-kiem-truoc từ release/v1:
> - deploy/deploy.sh: lệnh up kiểm GEMINI_API_KEY (bắt buộc) và GEMINI_MODEL (trống hoặc thuộc domain.AIModels) TRƯỚC khi build; rollback/backup/logs/psql/admin không đòi key. Lệnh backup ghi file tạm, thành công mới đổi tên.
> - .github/workflows/deploy.yml:46 bỏ "|| true" để sao lưu hỏng thì dừng, không migrate.
> - deploy/env.production.example, docs/deploy.md: ghi GEMINI_API_KEY bắt buộc, tên mô hình hợp lệ, 2 dòng bảng sự cố.
> - Test viết trước (đỏ rồi mới sửa), file backend/cmd/api/deploy_script_test.go, chạy deploy.sh với docker/curl/git giả [rút gọn]
> Ngoài phạm vi: VANHANH-2, VANHANH-4..8. Không sửa .env* (anh tự sửa .env.example). [rút gọn]

## Nội dung AI tạo ra
**Kế hoạch đã duyệt:** như prompt trên; không đổi API, CSDL hay quyền.

- `deploy/deploy.sh`: hàm `check_gemini` chỉ gọi ở lệnh `up`, trước lần gọi docker đầu tiên; `backup` ghi `.tmp` rồi mới đổi tên, hỏng thì xóa file tạm và thoát mã lỗi.
- `.github/workflows/deploy.yml`: bỏ `|| true` sau lệnh sao lưu.
- `deploy/env.production.example`, `docs/deploy.md`: key bắt buộc, tên mô hình hợp lệ, 2 dòng bảng sự cố.
- `backend/cmd/api/deploy_script_test.go`: `UpStopsOnInvalidGeminiConfig`, `ModelListMatchesDomain`, `ValidConfigStillDeploys` (kèm 5 lệnh không cần key), `BackupFailure`.
- `.env.example` đi cùng commit nhưng không do AI sửa.

## Phần tôi đã sửa / hoàn thiện
Các quyết định tôi đã chốt với Claude (ghi theo yêu cầu của tôi):
- Duyệt kiểm khóa và tên mô hình Gemini trước khi build, sao lưu hỏng thì dừng, không migrate.
- Để VANHANH-2 và VANHANH-4 đến VANHANH-8 ngoài phạm vi.
- Tôi tự sửa file cấu hình mẫu `.env.example`, không giao cho Claude.
- Ngoài file đó, tôi không tự sửa tay dòng code nào. Khi có lỗi, tôi nêu ý tưởng để Claude sửa và chạy lại, đọc kết quả test thấy ổn mới chốt. Tôi đã đọc hết diff.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| File mẫu production vẫn ghi "trống → adapter giả lập" trong khi backend đã từ chối khởi động khi thiếu key | Khi thêm luật bắt buộc key ở `config.go` không rà script và tài liệu deploy | Rà soát chốt backend, test đỏ | Kiểm trong `deploy.sh`, sửa file mẫu và tài liệu |
| Test mới viết không qua lint (gosec, noctx) | Dùng `exec.Command` và quyền thư mục 0755, chưa theo cấu hình lint của repo | `make lint` đỏ 2 lần | `exec.CommandContext(t.Context(), …)`, quyền 0750, `nolint:gosec` có lý do cho tham số do test đặt |

## Kiểm chứng
- Trước khi sửa: `UpStopsOnInvalidGeminiConfig` (5 ca), `ModelListMatchesDomain`, `BackupFailure` (2/3 ca) ĐỎ; `ValidConfigStillDeploys` xanh sẵn (test chống hồi quy).
- Sau khi sửa: `go vet ./...`, `go test ./...`, `go test -race ./cmd/api`, `bash -n deploy/deploy.sh`, `make lint`, Vitest (591 test) xanh.
- Skill `code-review` (mức low): không có góp ý quan trọng.
- Chưa chạy trên VPS thật, chưa chạy workflow Deploy, chưa chạy test tích hợp (không đụng CSDL).
