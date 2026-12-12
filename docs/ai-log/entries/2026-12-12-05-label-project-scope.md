---
title: label project scope
date: 2026-12-12
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-06
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Thêm nhãn riêng theo dự án theo quyết định chốt ngày 2026-12-12 trong `docs/decisions.md` (CF-06). Nhãn chung (`project_id` NULL) vẫn do Admin/CEO quản lý. Nhãn riêng do Manager phụ trách dự án quản lý. Công việc chỉ được gắn nhãn chung hoặc nhãn của chính dự án mình.

## Prompt đã dùng
> Prompt 4: làm theo quyết định tôi đã chốt ngày 2026-12-12 trong docs/decisions.md (nhãn riêng theo dự án). … chỉ thêm migration mới, không sửa migration đã commit, không sửa tay sqlc … KHÔNG đọc nguyên file lớn … CHƯA làm frontend … DỪNG, CHƯA COMMIT … 6. Sau khi tôi duyệt: make migrate-up; tạo entry nhật ký AI và COMMIT phần bạn làm kèm trailer AI-Assisted và AI-Log … [rút gọn]

> Tiếp tục Prompt 4 (nhãn theo dự án) đang dở trên nhánh feature/csdl-chuan-hoa, xem bằng git status và git diff --stat (không in toàn bộ diff). Làm tiếp từ bước còn thiếu theo Prompt 4 trong lịch sử, giữ quy tắc: không đọc file lớn, test chạy kèm "| tail -40", DỪNG trước khi commit để tôi duyệt.

> duyệt

## Nội dung AI tạo ra
- `backend/db/migrations/20261212041134_label_project_scope.sql` (mới) gồm:
  - cột `label.project_id` (FK `fk_label_project`, ON DELETE CASCADE);
  - thay `uq_label_name` bằng `uq_label_scope_name`, duy nhất theo (phạm vi, `lower(name)`);
  - index `ix_label_project`;
  - trigger `fn_task_label_same_project`, gắn nhãn khác dự án thì báo `ck_task_label_same_project`.

  Migration không đổi dữ liệu: nhãn cũ thành nhãn chung.
- `backend/db/queries/label.sql`: thêm các truy vấn nhãn theo dự án (liệt kê nhãn riêng + chung, tạo, sửa, xóa trong phạm vi dự án). `sqlcgen/label.sql.go`, `models.go`, `querier.go` được sinh lại bằng `make sqlc`.
- `backend/internal/domain/`: `Label.ProjectID`, `IsShared()`, lỗi `ErrLabelOtherProject`.
- `backend/internal/application/label/service.go`: thêm port `Projects` và `ListForProject`, `CreateForProject`, `UpdateForProject`, `DeleteForProject`. Quyền quản lý nhãn riêng dùng `authz.RequireProjectManager`; Admin/CEO không quản lý nhãn riêng. `label_test.go` thêm các ca phân quyền và chuẩn hóa tên.
- `backend/internal/infrastructure/postgres/task_repo.go`: cài các hàm store nhãn theo dự án. Lỗi trigger được ánh xạ về `ErrLabelOtherProject`.
- `backend/internal/transport/httpapi/`:
  - các endpoint GET/POST `/api/v1/projects/{projectID}/labels` và PATCH/DELETE `/api/v1/projects/{projectID}/labels/{labelID}`;
  - lỗi 422 `LABEL_OTHER_PROJECT`;
  - ca kiểm thử API trong `task_api_test.go`.
- `backend/cmd/api/main.go`: truyền project service vào `label.NewService`.
- `backend/internal/infrastructure/postgres/label_project_scope_integration_test.go` (mới): `TestLabelProjectScope_Integration_CF06` kiểm tra các ý sau:
  - trùng tên theo phạm vi;
  - chặn gắn nhãn khác dự án;
  - nhãn riêng bị xóa theo dự án.
- Frontend chưa làm theo yêu cầu.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 12/12/2026 `5ef86ab` — **docs(ai-log): duyệt nhãn riêng theo dự án**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude soạn theo quyết định tôi chốt ngày 2026-12-12 trong docs/decisions.md; tôi đã đọc và duyệt.) Tôi quyết định thêm nhãn riêng theo dự án dù AI đề xuất chỉ ghi khác biệt vào quyển, vì thiết kế được phép điều chỉnh khi xây dựng.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Đổi chữ ký `label.NewService` (thêm port `Projects`) nhưng chưa sửa các chỗ gọi, nên build hỏng | Quên rà mọi chỗ gọi constructor | `make lint` hoặc build báo lỗi số tham số | Sửa `main.go` và các test gọi `NewService` |
| Tham số nullable trong truy vấn sqlc sinh kiểu không như mong muốn | Thiếu ép kiểu cho tham số `project_id` | `make sqlc` hoặc lỗi biên dịch | Dùng `@project_id::uuid` trong `label.sql` |
| Lệnh shell có glob không đặt trong dấu nháy bị zsh báo lỗi | zsh mở rộng glob trước khi chạy lệnh | Lệnh lỗi "no matches found" | Đặt glob trong dấu nháy |

## Kiểm chứng
- `make lint`: xanh (golangci-lint 0 issues).
- `make test`: xanh (Go ok; Vitest 36 file, 388 test đạt).
- `make test-integration`: xanh (gói postgres 41.2s), gồm `TestLabelProjectScope_Integration_CF06`.
- `make migrate-up` (sau khi người dùng duyệt): OK `20261212041134_label_project_scope.sql`; CSDL dev ở phiên bản 20261212041134.
