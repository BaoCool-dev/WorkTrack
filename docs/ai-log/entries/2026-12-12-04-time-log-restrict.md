---
title: time log restrict
date: 2026-12-12
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-07, CF-08
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Sửa lỗi A8 theo quyết định chốt ngày 2026-12-12 trong `docs/decisions.md`: khóa ngoại `time_log.task_id` đổi từ ON DELETE CASCADE sang RESTRICT để xóa việc không làm mất giờ đã log (CF-07, CF-08). Xóa việc con đã có giờ log trả lỗi 409 rõ ràng thay vì 500.

## Prompt đã dùng
> Làm theo quyết định tôi đã chốt ngày 2026-12-12 trong docs/decisions.md (time_log.task_id đổi CASCADE sang RESTRICT, lỗi A8). Đọc CLAUDE.md: chỉ thêm migration mới, không sửa migration đã commit, không sửa tay sqlc. … 1. Migration mới: đổi fk_time_log_task từ ON DELETE CASCADE sang RESTRICT. Migration không được UPDATE/INSERT/DELETE dữ liệu. 2. Code: luồng xóa việc con (và mọi luồng xóa task nếu có) phải kiểm tra trước; việc đã có time_log thì trả lỗi domain rõ ràng (409, mã lỗi riêng, thêm vào bảng ánh xạ lỗi), không để lỗi FK thành 500. … 3. Kiểm tra seed và script dọn dữ liệu … 4. Test tích hợp … 5. DỪNG, CHƯA COMMIT … 6. Sau khi tôi duyệt: make migrate-up; tạo entry nhật ký AI và COMMIT … [rút gọn]

> Tiếp tục Prompt 3 (time_log CASCADE -> RESTRICT) đang dở trên nhánh feature/csdl-chuan-hoa. … 1. Kiểm tra nhanh migration … 2. Chạy make lint, make test, make test-integration (có tail). … 3. DỪNG, CHƯA COMMIT … 4. Sau khi tôi duyệt: make migrate-up; tạo entry nhật ký AI và COMMIT … [rút gọn]

> duyệt

## Nội dung AI tạo ra
- `backend/db/migrations/20261211205650_time_log_task_restrict.sql` (mới): xóa và tạo lại `fk_time_log_task` với ON DELETE RESTRICT; Down trả về CASCADE. Không đổi dữ liệu.
- `backend/db/queries/subtask.sql`: truy vấn `HasTimeLogs`; `sqlcgen/querier.go`, `sqlcgen/subtask.sql.go` sinh lại bằng `make sqlc`.
- `backend/internal/domain/errors.go`: lỗi `ErrTaskHasTimeLogs`.
- `backend/internal/application/subtask/ports.go`, `service.go`: `Delete` khóa việc con (FOR UPDATE) rồi kiểm tra `HasTimeLogs`, có giờ thì trả `ErrTaskHasTimeLogs`; `service_test.go` thêm ca kiểm thử.
- `backend/internal/infrastructure/postgres/collab_repo.go`: cài `HasTimeLogs`; lỗi vi phạm FK khi xóa ánh xạ về lỗi domain (lưới an toàn nếu có ghi giờ chen giữa).
- `backend/internal/transport/httpapi/errors.go`: 409 `TASK_HAS_TIME_LOGS`, câu "Việc này đã có giờ log nên không thể xóa, để giữ dữ liệu bảng công"; `collab_api_test.go` thêm ca API.
- `backend/internal/infrastructure/postgres/subtask_timelog_restrict_integration_test.go` (mới): `TestSubtaskDelete_TimeLogRestrict_A8`, 4 ca — xóa con có giờ bị chặn và giờ còn nguyên; xóa con không có giờ vẫn được; FK chặn xóa trực tiếp bằng SQL.
- Frontend không đổi: `SubtasksSection.tsx` đã hiện `ApiError.message` ngay dưới dòng việc con qua `FormAlert`.
- Rà `scripts/seed-demo.sql`: đã xóa `time_log` trước `task` nên không cần sửa thứ tự.
- Lưu ý hành vi: RESTRICT cũng chặn xóa dự án hoặc việc cha nếu việc con/cháu đã có giờ log (hiện chưa có luồng xóa đó trong ứng dụng); chỉ xóa việc con có kiểm tra trước với thông báo thân thiện.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 12/12/2026 `83a53fe` — **docs(ai-log): duyệt sửa lỗi A8 time_log RESTRICT**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude soạn theo quyết định tôi chốt ngày 2026-12-12 trong docs/decisions.md; tôi đã đọc và duyệt.) Tôi quyết định sửa lỗi A8: xóa việc đã có giờ log phải bị chặn, không để mất dữ liệu bảng công.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Không có lỗi đáng kể trong lần này | — | Chạy lint, test, test tích hợp | — |

## Kiểm chứng
- `make lint`: xanh (golangci-lint 0 issues; eslint, tsc, prettier đạt).
- `make test`: xanh (Go ok; Vitest 36 file, 388 test đạt).
- `make test-integration`: xanh, gồm 4 ca của `TestSubtaskDelete_TimeLogRestrict_A8`.
- `make migrate-up` (sau khi người dùng duyệt): OK, CSDL dev ở phiên bản 20261211205650.
