---
title: activity log khoa tai khoan
date: 2026-12-12
tool: Claude Code
model: claude-opus-5-5
surface: terminal
type: code
scope: CF-01, YCPCN-15
---
<!-- type: code | test | docs | design | review | debug | research
     surface: terminal | vscode | claude.ai | claude-design | khác
     Thêm dòng "commit: none" ở phần đầu nếu việc này không tạo commit (vd. thiết kế, soạn báo cáo ngoài repo). -->

## Mục tiêu
Thêm nhật ký thao tác `activity_log` (YCPCN-15) theo quyết định người dùng chốt ngày 2026-12-12 trong `docs/decisions.md`. Mọi thao tác ghi dữ liệu chính đều để lại log. Log ghi trong cùng transaction và không cho sửa/xóa. Thêm API chỉ đọc để xem log theo dự án. Bổ sung chức năng khóa/mở tài khoản (CF-01): CSDL đã có trạng thái `disabled` nhưng app chưa có thao tác này.

## Prompt đã dùng
> Tiếp tục activity_log đang dở (git status --short). KHÔNG sửa migration 20261212050957_activity_log.sql. … 1. Gắn activity.Logger (cùng transaction, tầng application) cho: nghiệm thu (approve/reject), Log time (tạo, sửa, xóa), bình luận (tạo, sửa, xóa), thành viên dự án (add_member, remove_member), cột Kanban và luật chuyển (tạo, sửa, xóa, reorder), dự án (tạo, sửa, đổi trạng thái, đổi WIP), tài khoản (tạo, lock/unlock, đổi vai trò). 2. Log chuyển cột: detail ghi tên cột cũ -> mới thay cho id. 3. Thêm GET chỉ đọc log theo dự án cho Manager phụ trách và CEO (theo authz hiện có), có phân trang. … [rút gọn]

> Không viết hàm mới. Khóa/mở đã có sẵn qua trường Status trong UpdateUser (account/ports.go). Trong UpdateUser: khi status đổi sang disabled thì ghi ActionLock ("khóa tài khoản"), khi từ disabled về active thì ghi ActionUnlock ("mở khóa tài khoản") … [rút gọn]

> Tôi quyết định thêm chức năng khóa/mở tài khoản (CSDL đã có status disabled và đăng nhập đã chặn disabled, chỉ thiếu thao tác). … - Query mới SetUserStatus trong db/queries/app_user.sql (chỉ chuyển active <-> disabled), chạy make sqlc. - account.Service thêm LockUser và UnlockUser, chạy trong transaction: đổi status, khi khóa thì thu hồi toàn bộ refresh token của người đó (để họ bị đăng xuất ngay), ghi activity log ActionLock/ActionUnlock. - Luật: chỉ Admin được làm; không được tự khóa chính mình; không được khóa Admin cuối cùng còn active; tài khoản pending không khóa/mở được. - Endpoint POST /users/{id}/lock và /users/{id}/unlock … [rút gọn]

> 1. Tôi quyết định CEO được khóa/mở tài khoản như Admin (giữ đúng quyết định B2): cho CEO quyền LockUsers trong authz.go, trả test TestCan_CEOInheritsAdmin_CF01_B2 về như cũ, API test CEO lock/unlock mong đợi 204. 2. Thêm GET chỉ đọc activity log theo dự án cho Manager phụ trách và CEO … [rút gọn]

> Frontend, trang quản lý tài khoản: thêm nút Khóa/Mở khóa cho từng tài khoản (Admin và CEO thấy; ẩn với chính mình và tài khoản pending), có hộp xác nhận, hiện lỗi USER_CANNOT_LOCK_SELF / USER_LAST_ACTIVE_ADMIN bằng câu tiếng Việt. Gọi POST /users/{id}/lock và /unlock. … [rút gọn]

## Nội dung AI tạo ra
Entry này viết dựa trên `git diff --stat` và tên test, không đọc lại code (54 file sửa, khoảng +1035/−76 dòng, cùng các file mới).

**CSDL**
- `backend/db/migrations/20261212050957_activity_log.sql` (mới) tạo bảng `activity_log` với các cột: actor, action, entity_type, entity_id, project_id, detail, created_at.
  - Có CHECK cho danh sách action/entity_type và 3 index.
  - Trigger `fn_activity_log_append_only` chặn UPDATE/DELETE/TRUNCATE. Ngoại lệ duy nhất là FK `ON DELETE SET NULL` khi xóa dự án.
- `backend/db/queries/activity_log.sql` (mới). `app_user.sql` thêm `SetUserStatus` và truy vấn đếm Admin đang active. `refresh_token.sql` thêm truy vấn thu hồi toàn bộ token của một người. `task.sql` có thêm truy vấn.
- `sqlcgen/` được sinh lại bằng `make sqlc`, không sửa tay.

**Ghi log (tầng application, cùng transaction)**
- `application/activity/` (mới): port `Logger`, hằng số Action/EntityType và service đọc log.
- Gắn log cho các thao tác sau:
  - công việc: `task/activity.go`, `task/service.go`;
  - việc con: `subtask`;
  - chuyển cột Kanban: detail ghi tên cột cũ → mới;
  - nghiệm thu approve/reject: `kanban/review.go`;
  - Log time: tạo/sửa/xóa;
  - bình luận: tạo/sửa/xóa;
  - nhãn;
  - dự án: tạo/sửa/đổi WIP;
  - thành viên dự án: thêm/bớt;
  - cấu hình bảng: cột và luật chuyển;
  - tài khoản: tạo, đổi vai trò, khóa/mở.
- Thao tác lỗi thì không để lại log.
- **Chưa ghi log:** xóa việc cha (chưa có chức năng này) và đổi thứ tự trong cùng cột.

**API xem log**
- `transport/httpapi/activity_handler.go` (mới): `GET /api/v1/projects/{projectID}/activity` chỉ đọc, có phân trang. Quyền dành cho Manager phụ trách và CEO, theo authz hiện có.

**Khóa/mở tài khoản**
- `account/service.go` thêm `LockUser`/`UnlockUser`, chạy trong transaction:
  - đổi trạng thái;
  - khi khóa thì thu hồi toàn bộ refresh token;
  - ghi log `lock`/`unlock`.
- Luật:
  - không tự khóa chính mình;
  - không khóa Admin active cuối cùng;
  - tài khoản pending không khóa/mở được.
- `authz.go` cho quyền `LockUsers` theo B2: Admin và CEO đều có.
- Lỗi mới nằm trong `domain/errors.go` và `httpapi/errors.go`.
- Endpoint `POST /users/{userID}/lock` và `/unlock` nằm trong `router.go` và `user_handler.go`. Repo được cài trong `user_repo.go`.
- Frontend:
  - `LockUserDialog.tsx` (mới): hộp xác nhận;
  - nút Khóa/Mở khóa trong `UsersPanel.tsx`, ẩn với chính mình và tài khoản pending;
  - `adminApi.ts`, `queries.ts`;
  - câu lỗi tiếng Việt trong `messages.ts`.

**Test**
- `account/lock_test.go`: `TestLockUser_RevokesTokensAndLogs_CF01`, `TestUnlockUser_ActivatesAndLogs_CF01`, `TestLockUser_Rules_CF01`. Thêm `TestAccountWrites_LogActivity_YCPCN15`.
- `TestActivityLog_Tasks_YCPCN15`, `TestActivityLog_TaskErrorWritesNothing_YCPCN15`.
- `TestActivityLog_Subtask_YCPCN15`, `TestActivityLog_SubtaskErrorWritesNothing_YCPCN15`.
- `TestActivityLog_Move_YCPCN15`, `TestActivityLog_MoveErrorWritesNothing_YCPCN15`, `TestActivityLog_Review_YCPCN15`.
- `TestActivityLog_TimeLog_YCPCN15`, `TestActivityLog_Comment_YCPCN15`, `TestActivityLog_Labels`.
- `TestActivity_ProjectCreateUpdateWIP`, `TestActivity_ProjectMembers`, `TestActivity_BoardConfig`, `TestActivity_ProjectCreateRollback`.
- Integration: `TestActivityLog_AppendOnly`.
- API:
  - `TestProjectActivity_OK_Paging_YCPCN15`, `TestProjectActivity_Errors_YCPCN15`, `TestProjectActivity_ReadOnly_YCPCN15`;
  - `TestUsersLockEndpoints_AdminAndCEO_CF01_B2`, `TestMe_AccountDisabledAfterLogin_Returns401_CF01`.
- Frontend: `LockUserDialog.test.tsx`.

**Sửa giao diện theo ui-reviewer (gate lại 12/12)**
- `LockUserDialog`: có icon mức độ (`Lock` màu `text-bad` khi khóa, `LockOpen` khi mở khóa).
- `messages.ts`: thêm `lockErrors.FORBIDDEN` (khóa vai trò không thấp hơn mình). Cập nhật `noLabels`: Manager phụ trách tạo nhãn ở tab Nhãn của dự án.
- `UsersPanel`: các nút Sửa / Kỹ năng / Gửi lại / Khóa / Mở khóa có `aria-label` kèm họ tên. Test RTL tìm nút theo tên mới.
- `TaskFormDialog`: tiêu đề nhóm dùng `text-sm` (token) thay `text-xs`.

**Sửa N1/N2 theo go-reviewer (gate 12/12)**
- Prompt: "Sửa N1 và N2 … N1: truy vấn GetUserStatus trong middleware lấy thêm role_code (cùng 1 truy vấn); authz dùng vai trò đọc từ CSDL thay cho vai trò trong JWT … N2: integration test: sau khi khóa, refresh token bị từ chối và đăng nhập bị 403 AUTH_ACCOUNT_DISABLED." [rút gọn]
- N1: `GetUserStatus` JOIN `role`, trả `status` và `role_code` trong một truy vấn (`make sqlc`). `UserRepo.GetAuthState` thay `GetStatus`. Middleware và `ws_handler` dùng `refreshPrincipal`: ghi đè `p.Role` bằng vai trò trong CSDL, nên Admin bị hạ vai trò mất quyền ngay, không phải chờ access token hết hạn.
- Test: `TestRequireAuth_RoleFromDBOverridesJWT_CF01` (API), `TestRoleChange_OldTokenLosesAdmin_CF01` (integration: hạ Admin xuống Member, token cũ gọi `GET /users` → 403).
- N2: `auth_session_integration_test.go` dựng router thật trên Postgres thật. `TestAccountLock_RefreshAndLoginRejected_CF01`: sau khi khóa, refresh trả 401, đăng nhập trả 403 `AUTH_ACCOUNT_DISABLED`.

## Phần tôi đã sửa / hoàn thiện
**Các lần tự sửa (tự ghi từ commit Human-Edit):**
<!-- human-edits:start -->
- 12/12/2026 `f25da8e` — **docs(ai-log): duyệt nhật ký thao tác và khóa tài khoản**
  File: docs/decisions.md · 1 file changed, 1 insertion(+), 1 deletion(-)
- 12/12/2026 `1679d87` — **docs(decisions): luật khóa tài khoản theo cấp**
  File: docs/decisions.md · 1 file changed, 1 insertion(+)
- 12/12/2026 `bea562d` — **docs(decisions): khóa tài khoản có hiệu lực ngay**
  File: docs/decisions.md · 1 file changed, 1 insertion(+)
<!-- human-edits:end -->

(Câu chữ do Claude soạn theo quyết định tôi chốt ngày 2026-12-12; tôi đã đọc và duyệt.) Tôi quyết định mọi thao tác chính phải có log, ghi cùng giao dịch và không cho sửa/xóa log; tôi yêu cầu bổ sung log nghiệm thu, ghi tên cột khi chuyển cột; tôi phát hiện app thiếu chức năng khóa/mở tài khoản dù CSDL đã có trạng thái disabled nên yêu cầu bổ sung, và chốt CEO được khóa/mở như Admin theo quyết định B2.
<!-- Người dùng tự viết: đã đọc gì, sửa gì, quyết định gì khác với AI, vì sao.
     Bằng chứng khách quan: sau commit Human-Edit, chạy  ai_log.py human-diff <file này>  -->

## Lỗi / ảo giác của AI
| Mô tả | Nguyên nhân | Cách phát hiện | Cách sửa |
|---|---|---|---|
| AI bỏ quyền khóa/mở tài khoản của CEO và sửa test `TestCan_CEOInheritsAdmin_CF01_B2` cho khớp code, trái với quyết định B2 (CEO thừa hưởng quyền Admin) | Làm theo câu "chỉ Admin được làm" trong prompt mà không đối chiếu quyết định B2 đã chốt | Người dùng đọc báo cáo, thấy test B2 bị đổi | Người dùng chốt CEO được khóa/mở như Admin. AI trả test về như cũ, cho CEO quyền `LockUsers`, API test CEO mong đợi 204 |
| Admin khóa/mở được tài khoản CEO và Admin khác (vượt quyền) | `LockUser`/`UnlockUser` chỉ kiểm quyền `LockUsers` của người gọi, không kiểm vai trò tài khoản đích | Rà soát bảo mật tự động | Người dùng chốt luật chỉ khóa vai trò thấp hơn. AI thêm `requireLockableRole` sau `GetByID` trong `LockUser`/`UnlockUser`: CEO khóa mọi vai trò, Admin chỉ khóa Manager/Member, còn lại 403. Vẫn giữ luật không tự khóa và không khóa Admin active cuối cùng. Frontend ẩn nút theo `canLockRole`. Thêm test `TestLockUser_TargetRole_CF01` và `lockRules.test.ts` |
| Khóa tài khoản đích (`GetByIDForUpdate`) trước rồi mới đếm Admin active `FOR UPDATE`: hai người khóa đồng thời hai Admin bị deadlock (SQLSTATE 40P01) | Hai giao dịch lấy khóa dòng theo thứ tự khác nhau: mỗi bên giữ dòng Admin đích của mình rồi chờ dòng của bên kia | Test tích hợp `TestAccountLock_ConcurrentLastAdmins_CF01` (CSDL thật, 2 CEO khóa 2 Admin cùng lúc) | Thêm `lockTarget`: khóa tập Admin active trước (theo id), rồi mới khóa dòng đích; `UpdateUser`/`LockUser` dùng chung. Mỗi vòng test còn đúng 1 thành công, 1 `ErrLastActiveAdmin` |

## Kiểm chứng
Đã chạy lại ngày 2026-12-12, trước khi commit; tất cả đều xanh:
- `make lint`: golangci-lint `0 issues`; eslint, `tsc -b --noEmit` và prettier `--check` không báo lỗi.
- `make test`: mọi gói Go `ok`, không có FAIL; Vitest 38 file, 408/408 test đạt.
- `make test-integration` (`go test -tags=integration ./...`): mọi gói `ok`, gồm `infrastructure/postgres` (có `TestActivityLog_AppendOnly`).
- Sau khi sửa N1/N2 (12/12): `make lint` 0 issues; `make test` Go `ok`, Vitest 39 file, 412/412 test đạt; `make test-integration` mọi gói `ok`. Đã chạy riêng (`-count=1 -v`) 3 test `TestAccountLock_RefreshAndLoginRejected_CF01`, `TestRoleChange_OldTokenLosesAdmin_CF01`, `TestAccountLock_TakesEffectImmediately_CF01`: đều PASS.
