---
title: feature kanban
date: 2026-11-21
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-04, CF-05, UC05
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Bảng Kanban kéo thả realtime (CF-04, UC05) và giới hạn WIP theo dự án (CF-05): API chuyển cột/đổi thứ tự theo luật `workflow_transition`, chống ghi đè bằng version, lịch sử chuyển cột, WebSocket theo dự án, giao diện dnd-kit, script đo KPI 1. Chế độ nhật ký tối giản (CLAUDE.md §7b).

## Prompt đã dùng
<!-- Dán NGUYÊN VĂN prompt chính (lấy từ: python3 scripts/ai-log/ai_log.py prompts --since-last-ai-commit).
     Mỗi prompt một dòng bắt đầu bằng ">". Dài quá thì rút gọn và ghi [rút gọn]. Không dán secret. -->
> Chế độ tự chạy (CLAUDE.md §7c) — không hỏi người dùng, người dùng không có mặt. [rút gọn]
> Phạm vi nhánh này: CF-04, CF-05. Claude viết bản đầu, người dùng sẽ chỉnh sửa — code dễ đọc, comment giải thích vì sao ở chỗ quan trọng (CLAUDE.md §7b). Backend: API di chuyển công việc cha giữa các cột và đổi thứ tự trong cột, áp dụng luật workflow_transition theo vai trò (dữ liệu đã có từ feature/projects); Member không đưa việc vào hoặc ra nhóm done; giới hạn WIP theo dự án (mặc định 5, chỉ đếm việc cha ở nhóm in_progress, Manager chỉnh trong cấu hình dự án) áp dụng cả khi kéo vào cột in_progress và khi nhận việc; chống ghi đè khi hai người cùng kéo (version); lưu lịch sử chuyển cột. Realtime theo skill realtime-websocket (coder/websocket) […] Frontend: bảng Kanban dnd-kit theo design-system §6 […] Viết script đo KPI 1 (độ trễ đồng bộ giữa 2 client, tối thiểu 30 lần, p95) […] [rút gọn]

## Nội dung AI tạo ra
<!-- Liệt kê theo file/phần: AI viết gì. Có thể kèm git diff --stat của commit AI. -->
- **CSDL:** migration `20261120204233_add_kanban_wip_version_history.sql` (`project.wip_limit` 1–20 mặc định 5, `task.version`, bảng `task_move_history`, dựng lại `task_view`); query sqlc `CountProjectWIP`, `ListBoardTasks`, `SetTaskPositions`, `MoveTaskColumn` (WHERE version), `InsertTaskMoveHistory`, `TransitionAllowed`, `UpdateProjectWIPLimit`.
- **Domain:** `domain/kanban.go` — `BoardRole`, `CheckMove`, `EntersWIP`, `CheckWIP`, `InsertAt`, kiểu sự kiện; lỗi nghiệp vụ mới; test bảng.
- **Application:** gói `application/kanban` (Board, Move: khóa dự án → khóa việc → version → luật → WIP → ghi → lịch sử → phát sự kiện sau commit); `task.Service` kiểm WIP khi nhận việc/đổi người nhận và phát `task.created`/`task.updated`; `project.Service.SetWIPLimit`.
- **Infrastructure:** `postgres/kanban_repo.go`, `realtime/hub.go` (phòng theo dự án, presence, bỏ client chậm).
- **Transport:** `kanban_handler.go` (`GET /projects/{id}/board/tasks`, `POST /tasks/{id}/move`, `PUT /projects/{id}/wip-limit`), `ws_handler.go` (xác thực token + thành viên trước khi nâng cấp), ánh xạ lỗi, test API + WebSocket.
- **Frontend (`features/kanban/`):** model thuần (`dropRules` mô phỏng luật server để chặn có lý do trước khi gửi, `boardState` tính vị trí thả/WIP/bộ lọc), `useMoveTask` (cập nhật lạc quan + rollback), `useBoardDrag` (kiểm luật → gửi → toast "Hoàn tác" hoặc dải lỗi), `useProjectSocket` (áp sự kiện vào cache, tự kết nối lại với backoff, presence), các component `KanbanBoard`, `KanbanColumn`, `TaskCard`, `BoardToolbar`, `WipFullDialog`, `WipLimitControl`, `Banners`; tab "Kanban" trong chi tiết dự án; test Vitest/RTL/MSW (bảng theo 3 vai trò, hook kéo thả, socket).
- **Sửa sau rà soát gate:** query `LockProjectBoard` (khóa dòng dự án và trả `manager_id`, `wip_limit` tại thời điểm khóa), kiểu `domain.LockedProject`; `kanban.Service.Move`, `task.Service.Claim/Update` kiểm quyền và WIP trên số đã khóa thay vì bản đọc trước transaction; test unit `TestMove_UsesProjectStateReadUnderLock_CF04_CF05`, ca Admin → 404; integration `postgres/kanban_integration_test.go` (WIP loại việc con, version cũ 0 dòng, vị trí 0..n-1 + lịch sử, hai lần kéo song song không vượt WIP, `LockProject` đọc giới hạn mới); cập nhật ma trận truy vết mục CF-04/CF-05.
- **Test bổ sung khi chạy gate (bảo mật/validate):** kapi `TestKanbanAPI_AllEndpointsRequireLogin_CF04_CF05` (401 cả 3 endpoint), `TestKanbanAPI_OutsiderGetsNotFound_CF04` (IDOR → 404), `TestKanbanAPI_BadPathAndBody_CF04_CF05` (UUID sai, JSON hỏng, sai kiểu, position > 10000 → 400), `TestKanbanAPI_SetWIPLimit_ForbiddenMapping_CF05`; psvc thêm `SetWIPLimit` vào ma trận vai trò `TestWriteOps_ForbiddenForNonManager_CF03`; ksvc Admin xem bảng → 404.
- **KPI 1 và tài liệu:** `scripts/kpi/kanban-sync-latency.mjs` (2 client WebSocket, đo đến lúc B nhận `task.moved`), bằng chứng `docs/testing/evidence/kpi1-kanban-sync-latency.{md,json}`; mục §4.4 và checklist CF-04/CF-05 trong `docs/testing/manual-test-guide.md`.
- **Sửa theo ui-reviewer (gate bước 4):** `model/a11y.ts` — câu thông báo kéo thả cho trình đọc màn hình bằng tiếng Việt (dnd-kit mặc định tiếng Anh) + test; nút hành động ở trạng thái rỗng (Manager "Tạo công việc", Member "Xem công việc của tôi"); tiêu đề thẻ 1 dòng + `title`, chỗ trống khi kéo cao đúng bằng thẻ, skeleton đúng kích thước, nền thanh giờ `line` → đo lại ở 1366×768: 6 thẻ trọn vẹn/cột.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 13/12/2026 `1167bd0` — **docs(ai-log): duyệt phần tự sửa 2026-11-21-02-feature-kanban**
  File: (không đổi mã)
<!-- human-edits:end -->

(Câu chữ do Claude tổng hợp từ lịch sử git ngày 2026-12-13; tôi đã đọc và duyệt.)
Tôi đã đọc và dùng nguyên bản AI tạo, không chỉnh sửa riêng.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| Thêm method `SetWIPLimit` vào interface `ProjectService` nhưng quên cập nhật fake trong test httpapi | Sửa interface mà không rà mọi chỗ cài đặt | `go vet` báo `*fakeProjects does not implement ProjectService` | Thêm `fakeProjects.SetWIPLimit` |
| Để lại test ranh giới của nhánh trước (`TestTaskAPI_NoColumnMoveEndpoint_CF04Boundary`) khẳng định không có route `/move` | Không rà test cũ mâu thuẫn với phạm vi mới | `go test` đỏ (400 thay vì 404) | Xóa test ranh giới, thay bằng test API Kanban |
| Thả thẻ xuống dưới trong cùng cột bị lệch một vị trí | Tính chỉ số chèn trên danh sách còn chứa chính thẻ đang kéo | Test `dropPosition` đỏ | Bỏ thẻ đang kéo khỏi danh sách trước khi tính, chèn sau thẻ đích khi kéo xuống |
| Thẻ đang nhấc dùng `shadow-overlay` | Không đối chiếu design-system §6 (bóng chỉ cho modal/dropdown/toast) | Rà design-system | Đổi sang `border-accent` |
| Test "Hoàn tác" chờ nút mà fixture không có luật quay lại c-2→c-1 | Quên rằng hook chỉ hứa hoàn tác khi đường quay lại hợp lệ | Test đỏ | Thêm luật quay lại vào test và test riêng trường hợp không có nút |
| Bản nháp hướng dẫn curl dùng version 1 ngay sau khi Member nhận việc | Quên rằng nhận việc cũng tăng version | Chạy thử các lệnh trong hướng dẫn trên API dev: 409 thay vì 200 | Thêm hàm `ver` đọc version hiện tại trước mỗi lần kéo, ghi rõ nhận việc trả `version` 2 |
| Gọi `defer c.CloseNow()` và `websocket.Dial` không đóng `resp.Body` | Bỏ qua giá trị lỗi trả về | `golangci-lint` (errcheck, bodyclose) | Bọc `_ =` và đóng body |
| Integration test Kanban gọi `e.projects.Board(...)` và `e.repo.db` — hai API không tồn tại (đúng là `GetBoard`, còn `TaskRepo` chỉ giữ `sqlcgen.Querier`) | Viết test theo trí nhớ, không tra gopls/định nghĩa thật | `go vet -tags=integration ./...` báo undefined | Đổi sang `GetBoard`, thêm trường `db *pgxpool.Pool` vào env test |
| Kéo thả/nhận việc kiểm WIP và Manager phụ trách trên `domain.Project` đọc TRƯỚC khi khóa dòng dự án | Khóa đúng thứ tự nhưng quên đọc lại cấu hình sau khóa | Tự rà lúc chạy feature-gate (luồng Manager đổi giới hạn song song) | Query `LockProjectBoard` trả số trên dòng đã khóa; test unit + integration |

## Kiểm chứng
<!-- Lệnh đã chạy và kết quả thật: make lint, make test, test nào, kiểm thử tay luồng nào. -->
- Backend: `go vet ./...`, `go vet -tags=integration ./...`, `golangci-lint run ./...` (0 issues), `go test ./...` xanh.
- Frontend: `tsc -b --noEmit`, `eslint src`, `prettier --check`, `vitest run` (22 file, 220 test) xanh; `make lint`, `make test` xanh.
- KPI 1: 40 lượt trên localhost, p95 = 10 ms (≤ 2000 ms) — ĐẠT. Toàn bộ lệnh curl §4.4 chạy thử trên API dev, kết quả khớp mong đợi; 3 câu SQL chạy được.
- Integration chạy cục bộ trên PostgreSQL Homebrew qua `TEST_DATABASE_URL` (schema tạm, DB riêng `worktrack_it_kanban`): `go test -tags=integration ./internal/infrastructure/postgres/` xanh, gồm 5 ca `TestKanbanRepo_*`.
