# Ma trận truy vết — yêu cầu → test

> Cập nhật theo từng nhánh tính năng (feature-gate §5).
> `docs/requirements/` chưa có `commitment.md` / `use-cases.md` → tạm truy vết theo mã CF và các quy tắc
> mục B của `docs/decisions.md`. Khi có UC/YCCN chính thức, bổ sung cột mã UC, không đánh số lại.
>
> Viết tắt file test:
> - **api** = `backend/internal/transport/httpapi/auth_api_test.go`
> - **auth** = `backend/internal/application/auth/service_test.go`
> - **acc** = `backend/internal/application/account/service_test.go`
> - **authz** = `backend/internal/application/authz/authz_test.go`
> - **dom** = `backend/internal/domain/user_test.go`, `page_test.go`
> - **sec** = `backend/internal/infrastructure/security/security_test.go`
> - **tok** = `backend/internal/application/securetoken/securetoken_test.go`
> - **mail** = `backend/internal/infrastructure/email/smtp_test.go`
> - **rl** = `backend/internal/transport/httpapi/ratelimit_test.go`
> - **repo** = `backend/internal/infrastructure/postgres/repo_integration_test.go` (tag `integration`)
> - **seed** = `backend/cmd/seed/main_test.go`
> - **app** = `frontend/src/app/app.test.tsx`
> - **sess** = `frontend/src/features/auth/model/session.test.ts`
> - **sch** = `frontend/src/features/auth/model/schemas.test.ts`
> - **acs** = `frontend/src/features/auth/model/access.test.ts`
> - **http** = `frontend/src/shared/api/http.test.ts`

## CF-01 — Đăng nhập, kích hoạt tài khoản, phân quyền 4 vai trò (nhánh `feature/auth`)

| # | Tiêu chí | Loại ca | Test | Mã TC |
|---|---|---|---|---|
| 1 | Đăng nhập đúng → access token + cookie refresh `HttpOnly; Secure; SameSite` | dương | api `TestLogin_Valid_ReturnsTokenAndSecureCookie_CF01`; auth `TestLogin_Success_CF01`; app "đúng → về trang next và sidebar theo vai trò" | TC_AUTH_001 |
| 2 | Sai mật khẩu / email không tồn tại → lỗi chung, không lộ email có tồn tại | âm | auth `TestLogin_UnknownEmail_GenericError_CF01`; api `TestLogin_Errors_MapToHTTP_CF01`; app "sai mật khẩu → hiện thông báo của máy chủ" | TC_AUTH_002 |
| 3 | Tài khoản chờ kích hoạt / bị khóa không đăng nhập được | âm | auth `TestLogin_PendingOrDisabled_CF01`; dom `TestUserCanLogin_Status_CF01` | — |
| 4 | B8: 5 lần sai liên tiếp → khóa 15 phút (423); đếm nguyên tử khi song song | âm/biên | auth `TestLogin_WrongPassword_FiveTimesLocks_CF01_B8`, `TestLogin_LockedByConcurrentRequest_ReturnsLocked_CF01_B8`; dom `TestUserIsLocked_CF01_B8`; repo `TestUserRepo_RegisterLoginFailure_Concurrent_CF01_B8` | TC_AUTH_003 |
| 5 | B8: đăng nhập đúng xóa bộ đếm sai | dương | auth `TestLogin_SuccessResetsFailureCount_CF01_B8` | — |
| 6 | Giới hạn tần suất đăng nhập → 429 + `Retry-After` | âm | api `TestLogin_TooManyRequests_Returns429WithRetryAfter_CF01`; rl `TestRateLimiter_RefillsOverTime_CF01` | TC_AUTH_003 |
| 7 | Validate input đăng nhập (trống, khoảng trắng, email) ở FE và BE | âm/biên | app "bỏ trống → báo lỗi dưới ô, không gọi API"; sch "cắt khoảng trắng quanh email"; dom `TestNormalizeEmail_CF01`; api `TestLogin_Errors_MapToHTTP_CF01` | TC_AUTH_002, TC_AUTH_009 |
| 8 | B4: JWT HS256, hết hạn/sai chữ ký/`alg: none` → 401; secret ngắn bị từ chối | âm | sec `TestJWT_IssueVerify_CF01_B4`, `TestJWT_Verify_RejectsBadTokens_CF01_B4`, `TestNewJWT_ShortSecret_CF01_B4`; api `TestMe_AuthMatrix_CF01` | TC_AUTH_005 |
| 9 | B4: refresh xoay vòng; dùng lại token cũ → thu hồi cả họ; song song chỉ một thắng | dương/âm | auth `TestRefresh_RotatesToken_CF01_B4`, `TestRefresh_ReuseRevokesFamily_CF01_B4`, `TestRefresh_ConcurrentUseRevokesFamily_CF01_B4`, `TestRefresh_Invalid_CF01_B4`; repo `TestRefreshTokenRepo_Rotation_CF01_B4`; api `TestRefresh_WithCookie_RotatesCookie_CF01`, `TestRefresh_Invalid_Returns401AndClearsCookie_CF01` | TC_AUTH_004, TC_AUTH_005 |
| 10 | B4: access token chỉ trong bộ nhớ, tự làm mới trước hạn, single-flight | dương | sess "refresh single-flight…", "tự làm mới trước khi access token hết hạn 60 giây", "start gọi nhiều lần (StrictMode)…"; http "401 → làm mới token một lần rồi gửi lại request", "401 và làm mới thất bại → … không lặp vô hạn" | TC_AUTH_004 |
| 11 | Tài khoản bị vô hiệu sau khi đăng nhập → 401 ở `/me` và refresh | âm | api `TestMe_AccountDisabledAfterLogin_Returns401_CF01`; auth `TestRefresh_UserDisabledOrDeleted_CF01` | TC_AUTH_009 |
| 12 | Đăng xuất thu hồi họ token, xóa cookie, idempotent | dương | auth `TestLogout_RevokesFamily_Idempotent_CF01`; api `TestLogout_RevokesAndClearsCookie_CF01`, `TestLogout_NoCookie_Returns204WithoutCallingService_CF01`; app "bấm Đăng xuất → gọi API, toast, về /login", "đang đăng xuất → nút bị khóa…" | TC_AUTH_006 |
| 13 | B7: Admin/CEO tạo người dùng → `pending` + email kích hoạt; email lỗi vẫn tạo; trùng email → 409 | dương/âm | acc `TestCreateUser_AdminCreatesPendingAndSendsEmail_CF01_B7`, `TestCreateUser_MailFailureStillCreates_CF01`, `TestCreateUser_DuplicateEmail_CF01`; api `TestCreateUser_CEOCreatesCEO_Returns201_CF01`, `TestCreateUser_Validation_CF01`; mail `TestSMTPMailer_*` | TC_AUTH_008 |
| 14 | B7: token kích hoạt 72 giờ, lưu hash, dùng một lần; gửi lại vô hiệu token cũ | dương/âm/biên | acc `TestActivate_Expired72h_CF01_B7`, `TestActivate_InvalidToken_CF01_B7`, `TestActivate_SetsPasswordOnce_CF01_B7`, `TestResendActivation_NewTokenInvalidatesOld_CF01_B7`; tok `TestNew_UniqueAndHashMatches_B7`; repo `TestUserRepo_CreateActivateLogin_CF01`; app "token hết hạn…", "thiếu token…", "token hợp lệ → xóa token khỏi URL…", "lỗi mạng khi kiểm tra liên kết…" | TC_AUTH_007 |
| 15 | B8: chính sách mật khẩu ≥ 8 ký tự (đếm rune, có dấu), có chữ và số; FE và BE cùng luật | âm/biên | dom `TestValidatePassword_Policy_CF01_B8`; acc `TestActivate_WeakPassword_CF01_B8`; sch "chấp nhận mật khẩu có dấu tiếng Việt: 8 rune…", "hai mật khẩu không khớp…"; sec `TestBcryptHasher_HashCompare_CF01_B8` | — |
| 16 | B2: ma trận quyền 4 vai trò; CEO kế thừa Admin; Admin không tạo dự án | dương/âm | authz `TestCan_Matrix_CF01_B2`, `TestCan_CEOInheritsAdmin_CF01_B2`, `TestCan_AdminCannotCreateProject_CF01_R`, `TestCan_UnknownRoleOrPermission_Denied`; api `TestUsersEndpoints_RoleMatrix_CF01`, `TestMe_ReturnsPermissionsOfRole_CF01`; acc `TestCreateUser_Forbidden_CF01_B2` | TC_AUTH_008 |
| 17 | Route guard FE: chưa đăng nhập → `/login?next=`; sai vai trò → trạng thái không có quyền; chặn open redirect | dương/âm | app "chưa đăng nhập vào trang trong…", "Manager gõ thẳng /admin/users…", "Admin vào /admin/users…", "next trỏ ra ngoài (//evil)…"; acs (safeNext) | TC_AUTH_009 |
| 18 | B9: danh sách người dùng phân trang `{items,page,pageSize,total}`, pageSize ≤ 100, tham số sai → 400 | dương/biên | dom `TestNewPageRequest_Normalize_B9`; api `TestListUsers_ReturnsB9Shape_CF01`, `TestListUsers_BadPageParam_Returns400_CF01`; acc `TestListUsers_CF01` | — |
| 19 | Gửi lại kích hoạt: UUID sai → 400 | âm | api `TestResendActivation_BadUUID_Returns400_CF01`; acc `TestResendActivation_Errors_CF01` | — |
| 20 | B11: seed 1 tài khoản mỗi vai trò, mật khẩu ngẫu nhiên đạt chính sách | dương | seed `TestSeedUsers_OnePerRole_B11`; tok `TestNewPassword_SatisfiesPolicyAndIsRandom_CF01_B11` | — |
| 21 | Trạng thái giao diện: skeleton khi kiểm tra phiên, 404 trong app shell, một `h1` | UX | app "đang kiểm tra phiên → hiện skeleton…", "đường dẫn không tồn tại…", "chỉ có một tiêu đề trang…"; ảnh `docs/testing/evidence/feature-auth/` | — |
| 22 | QUYEN-1: link đặt lại mật khẩu cho tài khoản active: đổi mật khẩu, thu hồi mọi phiên cũ, gỡ khóa 15 phút, dùng một lần, hết hạn 72 giờ | dương/âm/biên | auth `TestActivate_ResetsPasswordOfActiveUser_CF01`, `TestActivate_ResetTokenRejected_CF01`; api `TestActivationVerify_ReturnsPurpose_CF01`; repo `TestPasswordReset_RevokesSessions_CF01`; app "link đặt lại mật khẩu → chữ của màn đặt lại…" | — |
| 23 | QUYEN-1: khóa tài khoản hủy link đang chờ; token gắn đúng một người | âm | repo `TestPasswordReset_LockCancelsLink_CF01`, `TestPasswordReset_PendingTokenCannotResetOther_CF01` | — |
| 24 | QUYEN-1: log máy chủ và activity_log không chứa token, link, mật khẩu | bảo mật | repo `TestPasswordReset_NoTokenInLogs_CF01`, `TestPasswordReset_AdminSendsLink_CF01`; acc `TestSendPasswordReset_LogsActivity_YCPCN15`; log nginx và Caddy kiểm tay bằng container | — |
| 25 | QUYEN-1: Admin/CEO gửi link cho vai trò thấp hơn, chỉ tài khoản active; gửi lại thì link cũ hỏng; email lỗi → 502 | dương/âm | acc `TestSendPasswordReset_RoleMatrix_CF01`, `TestSendPasswordReset_Self_CF01`, `TestSendPasswordReset_NotActive_CF01`, `TestSendPasswordReset_NewLinkInvalidatesOld_CF01`, `TestSendPasswordReset_MailFailure_CF01`; api `TestPasswordResetEndpoint_RoleMatrix_CF01`, `TestPasswordResetEndpoint_Errors_CF01`; repo `TestPasswordReset_AdminSendsLink_CF01`, `TestUserRepo_SetPasswordResetToken_OnlyActive_CF01`; `ResetPasswordDialog.test.tsx` | — |
| 26 | QUYEN-1: email đặt lại có câu báo quản trị viên, không chứa mật khẩu | bảo mật | email `TestSMTPMailer_SendPasswordReset_CF01` | — |

**Khoảng trống đã biết:** chưa có E2E Playwright tự động (đã đi tay bằng Playwright MCP, ảnh trong `evidence/feature-auth/`). Màn tạo người dùng thuộc CF-02 nên chỉ kiểm qua API (mục C, 2026-11-20).

## CF-02 — Phòng ban dạng cây, chức danh, kỹ năng, hồ sơ nhân sự (nhánh `feature/org`)

Viết tắt: **orgsvc** = `backend/internal/application/org/service_test.go` · **orgapi** = `backend/internal/transport/httpapi/org_api_test.go` ·
**prof** = `backend/internal/application/account/profile_test.go` · **odom** = `backend/internal/domain/org_test.go` ·
**orgit** = `backend/internal/infrastructure/postgres/org_integration_test.go` (tag `integration`) ·
**view** = `frontend/src/features/admin/components/AdminOrgView.test.tsx` · **fmodel** = `frontend/src/features/admin/model/model.test.ts`

| # | Tiêu chí | Loại ca | Test | Mã TC |
|---|---|---|---|---|
| 1 | Chỉ Admin/CEO quản lý phòng ban, chức danh, kỹ năng; Manager/Member → 403; không token → 401 | âm | orgsvc `TestService_OnlyAdminAndCEOManageOrg_CF02`; orgapi `TestOrgAPI_RoleMatrix_CF02` | TC_ORG_001 |
| 2 | Phòng ban dạng cây: tạo con dưới cha, cha không tồn tại → 404, trùng tên cùng cha → 409 | dương/âm | orgsvc `TestCreateDepartment_UnknownParent_CF02`, `TestCreateDepartment_DuplicateUnderSameParent_CF02`; orgit `TestOrgRepo_DepartmentTree_CF02`; view "cây phòng ban: con nằm dưới cha…" | TC_ORG_006 |
| 3 | Không tạo vòng: chọn chính nó hoặc con cháu làm cha bị chặn (FE và BE); dữ liệu hỏng có vòng vẫn dừng | âm/biên | odom `TestValidateDepartmentParent_CF02`, `TestValidateDepartmentParent_CorruptLoopTerminates_CF02`; orgsvc `TestUpdateDepartment_RejectsCycle_CF02`; view "sửa phòng ban: không chọn được chính nó…"; fmodel "con cháu gồm chính nó" | — |
| 4 | Xóa phòng ban còn con / còn nhân sự → lý do từ server, không đóng hộp thoại | âm | orgapi `TestOrgAPI_DomainErrorMapping_CF02`; view "xóa phòng ban còn phòng ban con…" | — |
| 5 | Tên: cắt khoảng trắng, rỗng/chỉ khoảng trắng/quá dài bị từ chối, tiếng Việt có dấu | biên | odom `TestNormalizeOrgName_CF02`; orgsvc `TestCreateDepartment_NormalizesName_CF02`, `TestJobTitleAndSkill_ValidateName_CF02`; orgapi `TestOrgAPI_BadInput_CF02`; fmodel "tên rỗng hoặc quá 200 ký tự…" | TC_ORG_002 |
| 6 | Chức danh, kỹ năng: thêm, trùng tên → 409, xóa sau xác nhận | dương/âm | orgit `TestOrgRepo_CatalogsAndSkills_CF02`; view "thêm chức danh; tên trùng (409)…", "xóa kỹ năng sau khi xác nhận" | — |
| 7 | Hồ sơ kỹ năng mức Beginner/Intermediate/Senior; mức lạ → 422, kỹ năng trùng/không tồn tại bị chặn | dương/âm | odom `TestParseSkillLevel_CF02`, `TestValidateUserSkills_CF02`; prof `TestSetUserSkills_CF02`; orgapi `TestUserAPI_SetSkills_CF02`; view "thêm kỹ năng, chọn mức độ rồi lưu…" | TC_ORG_005 |
| 8 | Danh sách nhân sự: tìm kiếm (cắt khoảng trắng), lọc vai trò/trạng thái/phòng ban (gồm phòng con)/chức danh, phân trang B9 | dương | prof `TestListUsers_PassesFilterAndLoadsSkillsOnce_CF02`, `TestListUsers_TrimsSearch_CF02`; orgapi `TestUserAPI_ListFilters_CF02`; view "tìm kiếm gửi search…", "phân trang: bấm Trang sau…" | TC_ORG_003, TC_ORG_033 |
| 9 | Form thêm/sửa: validate client, email trùng (409) → "Email đã tồn tại" dưới ô email; email chỉ đọc khi sửa, BE từ chối đổi email | âm | prof `TestCreateUser_WithDepartmentAndJobTitle_CF02`, `TestUpdateUser_Rules_CF02`; orgapi `TestUserAPI_UpdateRejectsEmailChange_CF02`, `TestUserAPI_UpdateErrors_CF02`; view "validate phía client…", "email trùng (409)…", "sửa: email chỉ đọc…"; fmodel "họ tên đúng 100 ký tự có dấu…" | TC_ORG_004, TC_ORG_007, TC_ORG_009 |
| 10 | Admin không gán/sửa CEO, không tự đổi vai trò mình; CEO gán được CEO | âm | prof `TestUpdateUser_Rules_CF02`; view "Admin không thấy lựa chọn vai trò CEO…", "Admin không có nút Sửa ở dòng của CEO" | TC_ORG_004, TC_ORG_008 |
| 11 | Trạng thái màn hình: rỗng / không khớp bộ lọc / lỗi + mã lỗi + Thử lại; lỗi gửi lại kích hoạt hiện dải lỗi (không toast) | UX | view "chưa có ai → trạng thái rỗng…", "lỗi tải danh sách…", "gửi lại kích hoạt thất bại…"; ảnh `docs/testing/evidence/cf02-*.png` | — |

**Khoảng trống đã biết:** chưa có E2E Playwright tự động (đi tay bằng Playwright MCP). Chưa có integration test cho `skills: []` (go-reviewer gợi ý). Không có artboard trong repo.

## CF-03 — Dự án, thành viên, cột Kanban, luật chuyển (nhánh `feature/projects`)

Viết tắt: **pdom** = `backend/internal/domain/project_test.go` · **psvc** = `backend/internal/application/project/service_test.go` ·
**papi** = `backend/internal/transport/httpapi/project_api_test.go` ·
**pit** = `backend/internal/infrastructure/postgres/project_integration_test.go` (tag `integration`) ·
**plist** = `frontend/src/features/projects/components/ProjectList.test.tsx` · **pdet** = `frontend/src/features/projects/components/ProjectDetail.test.tsx`

| # | Tiêu chí | Loại ca | Test | Mã TC |
|---|---|---|---|---|
| 1 | Chỉ Manager tạo dự án (trống, kèm bảng mặc định); Admin/Member/CEO → 403; trùng tên (không phân biệt hoa thường) → 409 và rollback; không token → 401 | dương/âm | psvc `TestCreate_ManagerGetsDefaultsBoard_CF03`, `TestCreate_OnlyManager_CF03`, `TestCreate_DuplicateNameRollsBack_CF03`; papi `TestProjectAPI_HappyPaths_CF03`, `TestProjectAPI_RequiresAuth`, `TestProjectAPI_ErrorMapping`; pit `TestProjectRepo_ServiceFlow_CF03`; plist "Manager tạo dự án: gửi đúng body…", "trùng tên từ server hiện dưới ô tên" | TC_PROJ_001, TC_PROJ_002, TC_PROJ_004, TC_PROJ_007, TC_PROJ_009 |
| 2 | Tên/mô tả/ngày: cắt khoảng trắng, rỗng, đúng 150 rune, 151 rune, mô tả 2001 ký tự, ngày kết thúc trước ngày bắt đầu, cùng ngày; ngày sai định dạng → 400 | âm/biên | pdom `TestNormalizeProjectName_CF03`, `TestNormalizeProjectDescription_CF03`, `TestValidateProjectDates_CF03`; psvc `TestCreate_Validation_CF03`; papi `TestProjectAPI_BadRequests`; plist "ngày kết thúc trước ngày bắt đầu bị chặn ở form" | TC_PROJ_003 |
| 3 | Sửa thông tin + 5 trạng thái (Mới tạo/Đang tiến hành/Hoàn thành/Tạm dừng/Đã hủy); chỉ Manager phụ trách; Member/CEO → 403, Manager khác → 404; không gửi trạng thái thì giữ nguyên | dương/âm | pdom `TestParseProjectStatus_CF03`; psvc `TestUpdate_OnlyProjectManager_CF03`; papi `TestProjectAPI_PassesInputToService`; pdet "hiện thông tin và nút Sửa cho Manager phụ trách", "sửa thông tin gửi PUT với trạng thái mới", "Member chỉ xem: không có nút sửa…" | TC_PROJ_005 |
| 4 | Thêm/bỏ thành viên: chỉ vai trò Manager/Member; Admin, tài khoản bị khóa, người không tồn tại → 422; thêm lại idempotent; không bỏ được Manager phụ trách; Member không thêm/bỏ | dương/âm | psvc `TestMembers_CF03`; pit `TestProjectRepo_ServiceFlow_CF03`; papi `TestProjectAPI_HappyPaths_CF03`, `TestProjectAPI_ErrorMapping`; pdet "Manager thêm thành viên từ danh sách ứng viên", "Manager bỏ thành viên qua hộp xác nhận…", "Member không thấy nút thêm/bỏ" | TC_PROJ_001, TC_PROJ_006, TC_PROJ_007 |
| 5 | Cột Kanban 2–8 cột: thêm, đổi tên, xóa, sắp xếp; nhóm `todo`/`in_progress`/`done`; luôn còn ≥ 1 cột done; trùng tên → 409; xóa cột còn việc → `COLUMN_HAS_TASKS` | dương/âm/biên | pdom `TestDefaultColumns_CF03`, `TestNormalizeColumnName_CF03`, `TestParseStatusGroup_CF03`, `TestValidateColumnSpecs_CF03`, `TestValidateColumnOrder_CF03`, `TestCheckColumnDeletable_CF03`; psvc `TestAddColumn_CF03`, `TestUpdateColumn_PrunesMemberIntoDone_CF03`, `TestDeleteColumn_CF03`, `TestReorderColumns_CF03`; pit `TestProjectRepo_ServiceFlow_CF03`; pdet "đổi thứ tự gửi columnIds mới", "xóa cột đang có việc: cảnh báo…", "thêm cột gửi tên và nhóm trạng thái" | TC_PROJ_001, TC_PROJ_008 |
| 6 | Luật chuyển `workflow_transition`: mặc định khi tạo dự án/thêm cột, đọc + cập nhật qua API; Member không vào nhóm done; cùng cột/cột lạ/vai trò sai/trùng → 422; CEO không sửa | dương/âm | pdom `TestDefaultTransitions_CF03`, `TestValidateTransitions_CF03`, `TestPruneTransitions_CF03`, `TestTransitionsForNewColumn_CF03`; psvc `TestReplaceTransitions_CF03`; pit `TestProjectRepo_ServiceFlow_CF03`; papi `TestProjectAPI_PassesInputToService`; pdet "ô Member vào/ra nhóm Hoàn thành bị khóa", "lưu luật chuyển gửi danh sách mới", "Member xem luật chuyển ở chế độ chỉ đọc" | TC_PROJ_001, TC_PROJ_008 |
| 7 | Danh sách theo vai trò: Member chỉ dự án mình tham gia, Manager dự án mình phụ trách, CEO tất cả (chỉ xem), Admin → 403; không phải thành viên → 404; lọc/tìm kiếm, phân trang B9 | dương/âm/biên | psvc `TestList_ByRole_CF03`, `TestList_FilterValidation_CF03`, `TestGet_Visibility_CF03`; papi `TestProjectAPI_PassesInputToService`, `TestProjectAPI_ResponseShape`, `TestProjectAPI_BadRequests`; pit `TestProjectRepo_ServiceFlow_CF03`; plist "Manager thấy bảng dự án và nút Tạo dự án", "trạng thái rỗng theo vai trò", "lỗi tải có nút Thử lại", "lọc theo trạng thái gửi status lên server", "Admin không vào được màn dự án"; pdet "404 hiện trạng thái không tìm thấy" | TC_PROJ_003, TC_PROJ_007 |

**Khoảng trống đã biết:** (1) ~~Lệch tiêu chí 6~~ — đã sửa ở gate vòng 1: server chặn Member chuyển cả *vào* và *ra* nhóm done (pdom "Member mở lại từ done về todo bị chặn"); thêm psvc `TestWriteOps_ForbiddenForNonManager_CF03`, `TestColumnOps_CrossProjectColumn_CF03` (IDOR mã cột dự án khác). (2) `pit` chạy cục bộ trên Postgres Homebrew (B12) qua `TEST_DATABASE_URL` → ok; CI chạy theo workflow. (3) Chưa có test FE cho CEO chỉ xem ở màn chi tiết; chưa có ca thêm CEO làm thành viên. (4) Chưa có E2E Playwright tự động (đã kiểm tay bằng Playwright MCP, ảnh ở `docs/testing/evidence/cf03-*.png`).

## CF-06 — Công việc cha, nhận việc, Story Point (B1), nhãn, hạn chót (nhánh `feature/tasks`)

> Chưa có `use-cases.md` / `functional-requirements.md` → tiêu chí lấy từ phạm vi CF-06 trong nhật ký AI
> `docs/ai-log/entries/2026-11-20-03-feature-tasks.md`, skill `worktrack-domain`, CLAUDE.md §5 và B1/B9 của `docs/decisions.md`.
> Không thuộc phạm vi: Kanban, kéo thả, chuyển cột, realtime, việc con, bình luận, Log time.

Viết tắt: **tdom** = `backend/internal/domain/task_test.go` · **tsvc** = `backend/internal/application/task/service_test.go` ·
**lsvc** = `backend/internal/application/label/label_test.go` · **ssvc** = `backend/internal/application/setting/setting_test.go` ·
**tapi** = `backend/internal/transport/httpapi/task_api_test.go` ·
**tit** = `backend/internal/infrastructure/postgres/task_integration_test.go` (tag `integration`) ·
**tpanel** = `frontend/src/features/tasks/components/ProjectTasksPanel.test.tsx` · **mine** = `.../MyTasksView.test.tsx` ·
**lpanel** = `.../LabelsPanel.test.tsx` · **spanel** = `.../SettingsPanel.test.tsx`

| # | Tiêu chí | Loại ca | Test | Trạng thái | Mã TC |
|---|---|---|---|---|---|
| 1 | Chỉ Manager phụ trách tạo công việc cha; Member/Manager khác/CEO → 403; Admin, người ngoài dự án → 404; lỗi không ghi gì | dương/âm | tsvc `TestCreate_ManagerPutsTaskInFirstTodoColumn_CF06`, `TestCreate_OnlyProjectManager_CF06`; authz `TestCan_Matrix_CF01_B2`; tapi `TestTaskAPI_HappyPaths_CF06`, `TestTaskAPI_ErrorMapping_CF06`; tpanel "Manager tạo công việc…", "member/ceo không thấy nút Tạo công việc"; tit `TestTaskRepo_ServiceFlow_CF06` | unit/API/FE pass; tit ⏳ CI | TC_AUTH_008, TC_TASK_001, TC_TASK_002, TC_TASK_005 |
| 2 | Việc mới nằm ở cột `todo` đầu tiên; bảng không có cột `todo` → 409 `BOARD_NEEDS_TODO_COLUMN` | dương/âm | tsvc `TestCreate_ManagerPutsTaskInFirstTodoColumn_CF06`, `TestCreate_NeedsTodoColumn_CF06`; tapi `TestTaskAPI_ErrorMapping_CF06`; tit | pass; tit ⏳ CI | TC_TASK_005 |
| 3 | Tiêu đề 1–200 rune (gộp khoảng trắng, có dấu), mô tả ≤ 5000; rỗng/chỉ khoảng trắng/201 rune bị từ chối ở FE và BE | âm/biên | tdom `TestNormalizeTaskTitle_CF06`, `TestNormalizeTaskDescription_CF06`; tsvc `TestCreate_Validation_CF06`; tpanel "tên trống báo lỗi ngay, không gửi request" | pass | — |
| 4 | Story Point chỉ ở cha, thang 1,2,3,5,8,13,21; SP 0/âm/4/34 → 422; giờ ước tính = SP × hệ số B1 | dương/âm/biên | tdom `TestValidateStoryPoint_CF06`, `TestEstimateMinutes_CF06_B1`; tsvc `TestCreate_Validation_CF06`, `TestCreate_NoStoryPointNoEstimate_CF06`, `TestUpdate_SubtaskNotHandledHere_CF06`; tpanel "Manager tạo công việc…" (gợi ý 32h/4h) | pass | — |
| 5 | B1: hệ số giờ/SP mặc định 4, Admin/CEO sửa 1–40; Manager/Member → 403; ngoài khoảng → 422 ở FE và BE; đổi hệ số không sửa việc cũ, đổi SP thì tính lại | dương/âm/biên | tdom `TestValidateStoryPointHours_CF06_B1`; ssvc `TestGet_AnyRole_B1`, `TestUpdate_OnlyAdminCEO_Validates_B1`; tsvc `TestUpdate_ReplaceAndEstimateSnapshot_CF06_B1`; tapi `TestTaskAPI_ErrorMapping_CF06` (SETTING_INVALID); spanel cả 5 ca; tit | pass; tit ⏳ CI | TC_TASK_005 |
| 6 | Sửa/giao việc: chỉ Manager phụ trách; PUT thay toàn bộ; Member → 403; người ngoài → 404 (IDOR); việc con → 404 | dương/âm | tsvc `TestUpdate_ReplaceAndEstimateSnapshot_CF06_B1`, `TestUpdate_PermissionAndNotFound_CF06`, `TestUpdate_SubtaskNotHandledHere_CF06`; tpanel "Manager phụ trách sửa công việc…" | pass | TC_TASK_003 |
| 7 | Người nhận phải là thành viên dự án, vai trò Manager/Member, chưa khóa; Manager tự giao cho mình được | dương/âm | tdom `TestCanBeAssigned_CF06`; tsvc `TestCreate_Validation_CF06`, `TestCreate_ManagerCanAssignSelf_CF06`; tpanel "lỗi người nhận từ server gắn vào ô Người nhận"; tit | pass; tit ⏳ CI | — |
| 8 | Member tự nhận việc chưa giao ở nhóm `todo`, không đổi cột; đã có người nhận → 409; không ở todo → 409; Manager/CEO/tài khoản khóa → 403; người ngoài → 404 | dương/âm | tsvc `TestClaim_MemberTakesUnassignedTodo_CF06`, `TestClaim_Rules_CF06`; tapi `TestTaskAPI_ErrorMapping_CF06`; tpanel "Member nhận việc chưa giao…", "không hiện Nhận việc khi…", "nhận việc bị người khác nhận trước…"; tit | pass; tit ⏳ CI | TC_TASK_004, TC_TASK_005 |
| 9 | Hạn chót dạng `YYYY-MM-DD`; sai định dạng → 400 `DATE_INVALID`; có thể bỏ trống | dương/âm | tapi `TestTaskAPI_PassesInputToService` (tạo việc đủ trường), `TestTaskAPI_BadRequests` (hạn chót sai), `TestTaskAPI_ResponseShape`; tsvc `TestCreate_ManagerPutsTaskInFirstTodoColumn_CF06` | pass | TC_TASK_005 |
| 10 | Nhãn: danh mục mọi vai trò đọc, Admin/CEO ghi; trùng tên (không phân biệt hoa thường) → 409; đang dùng không xóa được; gắn ≤ 10 nhãn, bỏ trùng, nhãn lạ → 404 | dương/âm/biên | tdom `TestNormalizeLabelIDs_CF06`; lsvc `TestList_AnyRole_EmptyNotNil_CF06`, `TestWrite_OnlyAdminAndCEO_CF06`, `TestCreateUpdateDelete_CF06`; tsvc `TestCreate_Validation_CF06`; lpanel cả 7 ca; tit | pass; tit ⏳ CI | — |
| 11 | Danh sách công việc theo dự án: chỉ việc cha, lọc tìm kiếm/nhóm/cột/người nhận/chưa giao/nhãn, phân trang B9; nhóm lạ, tìm kiếm > 100 → 422; người ngoài → 404 | dương/âm/biên | tsvc `TestList_FiltersAndVisibility_CF06`, `TestList_EmptyIsNotNil_CF06`; tapi `TestTaskAPI_PassesInputToService`, `TestTaskAPI_BadRequests`; tpanel "hiện bảng công việc…", "lọc theo nhóm trạng thái…", "rỗng…", "lỗi tải…"; tit | pass; tit ⏳ CI | TC_TASK_005 |
| 12 | Chi tiết công việc: thành viên, Manager, CEO xem; Admin/người ngoài → 404; CEO không có nút Sửa/Nhận việc | dương/âm | tsvc `TestGet_Visibility_CF06`; tapi `TestTaskAPI_ResponseShape`, `TestTaskAPI_RequiresAuth`; tpanel "mở chi tiết từ bảng…" (CEO) | pass | TC_TASK_003, TC_TASK_006 |
| 13 | "Công việc của tôi": việc cha giao cho mình ở dự án còn là thành viên; Manager/Member vào được, Admin/CEO → 403; lọc nhóm, tìm kiếm, phân trang | dương/âm | tsvc `TestListMine_AndWIP_CF06`; tapi `TestTaskAPI_PassesInputToService` (việc của tôi); mine cả 6 ca; tit | pass; tit ⏳ CI | — |
| 14 | WIP chỉ hiển thị (không chặn), đếm việc cha nhóm `in_progress` của mình | dương | tsvc `TestListMine_AndWIP_CF06`; tapi `TestTaskAPI_ResponseShape` (`/me/wip`); mine "hiện tiêu đề, chip WIP…"; tit (0 khi ở todo, 1 khi ở in_progress) | pass; tit ⏳ CI | TC_TASK_007 |
| 15 | Ranh giới CF-04: nhận việc không đổi cột (API chuyển cột thuộc CF-04) | âm | tsvc `TestClaim_MemberTakesUnassignedTodo_CF06` (không đổi cột); ~~tapi `TestTaskAPI_NoColumnMoveEndpoint_CF04Boundary`~~ đã xóa ở `feature/kanban` vì có route `/move` — xem mục CF-04 | pass | TC_TASK_004 |
| 16 | Seed: nhãn + công việc mẫu hợp lệ, có ít nhất một việc chưa giao | dương | seed `TestSeedTasks_ValidAndKnownRefs_CF06` | pass | — |

**Khoảng trống đã biết:** (1) Ca WIP **loại trừ việc con** (tiêu chí 14, CLAUDE.md §5.6) đã có ở mức unit trên store giả (ksvc `TestMove_WIPCountsOnlyParentTasks_CF05`, mục CF-05), vẫn thiếu ca CSDL thật và chưa có ca CSDL cho CHECK `ck_task_story_point_parent_only`. (2) `tit` chưa chạy cục bộ (B12) → ⏳ CI. (3) FE chưa kiểm panel chi tiết ở `/my-tasks` không có nút Sửa, và Admin/CEO không vào được `/my-tasks`. (4) Chưa có E2E Playwright.

## CF-04, CF-05 — Kanban kéo thả realtime, giới hạn WIP (nhánh `feature/kanban`) — UC05

> **Chưa có acceptance criteria chính thức của UC05**: `docs/requirements/` chỉ có `README.md` (thiếu `commitment.md`,
> `use-cases.md`, `functional-requirements.md`, `business-rules.md`). Tiêu chí dưới đây lấy từ CLAUDE.md §5 (3, 5, 6),
> skill `worktrack-domain` / `realtime-websocket`, mục C ngày 2026-11-21 của `docs/decisions.md` và checklist CF-04/CF-05
> trong `docs/testing/manual-test-guide.md`. Không đặt mã AC mới; khi có `use-cases.md`, gắn mã `UC05-ACn` vào cột tiêu chí.

Viết tắt: **kdom** = `backend/internal/domain/kanban_test.go` · **ksvc** = `backend/internal/application/kanban/service_test.go` ·
**kapi** = `backend/internal/transport/httpapi/kanban_api_test.go` (gồm test WebSocket `TestWS_*`) ·
**hub** = `backend/internal/infrastructure/realtime/hub_test.go` · **tsvc**, **psvc** như trên ·
**board** = `frontend/src/features/kanban/components/KanbanBoard.test.tsx` · **drag** = `.../kanban/hooks/useBoardDrag.test.tsx` ·
**drop** = `.../kanban/model/dropRules.test.ts` · **bst** = `.../kanban/model/boardState.test.ts` ·
**kpi1** = `scripts/kpi/kanban-sync-latency.mjs` + `docs/testing/evidence/kpi1-kanban-sync-latency.md` ·
**kit** = `backend/internal/infrastructure/postgres/kanban_integration_test.go` (tag `integration`)

Trạng thái "pass" = `make test` ngày 2026-11-21 (Go xanh; Vitest 21 file / 215 test xanh). Integration (`kit`) chạy cục bộ trên PostgreSQL Homebrew qua `TEST_DATABASE_URL` ngày 2026-11-21: xanh.

| # | Tiêu chí | Loại ca | Test | Trạng thái | Mã TC |
|---|---|---|---|---|---|
| 1 | Tải bảng: chỉ việc cha; thành viên, Manager phụ trách, CEO xem được; người ngoài dự án → 404; trạng thái rỗng/lỗi tải | dương/âm | ksvc `TestBoard_Visibility_CF04`; kapi `TestKanbanAPI_BoardTasks_CF04`; board "Manager phụ trách: thấy cột, số thẻ…", "bảng rỗng…", "lỗi tải hiện ErrorState" | pass; kapi `TestKanbanAPI_OutsiderGetsNotFound_CF04` (404 `PROJECT_NOT_FOUND`), `TestKanbanAPI_AllEndpointsRequireLogin_CF04_CF05` (401), `TestKanbanAPI_BadPathAndBody_CF04_CF05` (UUID sai → 400); Admin → 404 ở ksvc `TestBoard_Visibility_CF04` | TC_KANBAN_007, TC_KANBAN_008 |
| 2 | Ai được kéo: Manager phụ trách kéo mọi thẻ; Member (và Manager không phụ trách) chỉ thẻ giao cho mình → 403 `TASK_NOT_ASSIGNEE`; CEO → 403; người ngoài → 404 (CLAUDE.md §5.3, mục C 2026-11-21) | dương/âm | kdom `TestBoardRole_CF04`; ksvc `TestMove_WhoCanDrag_CF04`; kapi `TestKanbanAPI_Move_ErrorMapping_CF04_CF05` (TASK_NOT_ASSIGNEE, FORBIDDEN); drop `boardRoleOf`, `canDragTask`, "Member kéo thẻ người khác → chặn"; board "CEO chỉ xem…" | pass (ksvc có ca Admin → 404) | TC_KANBAN_002, TC_KANBAN_007 |
| 3 | Chuyển cột theo `workflow_transition` của vai trò; không có luật → 422 `TRANSITION_NOT_ALLOWED`; client chặn trước kèm lý do | dương/âm | kdom `TestCheckMove_CF04`; ksvc `TestMove_MemberMovesOwnTaskByMemberRules_CF04`, `TestMove_RuleMissingIsRejected_CF04`; kapi `TestKanbanAPI_Move_ErrorMapping_CF04_CF05`; drop "không có luật chuyển cột…"; drag "khi đang kéo…", "bị chặn ở client…" | pass; kit `TestKanbanRepo_MoveFlow_PositionsAndHistory_CF04` (Member vào Done bị chặn trên CSDL thật) | TC_KANBAN_001, TC_KANBAN_002 |
| 4 | Chỉ Manager chuyển vào nhóm `done`; Member không vào/ra `done` kể cả khi bảng lỡ có luật → 422 `TRANSITION_MEMBER_TO_DONE`; "Chờ nghiệm thu" thuộc `in_progress` (CLAUDE.md §5.5) | dương/âm | kdom `TestCheckMove_CF04`; ksvc `TestMove_MemberCannotTouchDoneGroup_CF04`; kapi `TestKanbanAPI_Move_ErrorMapping_CF04_CF05`; drop "Member không chuyển vào/ra nhóm hoàn thành", "Manager chuyển sang Done…" | pass | TC_KANBAN_001, TC_KANBAN_002 |
| 5 | Cột của dự án khác (IDOR) → `COLUMN_NOT_FOUND`; việc con không nằm trên bảng → `TASK_NOT_FOUND` | âm | ksvc `TestMove_ColumnOfAnotherProject_CF04`, `TestMove_SubtaskNotOnBoard_CF04` | pass; kapi `TestKanbanAPI_OutsiderGetsNotFound_CF04` (404 `TASK_NOT_FOUND`) | TC_KANBAN_007 |
| 6 | Đổi thứ tự trong cột / chèn vào vị trí ở cột đích, đánh số lại 0..n-1; biên: đầu cột, vị trí quá lớn → cuối, vị trí âm, cột rỗng; thả đúng chỗ cũ không gửi | dương/biên | kdom `TestInsertAt_CF04`; ksvc `TestMove_ReorderWithinColumn_CF04`, `TestMove_InsertAtPositionInTargetColumn_CF04`; bst `moveTask` (4 ca), `dropPosition` (3 ca); drag "thả vào đúng chỗ cũ: không gửi gì" | pass; kit `TestKanbanRepo_MoveFlow_PositionsAndHistory_CF04` | — |
| 7 | Chống ghi đè: version cũ → 409 `TASK_VERSION_CONFLICT`, không ghi; body thiếu cột/position/version, position âm, version 0 → 400; position 0 hợp lệ | âm/biên | ksvc `TestMove_StaleVersionConflicts_CF04`; kapi `TestKanbanAPI_Move_BadRequests_CF04`, `TestKanbanAPI_Move_PassesInputAndReturnsTask_CF04`, `TestKanbanAPI_Move_ErrorMapping_CF04_CF05`; drag "409 xung đột version…" | pass; kit `TestKanbanRepo_MoveTaskColumn_StaleVersionNoRows_CF04` | TC_KANBAN_001, TC_KANBAN_002, TC_KANBAN_003 |
| 8 | Lịch sử chuyển cột: ghi một dòng khi đổi cột, không ghi khi đổi thứ tự, không ghi khi bị từ chối | dương/âm | ksvc `TestMove_ManagerMovesAndRecordsHistory_CF04`, `TestMove_ReorderWithinColumn_CF04`, `TestMove_StaleVersionConflicts_CF04` | pass; kit `TestKanbanRepo_MoveFlow_PositionsAndHistory_CF04` | TC_KANBAN_003 |
| 9 | Kéo thả lạc quan: thẻ đổi cột ngay, toast "Hoàn tác" (chỉ khi đường quay lại hợp lệ), hoàn tác gửi version mới; lỗi mạng/5xx/409 → thẻ về chỗ cũ + dải lỗi | dương/âm | drag "thả hợp lệ…", "Hoàn tác gửi lại về cột cũ với version mới", "lỗi mạng/5xx…", "409 xung đột version…"; bst "không đổi mảng gốc" | pass | TC_KANBAN_003 |
| 10 | Realtime server: phát sự kiện sau commit, thao tác lỗi không phát; WS xác thực trước khi nâng cấp (không token/token sai → 401, ngoài dự án → 404); phòng theo dự án, presence đếm người, client chậm bị đóng | dương/âm/biên | ksvc `TestMove_ManagerMovesAndRecordsHistory_CF04` (sự kiện `task.moved`), `TestMove_WhoCanDrag_CF04` (không phát); tsvc `TestPublish_AfterCommit_CF04`; kapi `TestWS_RejectsBeforeUpgrade_CF04`, `TestWS_MemberReceivesProjectEvents_CF04`; hub `TestHub_PublishOnlyToSameProject`, `TestHub_PresenceJoinLeave`, `TestHub_SlowSubscriberIsDropped` | pass; skill `realtime-websocket` ghi 403 cho người không có quyền, code trả 404 — cần người dùng chốt | TC_KANBAN_009 |
| 11 | Realtime client: sự kiện `task.moved` của người khác dời thẻ không tải lại; presence; mất kết nối → dải cảnh báo; tự kết nối lại có backoff, nối lại thì tải lại bảng; bỏ sự kiện có version ≤ bản đang có | dương/âm | board "sự kiện task.moved từ người khác…", "presence hiện tên người đang xem", "mất kết nối realtime hiện dải cảnh báo; nối lại thì ẩn" | một phần: test "nối lại thì ẩn" chỉ kiểm dải hiện, không kiểm ẩn khi nối lại; chưa có test backoff, invalidate khi nối lại, bỏ sự kiện cũ | TC_KANBAN_009 |
| 12 | KPI 1: độ trễ đồng bộ hai client p95 ≤ 2 giây, ≥ 30 lượt | hiệu năng | kpi1 (40 lượt, p95 = 10 ms trên localhost) | đo tay ĐẠT; không chạy trong CI | — |
| 13 | CF-05: giới hạn WIP theo dự án, mặc định 5, khoảng 1–20; chỉ Manager phụ trách đổi (Manager khác → 404, CEO → 403); ngoài khoảng → 422 `WIP_LIMIT_INVALID`; Member không thấy ô cấu hình | dương/âm/biên | kdom `TestValidateWIPLimit_CF05` (−1, 0, 1, 5, 20, 21, 100); psvc `TestSetWIPLimit_ManagerOnly_CF05`, `TestSetWIPLimit_Range_CF05`; kapi `TestKanbanAPI_SetWIPLimit_CF05`; board "Manager phụ trách…" (ô WIP = 5), "Member: … không có "+" và ô WIP" | pass; psvc `TestWriteOps_ForbiddenForNonManager_CF03/*/SetWIPLimit` (CEO, Member → 403; Manager khác, Admin → 404); kapi `TestKanbanAPI_SetWIPLimit_ForbiddenMapping_CF05`, `TestKanbanAPI_BadPathAndBody_CF04_CF05` (sai kiểu → 400), `TestKanbanAPI_AllEndpointsRequireLogin_CF04_CF05` (401); còn thiếu test tương tác đổi giới hạn ở FE | TC_KANBAN_006, TC_KANBAN_007, TC_KANBAN_008 |
| 14 | CF-05: kéo vào nhóm `in_progress` từ nhóm khác bị chặn khi người nhận đủ WIP (cả khi Manager kéo hộ) → 409 `TASK_WIP_LIMIT` + hộp thoại; biên 4/5 qua, 5/5 chặn, giảm giới hạn còn 7/5 chặn; di chuyển trong nội bộ `in_progress` và việc chưa giao không kiểm | dương/âm/biên | kdom `TestEntersWIP_CF05`, `TestCheckWIP_CF05`; ksvc `TestMove_WIPLimitBlocksEnteringInProgress_CF05`, `TestMove_WIPNotCheckedInsideInProgressOrUnassigned_CF05`; kapi `TestKanbanAPI_Move_ErrorMapping_CF04_CF05`; drop "đủ WIP → chặn…", "WIP chỉ kiểm khi đi vào nhóm đang làm…"; drag "WIP đã đủ ở client…", "server trả 409 TASK_WIP_LIMIT…" | pass | TC_KANBAN_002, TC_KANBAN_004 |
| 15 | CF-05: WIP chỉ đếm công việc cha (CLAUDE.md §5.6) | dương/biên | ksvc `TestMove_WIPCountsOnlyParentTasks_CF05` (trên store giả); bst `wipByAssignee` | pass; kit `TestKanbanRepo_CountProjectWIP_ExcludesSubtasks_CF05` (việc con không tính, "Chờ nghiệm thu" vẫn tính) | TC_KANBAN_004 |
| 16 | CF-05: WIP kiểm cả khi Member nhận việc và khi đổi người nhận của việc đang làm; giữ nguyên người nhận / việc ở `todo` không kiểm; khóa dự án trước khi đếm | dương/âm | tsvc `TestClaim_BlockedWhenWIPFull_CF05`, `TestUpdate_ReassignInProgressChecksNewAssigneeWIP_CF05`; ksvc `TestMove_ManagerMovesAndRecordsHistory_CF04` (khóa dự án) | pass; kit `TestKanbanRepo_ConcurrentMoves_WIPNotExceeded_CF05`, `TestKanbanRepo_LockProjectReturnsCurrentLimit_CF05`; ksvc `TestMove_UsesProjectStateReadUnderLock_CF04_CF05` | TC_KANBAN_004, TC_KANBAN_005 |
| 17 | CF-05: chip WIP `n/giới hạn` của người xem trên bảng | dương | board "Member: có gợi ý quyền, chip WIP của mình…" | pass | TC_KANBAN_007 |
| 18 | R02, D18: việc cha chưa có Story Point bị chặn khi rời nhóm `todo`, sang `in_progress` hay thẳng sang `done` (mở rộng 24/12/2026: `TestMove_R02_ParentWithoutStoryPointCannotFinish`, `TestMove_R02_TodoToDoneWithoutStoryPoint_DB`) → 422 `TASK_STORY_POINT_REQUIRED`, thẻ về cột cũ; việc con, đi tiếp trong `in_progress`, mở lại việc Done và đổi thứ tự không kiểm; lỗi luật/quyền báo trước lỗi SP | dương/âm | kdom `TestCheckStoryPointToStart_R02` (6 ca); ksvc `TestMove_R02_ParentWithoutStoryPointCannotStart` (Manager và Member, không ghi lịch sử, không phát sự kiện), `TestMove_R02_ParentWithStoryPointStarts`, `TestMove_R02_OnlyTodoToInProgressIsChecked`, `TestMove_R02_RuleErrorsReportedFirst`; kapi `TestKanbanAPI_Move_ErrorMapping_CF04_CF05/TASK_STORY_POINT_REQUIRED`; drag "R02: server trả 422 TASK_STORY_POINT_REQUIRED…"; drop `checkDrop` "R02: …" (3 ca: chặn mọi vai trò, không chặn khi có SP/đổi thứ tự/mở lại Done/việc con, thứ tự lỗi luật → SP → WIP); đổi nhóm cột: psvc `TestUpdateColumn_R02_TodoColumnWithTasksCannotEnterInProgress_17` | pass; kit `TestColumnGroupChange_R02_BlockedWhileColumnHasTasks_17` (cột có việc cha thiếu SP, cột chỉ có việc cha đủ SP, cột chỉ có việc con, cột rỗng) và fixture có SP chưa chạy cục bộ ⏳ CI | — |

**Khoảng trống đã biết:** (1) Integration `kit` đã phủ `CountProjectWIP`, `MoveTaskColumn` theo version, `SetTaskPositions`, `task_move_history`, hai lần kéo song song; còn thiếu ca CSDL cho `ck_task_story_point_parent_only`. (2) Client realtime (`useProjectSocket`: backoff, tải lại khi nối lại, bỏ sự kiện cũ) chưa có test riêng; tên test board tiêu chí 11 hứa nhiều hơn nội dung kiểm. (3) `WipLimitControl` chưa có test tương tác. (4) Chưa có E2E Playwright cho hành trình Kanban (đã có checklist tay §4.4 `manual-test-guide.md`). (5) Chưa có AC chính thức UC05 — xem ghi chú đầu mục.

## CF-07 — Công việc con, bình luận, thông báo trong hệ thống (nhánh `feature/subtasks`)

> Chưa có acceptance criteria chính thức cho CF-07 trong `docs/requirements/` (chỉ có `README.md`). Tiêu chí dưới đây lấy từ
> CLAUDE.md §5.4, skill `worktrack-domain`, mục C ngày 2026-11-27 của `docs/decisions.md` và checklist CF-07 trong
> `docs/testing/manual-test-guide.md` §4.5. Không đặt mã AC mới.

Viết tắt: **cdom** = `backend/internal/domain/collab_test.go` · **ssvc** = `backend/internal/application/subtask/service_test.go` ·
**csvc** = `backend/internal/application/comment/service_test.go` · **nsvc** = `backend/internal/application/notification/service_test.go` ·
**tsvc** = `backend/internal/application/task/service_test.go` · **capi** = `backend/internal/transport/httpapi/collab_api_test.go` ·
**cit** = `backend/internal/infrastructure/postgres/collab_integration_test.go` (tag `integration`) ·
**collab** = `frontend/src/features/tasks/components/TaskCollab.test.tsx` · **bell** = `frontend/src/features/notifications/components/NotificationBell.test.tsx`

Trạng thái "pass" = `make test` ngày 2026-11-27 (Go xanh; Vitest 246/246, chạy lại sau khi QA bổ sung tiêu chí 11–12). Integration (`cit` và toàn gói `postgres`) chạy cục bộ trên PostgreSQL Homebrew qua `TEST_DATABASE_URL` (CSDL tạo mới `worktrack_gate_subtasks`) ngày 2026-11-27: xanh.

| # | Tiêu chí | Loại ca | Test | Trạng thái |
|---|---|---|---|---|
| 1 | Việc con do người nhận việc cha (hoặc Manager phụ trách) tạo; kế thừa người nhận, vào nhóm todo; CEO → 403 `SUBTASK_NOT_ALLOWED`, Admin/người ngoài → 404 | dương/âm | cdom `TestCheckSubtaskActor_CF07`; ssvc `TestCreate_CF07`; capi `TestCollabAPI_Subtasks_CF07`, `TestCollabAPI_ErrorMapping_CF07`, `TestCollabAPI_SubtaskTitleBoundary_CF07` (BVA tiêu đề 1/200 ký tự, 200 ký tự có dấu → 201; rỗng/201/mô tả 5001 → 400 trong `TestCollabAPI_BadPathBodyQuery_CF07`); cit (người ngoài → 404); collab "người nhận việc cha thêm việc con…", "lỗi server khi thêm việc con…", "không phải người nhận: ẩn nút thêm…" | pass |
| 2 | Chỉ 1 cấp: cha phải là việc gốc → 422 `SUBTASK_PARENT_NOT_ROOT` (domain + trigger `trg_task_one_level`) | âm | cdom `TestCheckSubtaskParent_CF07`; ssvc `TestCreate_CF07`; cit (tạo cháu bị chặn); collab "chi tiết của một việc con không có khối việc con" | pass |
| 3 | Việc con không có Story Point (CHECK `ck_task_story_point_parent_only`, kể cả ghi thẳng CSDL) | âm | cit `UPDATE task SET story_point` trên con → 23514; `tc_constraints_integration_test.go` TC_TASK_038 (INSERT); collab (POST không gửi Story Point) | pass |
| 4 | Member tự chuyển cột việc con, không qua `workflow_transition`; cột dự án khác → 404; API con không dùng cho việc cha | dương/âm | ssvc `TestMove_CF07`; cit (chuyển tự do, cột dự án khác, việc cha qua API con); collab "chuyển cột việc con của mình qua ô chọn" | pass |
| 5 | Danh sách con + tiến độ "x/y con xong"; xóa có bước xác nhận; xóa lần 2 → 404 | dương/âm | ssvc `TestList_CF07`, `TestDelete_CF07`; cit; collab "hiện danh sách con và tiến độ…", "trạng thái rỗng…", "xóa việc con có bước xác nhận…" | pass |
| 6 | Bình luận 1–2000 ký tự (đếm theo code point, cắt khoảng trắng); rỗng/quá dài → 422 `COMMENT_INVALID`; chỉ Manager/Member là thành viên dự án được viết, CEO/Admin chỉ đọc; cũ nhất trước | dương/âm/biên | cdom `TestNormalizeComment_CF07`, `TestCanComment_CF07`; csvc `TestCreateComment_CF07`, `TestListComments_CF07`; capi `TestCollabAPI_Comments_CF07`, `TestCollabAPI_CommentErrorMapping_CF07` (CEO/Admin viết → 403 `FORBIDDEN`, ngoài dự án → 404, quá dài → 422); cit; collab 4 ca bình luận | pass |
| 7 | Thông báo `task_assigned` khi tạo/đổi người nhận (cùng giao dịch, không tự báo cho mình) | dương/âm | cdom `TestAssignmentRecipient_CF07`; tsvc `TestNotifyAssigned_CF07`; cit | pass |
| 8 | Thông báo `task_commented` cho người nhận và người tạo việc, không trùng, không gửi cho tác giả; trích đoạn ngắn | dương/âm | cdom `TestNotificationRecipients_CF07`, `TestNotificationExcerpt_CF07`; csvc `TestCreateComment_CF07`; cit (hai chiều) | pass |
| 9 | Chuông: đếm chưa đọc, danh sách mới nhất trước, đánh dấu đã đọc từng cái / tất cả; thông báo của người khác → 404 `NOTIFICATION_NOT_FOUND` (IDOR) | dương/âm | nsvc `TestNotifications_CF07`; capi `TestCollabAPI_Notifications_CF07`; cit (thứ tự, IDOR mark-read); bell 8 ca | pass |
| 10 | Loại `review_rejected` hợp lệ trong mô hình và câu hiển thị | dương | cdom `TestNotificationTypeValid_CF07`; bell "mở chuông hiện câu thông báo theo loại…" | pass (luồng kích hoạt thuộc CF-09) |
| 10b | Loại `review_approved` hợp lệ; chuông hiện "Đã được nghiệm thu"; loại lạ hiện câu chung, không hỏng bảng | dương/âm | cdom `TestNotificationTypeValid_CF07`; rit `TestMigration_NotificationReviewApproved_UpDownUp_CF09`; bell "việc được duyệt…", "loại thông báo lạ…" | pass |
| 11 | Đoán lỗi bảo mật: mọi endpoint CF-07 (10 endpoint) không token → 401, không gọi service; mã sai định dạng UUID (việc cha, việc con, cột, thông báo), JSON hỏng/sai kiểu/trường lạ, `unread` ngoài {true,false} → 400 kèm mã lỗi, không gọi service | âm | capi `TestCollabAPI_AllEndpointsRequireLogin_CF07`, `TestCollabAPI_BadPathBodyQuery_CF07` | pass |
| 12 | Đoán lỗi XSS: bình luận/tên/trích đoạn thông báo chứa HTML được lưu và trả nguyên văn (JSON escape `<`), hiển thị dạng chữ, không sinh thẻ `img`/`script` | âm | capi `TestCollabAPI_CommentWithHTMLRoundTrip_CF07`; collab "bình luận chứa HTML hiển thị nguyên văn…"; bell "trích đoạn và tên chứa HTML hiển thị nguyên văn…" | pass |

**Khoảng trống đã biết:** (1) Thông báo `review_rejected` mới có kiểu và câu hiển thị; chỗ phát sinh (từ chối nghiệm thu) thuộc CF-09 `feature/review`. (2) Chưa có E2E Playwright tự động (checklist tay §4.5 `manual-test-guide.md`). (3) Chưa có AC chính thức — xem ghi chú đầu mục. (4) Chuông cập nhật bằng hỏi lại 30 giây/lần, chưa đẩy qua WebSocket.

## CF-08 — Log time trên công việc cha và con (nhánh `feature/logtime`)

> Chưa có acceptance criteria chính thức cho CF-08 trong `docs/requirements/` (chỉ có `README.md`). Tiêu chí dưới đây lấy từ
> CLAUDE.md §5.2 và §5.7, skill `worktrack-domain`, mục C ngày 2026-11-28 của `docs/decisions.md` và checklist CF-08 trong
> `docs/testing/manual-test-guide.md` §4.6. Không đặt mã AC mới. Mã `TC_LOG_1xx` (integration) và `TC_LOG_2xx` (FE) là mã ca kiểm thử, không phải mã AC.

Viết tắt: **ldom** = `backend/internal/domain/timelog_test.go` · **lsvc** = `backend/internal/application/timelog/service_test.go` ·
**lapi** = `backend/internal/transport/httpapi/timelog_api_test.go` ·
**lit** = `backend/internal/infrastructure/postgres/timelog_integration_test.go` (tag `integration`) ·
**lbit** = `backend/internal/infrastructure/postgres/timelog_boundary_integration_test.go` (tag `integration`) ·
**lform** = `frontend/src/features/tasks/model/timeLogForm.test.ts` · **lui** = `frontend/src/features/tasks/components/TimeLog.test.tsx` ·
**card** = `frontend/src/features/kanban/components/TaskCard.test.tsx` · **lvl** = `frontend/src/shared/lib/hoursLevel.test.ts`

Trạng thái "pass" = ngày 2026-11-28: `go test -count=1 ./...` xanh; Vitest 314/314 (28 file); `tsc --noEmit` và eslint sạch; `golangci-lint` (kèm tag integration) 0 lỗi. Integration (`go test -tags=integration ./...`) chạy cục bộ trên PostgreSQL Homebrew qua `TEST_DATABASE_URL` (CSDL `worktrack_it_logtime`): xanh.

| # | Tiêu chí | Loại ca | Test | Trạng thái |
|---|---|---|---|---|
| 1 | Số phút 1–1440 mỗi lần ghi; 0/âm/1441 → 422 `TIME_LOG_MINUTES_INVALID`; CHECK `ck_time_log_minutes` là lưới cuối | dương/âm/biên (BVA 0,1,2 / 1439,1440,1441) | ldom `TestNormalizeTimeLog_CF08`, `TestNormalizeTimeLog_BVAAndErrorGuessing_CF08`; lsvc `TestCreateValidation_CF08`, `TestCreateBoundaryValuesStored_CF08`; lapi `TestTimeLogAPI_ErrorMapping_CF08`, `TestTimeLogAPI_PassesRawMinutesAndEmptyDate_CF08`, `TestTimeLogAPI_BadInput_More_CF08` (1.5 → 400 `INVALID_JSON`); lit (UPDATE −5 → 23514); lbit `TestTimeLog_BoundaryValuesStored_DB_CF08` (TC_LOG_107, 1441 → 23514); lui "số giờ bằng 0 hoặc âm…" | pass |
| 2 | Mô tả bắt buộc 1–500 ký tự, đếm theo code point sau khi cắt khoảng trắng; rỗng/chỉ khoảng trắng/501 → 422 `TIME_LOG_NOTE_INVALID` | dương/âm/biên (0/1/499/500/501, emoji, ZWJ) | ldom `TestNormalizeTimeLog_BVAAndErrorGuessing_CF08`; lsvc `TestCreateValidation_JustOutside_CF08`; lbit TC_LOG_108 (500 emoji lưu nguyên văn); lform `validateTimeLog — biên ghi chú và ngày (QA)` TC_LOG_205–207; lui TC_LOG_212 (501 ký tự không gửi) | pass |
| 3 | FE: ô giờ nhận dấu phẩy/chấm, làm tròn về phút; làm tròn thành 0 bị chặn, vượt 1440 bị chặn; chuỗi lạ không hợp lệ | dương/âm/biên | lform `parseHours (CF-08)`, `parseHours — biên làm tròn (QA)` TC_LOG_201–204 (`0,009`→1, `0,008`→lỗi, `24,005`→1440, `24,01`→lỗi); lui "ghi 1,5 giờ = 90 phút…" | pass |
| 4 | Ngày làm theo giờ VN (UTC+7), mặc định hôm nay, không ở tương lai, không trước ngày tạo việc → 422 `TIME_LOG_DATE_INVALID`; ngày sai định dạng → 400 | dương/âm/biên (nửa đêm VN) | ldom `TestResolveWorkDate_CF08`, `TestResolveWorkDate_VNMidnightBoundary_CF08`; lsvc `TestCreateValidation_JustOutside_CF08`; lapi `TestTimeLogAPI_BadInput_More_CF08` (2026-02-30, kèm giờ), `TestTimeLogAPI_PassesRawMinutesAndEmptyDate_CF08` (`""` = hôm nay); lform "ngày làm không được ở tương lai", TC_LOG_209–210 | pass |
| 5 | Khóa 24 giờ sau Done (đúng 24h vẫn được, 24h+1ns bị khóa) cho cả log và xóa; áp cho con khi cha Done; mốc Done là lần vào nhóm done, đổi cột trong nhóm done không mở lại; mở lại khỏi done thì log được → 409 `TIME_LOG_CLOSED` | chuyển trạng thái/biên | ldom `TestCheckLogWindow_CF08`, `TestCheckLogWindow_Boundaries_CF08`; lsvc `TestCreateDoneWindow_CF08`, `TestCreateDoneWithoutHistoryUsesUpdatedAt_CF08`, `TestCreate_DoneDuringTx_CF08`, `TestCreate_ReopenedAfterDone_CF08`, `TestDelete_MoreCases_CF08`; lit (25h cha và con, done→done); lbit `TestTimeLog_DoneWithin24h_DB_CF08` (TC_LOG_110); lui "việc đã hoàn thành quá 24 giờ: thay form bằng khối khóa" | pass |
| 6 | Người được log: người nhận việc gốc (với con là người nhận của cha) hoặc Manager phụ trách; CEO → 403 `FORBIDDEN`; Member khác cùng dự án → 403 `TIME_LOG_NOT_ALLOWED`; Admin/người ngoài/Manager dự án khác → 404 (chống dò ID); quyền kiểm trước validate và kiểm lại trong giao dịch | bảng quyết định | ldom `TestCheckTimeLogActor_CF08`, `TestCheckTimeLogActor_DecisionTable_CF08`; lsvc `TestCreatePermissions_CF08`, `TestCreate_PermissionCheckedBeforeValidation_CF08`, `TestCreate_AdminForbidden_CF08`, `TestCreate_ReassignedDuringTx_CF08`; lapi `TestTimeLogAPI_ErrorMappingPerEndpoint_CF08`; lbit `TestTimeLog_PermissionMatrix_DB_CF08` (TC_LOG_101–106); lui "CEO chỉ xem…", TC_LOG_211 (403 hiện trong form), TC_LOG_214 (Member không nhận việc không thấy nút) | pass |
| 7 | Chỉ người ghi xóa được log của mình; log người khác → 403; log không tồn tại / đã xóa / ngoài phạm vi → 404 `TIME_LOG_NOT_FOUND` (IDOR) | dương/âm | ldom `TestCheckTimeLogDelete_CF08`; lsvc `TestDelete_CF08`, `TestDelete_MoreCases_CF08`; lapi `TestTimeLogAPI_CreateListDelete_CF08`, `TestTimeLogAPI_ErrorMappingPerEndpoint_CF08`; lit; lui "chỉ xóa được log của chính mình, có xác nhận" | pass |
| 8 | Log được trên cha và con; giờ con cộng lên cha (`actual_minutes`); lịch sử của cha gồm log của con, lịch sử con chỉ của con; mới nhất trước, phân trang | dương | lsvc `TestListIncludesChildren_CF08`, `TestListChildOnlyOwnLogs_CF08`, `TestCreatePublishesRootTask_CF08`; lit; lbit `TestTimeLog_ListPagination_DB_CF08` (TC_LOG_111); lui "chọn việc con làm đích…", "liệt kê log…" | pass |
| 9 | Ghi lỗi nửa chừng không để lại log (rollback) | âm | lsvc `TestCreateRollbackOnStoreError_CF08`, `TestCreateRollback_NoLogLeft_CF08` | pass |
| 10 | Thẻ Kanban/chi tiết: giờ thực tế/dự kiến, mức Không vượt định mức / Vượt nhẹ (< 20%) / Vượt nặng (≥ 20%) | dương/biên (960/961/1151/1152/1153) | lvl `getHoursLevel`; card `Thẻ Kanban — thanh so giờ`, `biên mức giờ (QA)` TC_LOG_215–216; lui "hiện giờ thực tế/ước tính kèm ký hiệu mức" | pass |
| 11 | Đoán lỗi bảo mật: không token / token sai → 401, không gọi service; UUID sai định dạng (task, log, chuỗi SQLi), JSON hỏng/sai kiểu, `pageSize` không phải số → 400 | âm | lapi `TestTimeLogAPI_RequireLogin_CF08`, `TestTimeLogAPI_InvalidToken_Returns401_CF08`, `TestTimeLogAPI_BadInput_CF08`, `TestTimeLogAPI_BadInput_More_CF08` | pass |
| 12 | Đoán lỗi XSS: ghi chú chứa HTML/tiếng Việt/emoji lưu và trả nguyên văn, hiển thị dạng chữ | âm | ldom (HTML giữ nguyên); lapi `TestTimeLogAPI_NoteRoundTrip_CF08`; lbit TC_LOG_109; lform TC_LOG_208; lui TC_LOG_213 | pass |

**Khoảng trống đã biết:** (1) Chưa có AC chính thức. Xem ghi chú đầu mục. (2) Chưa có E2E Playwright tự động, mới có checklist tay §4.6 `manual-test-guide.md`. (3) Khối "Giờ của tôi tuần này" dời sang CF-10 (mục C), chưa test. (4) FE `todayValue` lấy ngày theo giờ máy, server lấy theo giờ VN. Nếu máy người dùng không ở UTC+7 thì quanh nửa đêm hai bên có thể lệch 1 ngày; server vẫn chặn đúng. Chưa có test tái hiện vì chưa phải yêu cầu. (5) `String.prototype.trim` (FE) cắt `﻿`, còn `strings.TrimSpace` (Go) thì không. Với ghi chú chỉ gồm `﻿`, FE báo rỗng còn server chấp nhận. Lệch nhỏ, không ảnh hưởng dữ liệu.

## CF-09 — Nghiệm thu công việc cha (nhánh `feature/review`)

> `docs/requirements/` chưa có acceptance criteria chính thức cho CF-09 (thư mục chỉ có `README.md`). Tiêu chí dưới đây lấy từ
> CLAUDE.md §5.3–§5.5, skill `worktrack-domain` (luồng Kanban và nghiệm thu), mục C ngày 2026-11-28 của `docs/decisions.md` (5 dòng `feature/review`)
> và checklist CF-09 trong `docs/testing/manual-test-guide.md`. Không đặt mã AC mới.

Viết tắt: **rdom** = `backend/internal/domain/review_test.go` · **rsvc** = `backend/internal/application/kanban/review_test.go` ·
**rapi** = `backend/internal/transport/httpapi/review_api_test.go` ·
**rit** = `backend/internal/infrastructure/postgres/review_integration_test.go` (tag `integration`) ·
**rqit** = `backend/internal/infrastructure/postgres/review_qa_integration_test.go` (tag `integration`) ·
**kdom** = `backend/internal/domain/kanban_test.go` ·
**rui** = `frontend/src/features/tasks/components/Review.test.tsx` · **rmod** = `frontend/src/features/tasks/model/review.test.ts` ·
**drag** = `frontend/src/features/kanban/hooks/useBoardDrag.test.tsx`

Trạng thái "pass" = ngày 2026-11-28: `go test -count=1 ./...` xanh; Vitest 346/346 (30 file); `make lint` sạch. Integration (`go test -tags=integration -count=1 ./internal/infrastructure/postgres/`) chạy cục bộ trên PostgreSQL Homebrew qua `TEST_DATABASE_URL` (CSDL `worktrack_gate_review`): xanh.

| # | Tiêu chí | Loại ca | Test | Trạng thái |
|---|---|---|---|---|
| 1 | Cột "Chờ nghiệm thu" = cột `in_progress` có vị trí lớn nhất (bảng cần ≥ 2 cột `in_progress` và ≥ 1 cột `done`); Duyệt → cột `done` đầu tiên, Từ chối → cột `in_progress` đầu tiên; FE khớp backend | EP/biên (bảng rỗng, 1 cột in_progress, thiếu done, 3 cột in_progress, thứ tự mảng lộn) | rdom `TestReviewTargets_CF09`; rsvc `TestReview_BoardWithoutReviewStep_CF09`; rmod `reviewColumnId`, `reviewColumnId — biên (QA)` | pass |
| 2 | Member đưa việc cha vào Chờ nghiệm thu bằng kéo thả thường; còn việc con chưa xong → chỉ cảnh báo (toast, dòng nhắc ở khối Nghiệm thu), không chặn; Duyệt khi con dở vẫn được, việc con không bị đổi cột | dương/âm | rqit `TestReviewRepo_PendingSubtasksDoNotBlock_DB_CF09`; rmod `hasPendingSubtasks`; drag "còn việc con chưa xong: vẫn chuyển, toast cảnh báo…", "việc con đã xong hết: toast thường"; rui "còn việc con chưa xong: chỉ cảnh báo, vẫn cho nghiệm thu" | pass |
| 3 | Duyệt: chuyển sang cột done đầu tiên, version +1, ghi `task_review` (approved, không lý do), `task_move_history`, phát `task.moved`; gửi thông báo `review_approved` cho người nhận và người tạo, trừ người duyệt; lỗi ghi thông báo → rollback (sửa 24/12/2026) | dương/âm | rsvc `TestApprove_ManagerMovesToDoneAndRecords_CF09`, `TestApprove_SelfAssigned_NoNotification_CF09`, `TestApprove_NotificationFailure_RollsBack_CF09`; rit `TestReviewRepo_RejectThenApprove_CF09`; rapi `TestReviewAPI_ApproveAndReject_PassInput_CF09`; rui "Nghiệm thu gửi version và báo toast" | pass |
| 4 | Từ chối: lý do bắt buộc 1–500 ký tự (code point, sau khi cắt khoảng trắng, giữ xuống dòng); rỗng/chỉ khoảng trắng/501 → 422 `REVIEW_REASON_INVALID`; > 2000 ký tự chặn ở HTTP → 400; CHECK `ck_task_review_reason`/`ck_task_review_decision` là lưới cuối | dương/âm/biên (0/1/500/501, 2000/2001, chữ có dấu) | rdom `TestNormalizeReviewReason_CF09`; rsvc `TestReject_InvalidReason_CF09`; rapi `TestReviewAPI_ErrorMapping_CF09`, `TestReviewAPI_ReasonLengthGuard_CF09`; rqit `TestReviewRepo_CheckConstraints_DB_CF09`; rui "Từ chối không có lý do…", "lý do chỉ có khoảng trắng…", "lý do 501 ký tự…", "lý do đúng 500 ký tự…" | pass |
| 5 | Từ chối: về cột in_progress đầu tiên ở vị trí 0, ghi `task_review` (rejected + lý do), thông báo `review_rejected` cho người nhận và người tạo (bỏ trùng, bỏ Manager; không có ai → không ghi); lỗi ghi thông báo → rollback toàn bộ | dương/âm | rsvc `TestReject_MovesBackWithReasonAndNotifies_CF09`, `TestReject_NotificationRecipients_CF09`, `TestReject_NotificationFailureRollsBack_CF09`; rit (thông báo thật trong CSDL); rui "Từ chối kèm lý do gửi version + reason và báo toast" | pass |
| 6 | Chỉ Manager phụ trách được nghiệm thu: Manager khác/Member/CEO → 403 `FORBIDDEN`; Admin/người ngoài → 404 `TASK_NOT_FOUND`; quyền kiểm trước lý do; kiểm lại Manager trong giao dịch; FE ẩn nút với người không phụ trách | bảng quyết định | rdom `TestCanReview_CF09`; rsvc `TestReview_OnlyResponsibleManager_CF09`, `TestReview_AdminNotFound_CF09`, `TestReview_ManagerChangedBeforeLock_CF09`, `TestReject_PermissionCheckedBeforeReason_CF09` (quyền kiểm trước lý do); rqit `TestReviewRepo_RoleDecisionTable_DB_CF09`; rapi `TestReviewAPI_ErrorMapping_ApproveAndList_CF09`; rui "%s không thấy nút nghiệm thu" (member, ceo), "Manager không phụ trách dự án không thấy nút…", "server từ chối (403)…" | pass |
| 7 | Chỉ nghiệm thu việc cha đang ở cột Chờ nghiệm thu: ở cột khác → 409 `TASK_NOT_IN_REVIEW`; việc con → 404 | âm (chuyển trạng thái) | rsvc `TestReview_TaskNotInReviewColumn_CF09`, `TestReview_SubtaskNotFound_CF09`; rit (Duyệt sau khi đã Từ chối); rui "việc chưa ở cột chờ nghiệm thu: không có nút" | pass |
| 8 | Dùng lại luật chuyển cột Kanban: `workflow_transition` thiếu luật → 422 `TRANSITION_NOT_ALLOWED` và rollback; version lệch → 409 `TASK_VERSION_CONFLICT`, không ghi gì; WIP đầy không chặn Duyệt/Từ chối (không vào thêm in_progress); Member không tự kéo sang Done | âm/biên | rsvc `TestReview_UsesKanbanTransitionRules_CF09`, `TestReview_VersionConflict_CF09`, `TestReview_WIPFullDoesNotBlock_CF09`; rqit `TestReviewRepo_StaleVersion_DB_CF09`; kdom `TestCheckMove_CF04` (Member vào nhóm done); rapi `TestReviewAPI_ErrorMapping_ApproveAndList_CF09`; rui "Nghiệm thu bị xung đột…" | pass |
| 9 | Chuyển trạng thái đầy đủ: Chờ nghiệm thu → Từ chối → Member đưa lại → Duyệt; bấm Duyệt hai lần chỉ ghi một lần | chuyển trạng thái/đoán lỗi | rsvc `TestReview_RejectThenResubmitThenApprove_CF09`, `TestApprove_DoubleSubmit_CF09`; rit (đếm 5 dòng `task_move_history`) | pass |
| 10 | Lịch sử nghiệm thu: mới nhất trước, có tên người duyệt, lý do; cột còn lịch sử nghiệm thu không xóa được → 409 `COLUMN_HAS_REVIEWS`; ai xem được việc thì xem được (Member, CEO), Admin/người ngoài → 404; FE hiện badge, câu rỗng, khối lỗi | dương/âm | rsvc `TestReviews_History_CF09`, `TestReviews_CEOCanReadHistory_CF09`; rit (thứ tự, `reviewerName`, xóa cột Chờ nghiệm thu → `ErrColumnHasReviews`); rqit (CEO đọc được, Admin 404); rapi `TestReviewAPI_List_ReturnsHistory_CF09`; rui "hiện badge quyết định và lý do từ chối", "chưa có lần nghiệm thu nào…", "lỗi tải lịch sử…" | pass |
| 11 | Đoán lỗi bảo mật: 3 endpoint không token → 401; id sai định dạng, thiếu/0 version, JSON hỏng → 400, không gọi service | âm | rapi `TestReviewAPI_RequiresLogin_CF09`, `TestReviewAPI_BadRequests_CF09`, `TestReviewAPI_ListBadID_CF09` | pass |
| 12 | Đoán lỗi XSS: lý do chứa HTML hiển thị nguyên văn, không sinh thẻ `img`/`script` | âm | rui "lý do chứa HTML hiển thị nguyên văn trong lịch sử…" | pass |

**Khoảng trống đã biết:** (1) Chưa có AC chính thức. Xem ghi chú đầu mục. (2) Chưa có E2E Playwright tự động. (3) `COLUMN_HAS_REVIEWS` mới có ca ở tầng repo, chưa có ca API/FE khi Manager xóa cột. (4) `task.moved` sau nghiệm thu chưa có test WebSocket hai trình duyệt (dựa vào test Kanban). (5) Tỷ lệ làm lại tính từ `task_review` thuộc CF-10/11, chưa test.

## CF-10, CF-11 — Báo cáo hiệu suất và Dashboard (nhánh `feature/reports`)

> `docs/requirements/` chưa có acceptance criteria chính thức cho CF-10/CF-11. Tiêu chí dưới đây lấy từ
> CLAUDE.md §5.2, §5.7–§5.8, skill `worktrack-domain` (công thức báo cáo), mục C ngày 2026-11-28 của `docs/decisions.md` (các dòng `feature/reports`)
> và checklist CF-10, CF-11 trong `docs/testing/manual-test-guide.md` §4.8. Không đặt mã AC mới.

Viết tắt: **pdom** = `backend/internal/domain/report_test.go` · **psvc** = `backend/internal/application/report/service_test.go` ·
**papi** = `backend/internal/transport/httpapi/report_api_test.go` ·
**pit** = `backend/internal/infrastructure/postgres/report_integration_test.go` (tag `integration`) ·
**pui** = `frontend/src/features/reports/components/ProjectReport.test.tsx` · **cui** = `frontend/src/features/reports/components/CompanyDashboard.test.tsx` ·
**wui** = `frontend/src/features/reports/components/WeekHours.test.tsx`

Trạng thái "pass" = ngày 2026-11-28: xem `docs/gates/feature-reports.md` (lệnh và số liệu thật của lần chạy gate).

| # | Tiêu chí | Loại ca | Test | Trạng thái |
|---|---|---|---|---|
| 1 | KPI 3: báo cáo khớp 100% bảng tính tay trên 32 công việc gốc (tổng, từng người, từng dòng) — `docs/testing/kpi3-report-fixture.md` | dương (dữ liệu mẫu) | pdom `TestBuildProjectReport_KPI3` | pass |
| 2 | Tuân thủ hạn = đúng hạn ÷ tổng việc Done, so theo ngày lịch giờ VN; Done không hạn vào mẫu, chưa xong không vào; mẫu = 0 → "—" | EP/biên (23:30 và 00:30 giờ VN, Done đúng ngày hạn) | pdom `TestReportTaskDeadline_VNDate`, `TestReportTaskOverdue`, `TestSummarizeTasks_EmptyHasNilPercents` | pass |
| 3 | Mức giờ: ≤ dự kiến → ok; vượt < 20% → warn; ≥ 20% → bad; khớp `getHoursLevel` ở FE | biên (đúng bằng, vượt 1 phút, ngay dưới 20%, đúng 20%, dự kiến 0 có/không giờ) | pdom `TestHoursLevelOf_B5` | pass |
| 4 | Chỉ công việc gốc; giờ việc con cộng lên cha (`task_view.actual_minutes`) | dương | pit `TestReport_RepoAndService_CF10_CF11` (cha + con, log 90 + 30 → 120 phút) | pass |
| 5 | Tỷ lệ làm lại tính từ `task_review` (việc từng bị Từ chối) | dương | pdom `TestBuildProjectReport_KPI3`; pit `TestReport_RepoAndService_CF10_CF11` | pass |
| 6 | Quyền báo cáo dự án: Manager phụ trách, CEO → 200; Member → 403 `FORBIDDEN`; Admin/người ngoài → 404 `PROJECT_NOT_FOUND`; không token → 401; id sai → 400 | bảng quyết định | psvc `TestProjectReportAuthz`, `TestProjectReportStoreError`; papi `TestReportAPI_Project_OK_CF10`, `TestReportAPI_Errors_CF10_CF11`; pui "server từ chối (403)…" | pass |
| 7 | Dashboard công ty chỉ CEO; tổng tính lại từ toàn bộ việc, không lấy trung bình các dự án | bảng quyết định/dương | psvc `TestCompanyReportOnlyCEO`; pdom `TestBuildCompanyReport_RecomputesFromTasks`; papi `TestReportAPI_CompanyAndWeek_OK_CF11`; cui "hiện tổng…", "server từ chối (403)…" | pass |
| 8 | CEO chỉ xem: không endpoint ghi (POST/PUT/PATCH/DELETE bị từ chối), UI không có nút ghi, có khối "chỉ để theo dõi" | âm | papi `TestReportAPI_NoWriteEndpoints_CF11`; cui "không có nút thao tác ghi nào trong vùng nội dung" | pass |
| 9 | Giờ của tôi tuần này: thứ Hai–Chủ nhật giờ VN, mục tiêu 40 giờ; chỉ Manager/Member thấy widget, Admin/CEO không gọi API | biên (đầu/cuối tuần)/bảng quyết định | pdom `TestWeekRange_MondayToSundayVN`; psvc `TestMyWeek`; papi `TestReportAPI_CompanyAndWeek_OK_CF11`; wui "%s thấy giờ đã ghi trên mục tiêu", "%s không có widget và không gọi API" | pass |
| 10 | Trạng thái màn hình: một dự án chọn sẵn / nhiều dự án yêu cầu chọn / rỗng / lỗi có Thử lại | EP | pui "một dự án thì chọn sẵn…", "nhiều dự án thì yêu cầu chọn dự án", "không có dự án…", "dự án chưa có công việc…", "lỗi server…"; cui "chưa có dự án…", "lỗi server…" | pass |

Mục này đóng khoảng trống (5) của CF-09 (tỷ lệ làm lại) và khoảng trống (3) của CF-08 (widget giờ tuần).

**Khoảng trống đã biết:** (1) Chưa có AC chính thức. Xem ghi chú đầu mục. (2) Chưa có E2E Playwright tự động. (3) Integration cần PostgreSQL cục bộ qua `TEST_DATABASE_URL` (không có Docker). (4) Chưa có artboard 07/08/09 trong repo; giao diện theo `docs/design/design-system.md` (mục C).

## CF-12 — Trợ lý AI: phân rã yêu cầu, gợi ý người nhận (nhánh `feature/ai`)

> `docs/requirements/` chưa có acceptance criteria chính thức cho CF-12. Tiêu chí dưới đây lấy từ
> CLAUDE.md §5.3–§5.4, §5.9, skill `worktrack-domain` (mục AI), mục C ngày 2026-11-29 của `docs/decisions.md` (các dòng `feature/ai`)
> và checklist CF-12 trong `docs/testing/manual-test-guide.md` §4.9. Không đặt mã AC mới.

Viết tắt: **adom** = `backend/internal/domain/ai_test.go` · **asvc** = `backend/internal/application/ai/service_test.go` ·
**gcli** = `backend/internal/infrastructure/gemini/client_test.go` · **gfake** = `backend/internal/infrastructure/gemini/fake_test.go` ·
**aapi** = `backend/internal/transport/httpapi/ai_api_test.go` · **cfg** = `backend/cmd/api/config_test.go` ·
**ait** = `backend/internal/infrastructure/postgres/ai_integration_test.go` (tag `integration`) ·
**aui** = `frontend/src/features/tasks/components/AiAssistant.test.tsx`

Trạng thái "pass" = ngày 2026-11-29: `make test` (Go + Vitest 35 file / 381 ca) và
`go test -tags=integration -run 'CF12|AI' ./internal/infrastructure/postgres/` trên PostgreSQL cục bộ (`TEST_DATABASE_URL`). Ca gắn "(QA)" do QA bổ sung.

| # | Tiêu chí | Loại ca | Test | Trạng thái |
|---|---|---|---|---|
| 1 | Kết quả AI là bản xem trước: phân rã không ghi công việc; chỉ bấm Chấp nhận mới tạo công việc cha (có Story Point, chưa người nhận); gợi ý người nhận không tự giao | dương | asvc `TestDecomposeSuccessRedactsAndLogs` (service chỉ trả bản nháp); aapi `TestAIAPI_Decompose_OK_CF12`, `TestAIAPI_Suggest_OK_CF12`; aui "hiện bản xem trước, chưa ghi gì; Chấp nhận tạo từng công việc…", "Manager xem 3 người kèm lý do, Chấp nhận giao việc…" (0 PUT trước khi bấm) | pass |
| 2 | Sửa / Bỏ qua / Dừng: đổi tên, SP, bỏ mục; tên trống → chặn; Bỏ qua và Dừng quay về ô nhập, giữ yêu cầu | dương/âm | aui "Sửa: đổi tên, Story Point và bỏ một đề xuất…", "Sửa để trống tên…", "Bỏ qua: quay lại ô nhập…", "Dừng khi đang chờ AI…" | pass |
| 3 | Chấp nhận tạo tuần tự; lỗi giữa chừng → dừng, báo số đã tạo, giữ mục còn lại; bấm lại không tạo trùng | âm/đoán lỗi | aui "tạo lỗi giữa chừng: báo số đã tạo, giữ việc còn lại, bấm lại không tạo trùng (QA)" | pass |
| 4 | Yêu cầu 10–5000 ký tự sau khi cắt khoảng trắng (backend đếm theo ký tự, tiếng Việt có dấu); ngoài miền → 422 `AI_REQUIREMENT_INVALID`, không gọi AI, không ghi log; FE chặn trước | EP/BVA (rỗng, 9, 10, 5000, 5001) | adom `TestNormalizeAIRequirement`; asvc `TestDecomposeInvalidRequirementNoCall`; aapi `TestAIAPI_Errors_CF12` ("yêu cầu quá ngắn", "thiếu requirement"); aui "yêu cầu quá ngắn…", "yêu cầu đúng 10 ký tự… (biên dưới) (QA)", "yêu cầu 9 ký tự kèm khoảng trắng… (QA)", "yêu cầu 5001 ký tự… (QA)" | pass |
| 5 | Đầu ra phân rã hợp lệ: 1–15 việc, tiêu đề 1–200 ký tự, SP thuộc thang Fibonacci; sai → thử lại đúng 1 lần, vẫn sai → 502 `AI_BAD_OUTPUT` | EP/BVA (0/15/16 việc, SP 0/4/21, tiêu đề rỗng/201) | adom `TestValidateAIDraftTasks`; asvc `TestDecomposeRetriesOnceOnBadOutput`; gcli `TestDecomposeParsesStructuredOutput`, `TestDecomposeBadOutput`; gfake `TestFakeDecomposeProducesValidDrafts`, `TestFakeDecomposeLongTextIsShortened`; aapi "AI trả sai" | pass |
| 6 | Gợi ý người nhận: tối đa 3 người kèm lý do và tải hiện tại (số việc gốc đang làm, phút tuần này); bỏ mã người lạ, trùng, lý do rỗng; không còn ai → thử lại 1 lần rồi 502 | EP/biên (3, 4 → cắt 3, 0 hợp lệ) | adom `TestResolveAISuggestions`; asvc `TestSuggestAnonymizesAndMapsBack`, `TestSuggestRetriesWhenAllRefsInvalid`; gcli `TestSuggestBadOutput`, `TestEmptyCandidatesIsBadOutput`; gfake `TestFakeSuggestPicksLeastLoaded`; ait `TestAIRepo_LogUsageAndCandidates_CF12` (kỹ năng, 1 việc đang làm, 45 phút, khoảng tuần khác = 0); aui "Manager xem 3 người kèm lý do…" | pass |
| 7 | Dự án không có ứng viên → 409 `AI_NO_CANDIDATES`, không gọi AI; FE báo câu tiếng Việt, không giao việc | âm | asvc `TestSuggestNoCandidates`; aapi "không có ứng viên"; aui "dự án không có ứng viên (409)… (QA)" | pass |
| 8 | Chỉ Manager phụ trách dự án: Member/CEO → 403 `FORBIDDEN`; Admin, Manager ngoài dự án → 404; quyền kiểm trước khi gọi AI; FE ẩn nút với Member/CEO | bảng quyết định | asvc `TestDecomposeAuthz`, `TestSuggestAuthz`; aapi "member phân rã", "ngoài dự án", "việc không thấy"; aui "%s không thấy nút Phân rã bằng AI" (member, ceo), "%s không thấy nút Gợi ý người nhận" (member, ceo — ceo do QA thêm) | pass |
| 9 | Gợi ý người nhận chỉ cho công việc gốc: việc con → 422 `SUBTASK_PARENT_NOT_ROOT` | âm | asvc `TestSuggestAuthz` ("việc con → không gợi ý"); aapi "việc con" | pass |
| 10 | Mỗi lần gọi mô hình (kể cả lần thử lại) ghi một dòng `ai_usage_log` (người gọi, dự án, loại, model, `duration_ms`, thành công/mã lỗi); ghi log lỗi → báo lỗi; bị chặn trước khi gọi → không có dòng | dương/âm | asvc `TestDecomposeSuccessRedactsAndLogs`, `TestDecomposeRetriesOnceOnBadOutput` (2 dòng), `TestDecomposeTimeout`, `TestDecomposeLogFailureIsError`, `TestDecomposeInvalidRequirementNoCall`, `TestSuggestNoCandidates`; ait `TestAIRepo_LogUsageAndCandidates_CF12` | pass |
| 11 | Có timeout (mặc định 15s, phải < 30s); hết giờ → 504 `AI_TIMEOUT`, không thử lại; dịch vụ lỗi → 503 `AI_UNAVAILABLE`, không thử lại; FE hiện câu tiếng Việt | biên (30s bị từ chối)/âm | cfg `TestLoadConfig_Defaults`, `TestLoadConfig_Invalid_ReturnsError_CF01` (AI_TIMEOUT âm, sai định dạng, 30s); asvc `TestDecomposeTimeout`, `TestDecomposeRetriesOnceOnBadOutput` ("dịch vụ lỗi không thử lại", "lỗi lạ coi như unavailable"); gcli `TestAPIErrorIsUnavailable`, `TestDeadlineKeepsContextError`; gfake `TestFakeRespectsCanceledContext`; aapi "AI quá giờ", "AI không sẵn sàng"; aui "AI quá thời gian (504)…" | pass |
| 12 | Không gửi dữ liệu cá nhân ra ngoài: email/số điện thoại bị che; ứng viên gửi dưới mã `U1..Un`, backend ánh xạ ngược | dương/âm (số ngắn, ngày không bị che) | adom `TestRedactSensitive`; asvc `TestDecomposeSuccessRedactsAndLogs`, `TestSuggestAnonymizesAndMapsBack`; gcli `TestSuggestParsesAndPromptHasNoPersonalData` | pass |
| 13 | Không có `GEMINI_API_KEY` → adapter giả lập, vẫn chạy end-to-end; adapter thật cần key và model | EP | gcli `TestNewRequiresKeyAndModel`; gfake (4 ca) | pass |
| 14 | Đoán lỗi HTTP: không token → 401; id sai, JSON hỏng → 400 | âm | aapi `TestAIAPI_Errors_CF12` ("chưa đăng nhập…", "JSON sai", "projectID sai", "taskID sai") | pass |

**Khoảng trống đã biết:** (1) Chưa có AC chính thức. Xem ghi chú đầu mục. (2) Chưa có E2E Playwright tự động. (3) Chưa có ca tự động khẳng định `ai_usage_log` không có cột prompt/kết quả (mục C) — mới kiểm thủ công (manual-test-guide §4.9 SQL). (4) `ait` chưa có việc con trong dữ liệu nên chưa chứng minh "việc con không tính vào số việc đang làm". (5) Ca CEO 403 ở tầng API dùng service giả; bảng quyết định vai trò chỉ có ở tầng service. (6) FE đếm độ dài yêu cầu bằng `String.length` (UTF-16), backend đếm theo ký tự: với emoji, FE có thể chặn yêu cầu mà backend chấp nhận (FE chặt hơn, không lọt dữ liệu sai) — chưa có ca. (7) KPI 4 (≥ 95% lần phân rã < 10 giây) chỉ đo được với key thật, chưa có số liệu.

## CF-13 — Chu kỳ làm việc Scrumban, bản tối thiểu (UC13, YCCN-21, R07) — nhánh `fix/cf13-chu-ky` (backend)

> Tiêu chí lấy từ yêu cầu 21/12/2026 và dòng CF-13 mục A, các dòng `fix/cf13-chu-ky` mục C của `docs/decisions.md`. Không đặt mã AC mới.
> Giao diện (tab "Chu kỳ", ô chọn chu kỳ ở Báo cáo) và Vitest thuộc nhánh `fix/cf13-giao-dien` — bảng thứ hai bên dưới.

Viết tắt: **sdom** = `backend/internal/domain/sprint_test.go` · **ssvc** = `backend/internal/application/sprint/service_test.go` ·
**rsvc** = `backend/internal/application/report/service_test.go` · **sapi** = `backend/internal/transport/httpapi/sprint_api_test.go` ·
**sit** = `backend/internal/infrastructure/postgres/sprint_integration_test.go` (tag `integration`)

Trạng thái "pass" = ngày 2026-12-21: `go test ./...` và `go test -tags=integration ./...` trên PostgreSQL cục bộ (`TEST_DATABASE_URL`).

| # | Tiêu chí | Loại ca | Test | Trạng thái |
|---|---|---|---|---|
| 1 | Chỉ chuyển planned → active → closed; mọi chuyển khác → 409 `SPRINT_INVALID_TRANSITION` | chuyển trạng thái | sdom `TestSprint_Transitions_CF13`; ssvc `TestSprintService_Lifecycle_CF13`; sapi `TestSprintAPI_Errors_CF13` ("chuyển sai") | pass |
| 2 | Tên 1–100 ký tự (rỗng/khoảng trắng bị từ chối), mục tiêu ≤ 500 ký tự, ngày kết thúc không trước ngày bắt đầu (bằng nhau được) → 422 | EP/BVA | sdom `TestNewSprint_Validation_CF13`; ssvc `TestSprintService_CreateValidation_CF13`; sapi "tên rỗng", "ngày sai", "thiếu ngày"; sit CHECK `ck_sprint_dates`, `ck_sprint_status` | pass |
| 3 | R07: mỗi dự án tối đa một chu kỳ active → 409 `SPRINT_ALREADY_ACTIVE`, kiểm ở service và chặn bằng chỉ mục `ux_sprint_one_active` khi hai lần bấm cùng lúc; dự án khác không ảnh hưởng; kết thúc chu kỳ cũ thì kích hoạt được chu kỳ mới | đoán lỗi/đồng thời | ssvc `TestSprintService_ActivateAlreadyActive_CF13`; sit `TestSprint_OneActivePerProject_Integration_CF13` (service, repo bỏ qua service, SQL thô) | pass |
| 4 | Quyền: Manager phụ trách tạo/kích hoạt/kết thúc; Member thuộc dự án, CEO xem được, ghi → 403; Admin, Manager khác, người ngoài → 404 | bảng quyết định | ssvc `TestSprintService_Permissions_CF13`; sapi `TestSprintAPI_Errors_CF13`; sit (Member tạo → 403) | pass |
| 5 | Dự án đã hoàn thành/hủy: tạo, kích hoạt → 409 `PROJECT_CLOSED`; kết thúc vẫn được | âm | ssvc `TestSprintService_ProjectClosed_CF13`; sapi "dự án đã đóng" | pass |
| 6 | Chu kỳ của dự án khác coi như không có → 404 `SPRINT_NOT_FOUND`; xóa dự án xóa chu kỳ | âm | ssvc (dự án khác), sit (Close chéo dự án, ON DELETE CASCADE); sapi "chu kỳ không có" | pass |
| 7 | Mỗi lần tạo/kích hoạt/kết thúc ghi `activity_log` (entity `sprint`) trong cùng transaction; bị chặn thì không ghi | dương/âm | ssvc `TestSprintService_Lifecycle_CF13`, `TestSprintService_ActivateAlreadyActive_CF13`; sit (5 dòng) | pass |
| 8 | Báo cáo CF-10 `sprint_id`: chỉ việc gốc có mốc Done (task_move_history, giờ VN) trong [start, end]; chu kỳ đang chạy tới hôm nay; chu kỳ đã đóng sớm tới ngày đóng thật (việc Done sau đó chỉ thuộc chu kỳ sau); không `sprint_id` giữ hành vi cũ; công thức không đổi | EP/BVA (biên 00:30/23:30 giờ VN) | sdom `TestSprint_ReportPeriod_CF13`; rsvc `TestProjectReport_SprintPeriod_CF13`; sit `TestProjectReport_SprintFilter_Integration_CF13` (tính tay: Done 2, SP 11; toàn dự án Done 4, SP 18), `TestProjectReport_SprintClosedEarly_Integration_CF13` (S1 đóng sớm 05/12, S2 chạy từ 06/12: việc Done 08/12 chỉ ở S2) | pass |
| 9 | `sprint_id` sai định dạng → 400 `SPRINT_ID_INVALID`; kèm `from`/`to` → 400 `SPRINT_PERIOD_CONFLICT`; Member vẫn 403; CEO xem được; báo cáo công ty bỏ qua `sprint_id` | âm | sapi `TestReportAPI_SprintID_CF13`; rsvc, sit (Member 403, CEO xem) | pass |
| 10 | Đoán lỗi HTTP: không token → 401; projectID/sprintID sai → 400; hình dạng JSON | âm | sapi `TestSprintAPI_Errors_CF13`, `TestSprintAPI_HappyPaths_CF13`, `TestSprintAPI_ResponseShape_CF13` | pass |

### CF-13 giao diện — nhánh `fix/cf13-giao-dien`

Viết tắt: **spanel** = `frontend/src/features/projects/components/SprintsPanel.test.tsx` ·
**prep** = `frontend/src/features/reports/components/ProjectReport.test.tsx` (khối "Báo cáo theo chu kỳ (CF13)") ·
**fmt** = `frontend/src/shared/lib/format.test.ts`

Trạng thái "pass" = ngày 2026-12-21: `npx vitest run` (49 file, 614 ca) cùng `npm run lint`, `npm run typecheck`, `npm run format:check`.

| # | Tiêu chí | Loại ca | Test | Trạng thái |
|---|---|---|---|---|
| 11 | Tab "Chu kỳ" ai xem được dự án đều thấy: tên, mục tiêu (trống → "Chưa ghi mục tiêu"), khoảng ngày, badge Kế hoạch/Đang chạy/Đã kết thúc; rỗng và lỗi tải có trạng thái riêng | dương/trạng thái màn hình | spanel "Manager phụ trách thấy bảng…", "chưa có chu kỳ", "lỗi tải danh sách"; fmt `formatDateRange` | pass |
| 12 | Chỉ Manager phụ trách thấy Tạo/Kích hoạt/Kết thúc; Member và CEO không thấy nút, không có cột Thao tác (server vẫn chặn 403, tiêu chí 4) | bảng quyết định | spanel "member/ceo chỉ xem" | pass |
| 13 | Form tạo kiểm ở giao diện như domain (tên chuẩn hóa khoảng trắng, ngày kết thúc không trước ngày bắt đầu) và gửi đúng body; thành công có toast | EP/BVA | spanel "tạo chu kỳ: kiểm ngày ở form rồi gửi đúng body" | pass |
| 14 | Đã có chu kỳ chạy thì khóa Kích hoạt kèm lý do; server trả 409 `SPRINT_ALREADY_ACTIVE` thì hiện câu tiếng Việt của server; kích hoạt xong làm mới danh sách | âm/chuyển trạng thái | spanel "Manager phụ trách…", "kích hoạt: 409…", "kích hoạt thành công…" | pass |
| 15 | Kết thúc phải xác nhận trước rồi mới gọi API; dự án đã đóng: ẩn Tạo, khóa Kích hoạt kèm lý do, vẫn cho Kết thúc | dương/âm | spanel "kết thúc phải xác nhận…", "dự án đã hoàn thành…" | pass |
| 16 | Báo cáo: ô "Chu kỳ" mặc định chu kỳ đang chạy (gửi `sprint_id`, không gửi from/to, ẩn bộ lọc ngày, không gọi bản toàn dự án trước); "Toàn dự án" bỏ `sprint_id`, hiện lại bộ lọc ngày; không có chu kỳ chạy → mặc định "Toàn dự án"; dự án chưa có chu kỳ → không hiện ô chọn | EP/chuyển trạng thái | prep 4 ca CF13 | pass |

**Khoảng trống đã biết:** (1) Chưa có giao diện và Vitest (nhánh 2). (2) Phần Down của migration chưa chạy thử (lệnh `make migrate-down` bị chặn trong cấu hình). (3) Ca đồng thời ở sit mô phỏng bằng ghi thẳng qua repo, chưa chạy hai goroutine thật. (4) Chưa có E2E.

## Nhánh `feature/csdl-chuan-hoa` — nhãn theo dự án (CF-06), nhật ký thao tác (YCPCN-15), khóa/mở tài khoản (CF-01), ràng buộc CSDL (CF-03, CF-05, CF-08)

> Chưa có AC chính thức trong `docs/requirements/` → tiêu chí lấy từ quyết định ngày 2026-12-12 ở `docs/decisions.md`
> và nhật ký AI `docs/ai-log/entries/2026-12-12-0*.md`. Không đặt mã AC mới.
> Dòng 10 của mục CF-06 (nhãn: chỉ Admin/CEO ghi) nay chỉ còn đúng cho **nhãn chung**; nhãn riêng theo dự án xem bên dưới.

Viết tắt: **lsvc** = `backend/internal/application/label/label_test.go` · **lit** = `.../postgres/label_project_scope_integration_test.go` ·
**lock** = `backend/internal/application/account/lock_test.go` · **prof** = `.../account/profile_test.go` · **api** = `.../httpapi/auth_api_test.go` ·
**asvc** = `backend/internal/application/activity/service_test.go` · **aapi** = `.../httpapi/activity_api_test.go` · **ait** = `.../postgres/activity_log_integration_test.go` ·
**act-*** = các file `activity_test.go` / `TestActivityLog_*` ở task, project, kanban, subtask, comment, timelog ·
**tam** = `.../postgres/task_assignee_member_integration_test.go` · **pmm** = `.../postgres/project_manager_member_integration_test.go` ·
**tlr** = `.../postgres/subtask_timelog_restrict_integration_test.go` · **sst** = `.../subtask/service_test.go` · **capi** = `.../httpapi/collab_api_test.go` ·
**plp** = `frontend/src/features/tasks/components/ProjectLabelsPanel.test.tsx` · **tpanel** = `.../ProjectTasksPanel.test.tsx` ·
**lud** = `frontend/src/features/admin/components/LockUserDialog.test.tsx` · **lr** = `frontend/src/features/admin/model/lockRules.test.ts`

Trạng thái "pass" = ngày 2026-12-12: `go test ./...`, `go test -tags=integration ./...` (PostgreSQL dev qua `TEST_DATABASE_URL`), Vitest 5 file liên quan (48 ca).

| # | Tiêu chí | Loại ca | Test | Tầng | Trạng thái |
|---|---|---|---|---|---|
| 1 | Nhãn dự án: ai xem được dự án thì đọc nhãn khả dụng (riêng + chung, không lẫn nhãn dự án khác); dự án không thấy → 404 | dương/âm | lsvc `TestProjectLabels_ManagerCRUDAndScope_CF06` (Member đọc), `TestProjectLabels_UnknownProject_CF06`; lit `TestLabelProjectScope_Integration_CF06`; plp "Manager phụ trách thấy tab Nhãn…", "chỉ có nhãn chung…", "tải lỗi…" | unit/integration/FE | pass |
| 2 | Ghi nhãn dự án chỉ Manager phụ trách; Manager khác/Admin/CEO/Member → 403, store không bị gọi | bảng quyết định | lsvc `TestProjectLabels_OnlyOwningManagerWrites_CF06` | unit | pass |
| 3 | Tên nhãn: cắt/gộp khoảng trắng, 1–100 ký tự; trùng tên trong cùng phạm vi (không phân biệt hoa thường) → 409; cùng tên khác phạm vi được | EP/BVA | lsvc `TestProjectLabels_ManagerCRUDAndScope_CF06` ("  bug ", "BUG"); lit (Gấp/gấp/GẤP); plp "thêm nhãn… cắt khoảng trắng", "tên trống báo lỗi…" | unit/integration/FE | pass (thiếu ca 100/101 ký tự, chỉ khoảng trắng ở BE cho nhãn dự án) |
| 4 | Không sửa/xóa nhãn chung hoặc nhãn dự án khác qua đường dự án → 404; gắn nhãn dự án khác vào việc → 422 `LABEL_OTHER_PROJECT` + trigger `ck_task_label_same_project` | âm/IDOR | lsvc `TestProjectLabels_ManagerCRUDAndScope_CF06`; lit `TestLabelProjectScope_Integration_CF06` | unit/integration | pass (thiếu ca API) |
| 5 | Nhãn đang gắn không xóa được → 409; xóa dự án xóa nhãn riêng, giữ nhãn chung | âm/dương | lsvc `TestProjectLabels_ManagerCRUDAndScope_CF06`; lit; plp "nhãn đang gắn… không cho xóa", "nhãn chưa dùng thì xóa được…" | unit/integration/FE | pass |
| 6 | Form việc: ô chọn nhãn 2 nhóm, lọc theo nhãn riêng | dương | tpanel "form tạo việc: ô chọn nhãn chia 2 nhóm…", "…không hiện nhóm Nhãn dự án", "lọc theo nhãn riêng…" | FE | pass |
| 7 | Endpoint `/projects/{id}/labels` (GET/POST/PATCH/DELETE): 401, 400 UUID sai, mã lỗi HTTP | âm | — | API | **THIẾU** |
| 8 | YCPCN-15: thao tác chính ghi `activity_log` trong cùng transaction; lỗi/rollback → không có dòng | dương/âm | act-task `TestActivityLog_Tasks_YCPCN15`, `TestActivityLog_TaskErrorWritesNothing_YCPCN15`; act-project `TestActivity_ProjectCreateUpdateWIP`, `TestActivity_ProjectMembers`, `TestActivity_BoardConfig`, `TestActivity_ProjectCreateRollback`; kanban `TestActivityLog_Move_YCPCN15`, `TestActivityLog_MoveErrorWritesNothing_YCPCN15`, `TestActivityLog_Review_YCPCN15`; sst `TestActivityLog_Subtask_YCPCN15`, `…ErrorWritesNothing…`; comment/timelog `TestActivityLog_Comment_YCPCN15`, `TestActivityLog_TimeLog_YCPCN15`; lsvc `TestActivityLog_Labels`; prof `TestAccountWrites_LogActivity_YCPCN15`; ait "ghi cùng transaction: rollback thì log mất…" | unit/integration | pass |
| 9 | `activity_log` chỉ thêm: UPDATE/DELETE/TRUNCATE bị chặn; action/entity ngoài danh sách bị chặn; xóa dự án giữ log | âm | ait `TestActivityLog_AppendOnly` (7 ca con) | integration | pass |
| 10 | GET `/projects/{id}/activity` chỉ đọc: Manager phụ trách, CEO → 200; Manager khác/Admin/Member → 403; không có dự án → 404; 401; id/page sai → 400; không có route ghi | bảng quyết định | asvc `TestListProject_Authz_YCPCN15`, `TestListProject_NotFound_YCPCN15`; aapi `TestProjectActivity_OK_Paging_YCPCN15`, `TestProjectActivity_Errors_YCPCN15`, `TestProjectActivity_ReadOnly_YCPCN15` | unit/API | pass |
| 11 | Khóa/mở: CEO mọi vai trò (kể cả Admin, CEO khác); Admin chỉ Manager/Member, Admin khóa/mở CEO/Admin → 403; Manager/Member → 403; không token → 401 | bảng quyết định | lock `TestLockUser_TargetRole_CF01`, `TestLockUser_Rules_CF01`; api `TestUsersLockEndpoints_AdminAndCEO_CF01_B2`; lr cả 4 ca; lud "hiện Khóa…", "CEO cũng thấy nút Khóa" | unit/API/FE | pass |
| 12 | Không tự khóa mình (422); không khóa Admin active cuối cùng (409); chỉ khóa active, mở disabled (409) | âm/biên/chuyển trạng thái | lock `TestLockUser_Rules_CF01` ("tự khóa…", "Admin active cuối cùng…", "pending…") | unit | pass (thiếu ca khóa tài khoản đã disabled, mở tài khoản active, mã HTTP) |
| 13 | Khóa thu hồi mọi refresh token + ghi log; người bị khóa không đăng nhập/refresh được | dương/âm | lock `TestLockUser_RevokesTokensAndLogs_CF01`, `TestUnlockUser_ActivatesAndLogs_CF01`; auth `TestLogin_PendingOrDisabled_CF01`, `TestRefresh_UserDisabledOrDeleted_CF01`; lud "xác nhận khóa → POST /lock…", "bấm Hủy…", "mở khóa → POST /unlock" | unit/FE | pass (thiếu integration SQL khóa/đếm Admin/thu hồi token) |
| 14 | Người nhận việc phải là thành viên dự án (FK ghép); bỏ thành viên đang nhận việc bị chặn; migration dừng khi có vi phạm | âm/dương | tam `TestIntegration_TaskAssigneeMustBeMember_CF03_CF06`, `TestIntegration_TaskAssigneeMemberMigration_HaltsOnViolations` | integration | pass |
| 15 | Manager phụ trách phải là thành viên; không bỏ Manager khỏi `project_member`; migration dừng khi vi phạm | âm/dương | pmm `TestIntegration_ProjectManagerMustBeMember_CF03`, `TestIntegration_ProjectManagerMemberMigration_HaltsOnViolations` | integration | pass |
| 16 | `workflow_transition.role` FK `role(code)`; CHECK nghiệp vụ vẫn chặn vai trò không kéo thẻ | âm | pmm `TestIntegration_WorkflowTransitionRoleFK_CF05` | integration | pass |
| 17 | `time_log` RESTRICT khi xóa việc: việc con có giờ log → 409 `TASK_HAS_TIME_LOGS`, giờ còn nguyên; không có giờ log thì xóa được | âm/dương | tlr `TestSubtaskDelete_TimeLogRestrict_A8` (4 ca con); sst `TestDelete_BlockedWhenHasTimeLogs`; capi `TestCollabAPI_ErrorMapping_CF07` ("việc đã có giờ log (A8)") | unit/API/integration | pass |

**Ca còn thiếu (chưa có test):** (1) API nhãn dự án: 401, 400 `projectID`/`labelID` sai, body hỏng, ánh xạ 403/404/409/422. (2) BE nhãn dự án: tên chỉ khoảng trắng, 100/101 ký tự (biên), Admin/người ngoài đọc nhãn dự án → 404 (IDOR ở tầng label dùng `fakeProjects` bỏ qua actor). (3) FE `ProjectLabelsPanel`: Member/CEO không thấy nút ghi; lỗi 409 trùng tên từ server; tên 101 ký tự. (4) Khóa: khóa tài khoản đã disabled, mở tài khoản đang active, mục tiêu không tồn tại → 404, mã HTTP `USER_CANNOT_LOCK_SELF`/`USER_LAST_ACTIVE_ADMIN`/`USER_STATUS_TRANSITION` ở tầng API, Admin khóa CEO/Admin ở tầng API (fake luôn 204). (5) Integration khóa: `SetStatus`, `CountActiveAdminsForUpdate` (2 Admin khóa nhau song song), `RevokeAllRefreshTokens`, đăng nhập/refresh sau khi khóa trên CSDL thật. (6) Nhãn không có trường màu → không áp dụng ca "màu sai".
