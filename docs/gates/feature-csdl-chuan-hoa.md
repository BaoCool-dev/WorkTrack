# Gate: feature/csdl-chuan-hoa — CF-01, CF-03, CF-05, CF-06, CF-07, CF-08, YCPCN-15
**Ngày:** 2026-12-12 · **Commit cuối (trước báo cáo):** `2c882a0` · **Kết luận:** ĐẠT

Nhánh gồm: chuẩn hóa CSDL 3NF (bỏ `project_id` dư thừa), FK ghép người nhận việc thuộc dự án, Manager phụ trách phải là thành viên dự án, `time_log` RESTRICT, nhãn riêng theo dự án, nhật ký thao tác (activity log) và khóa/mở tài khoản.
Đây là **lần chạy lại** sau khi sửa mục Chặn của go-reviewer lần trước (commit `3d8118b`, `dd6895b`, `356da99`).

## Tự động
| Lệnh | Kết quả |
|---|---|
| make lint | ✅ golangci-lint 0 issues; eslint, `tsc -b --noEmit`, prettier --check sạch |
| make test | ✅ Go: 25 gói ok, 1418 ca pass (`-count=1`). Vitest: 39 file, 412/412 pass (chạy lại sau sửa UI) |
| make test-integration | ✅ `-count=1 -tags=integration` (postgres, httpapi, cmd): 567 pass, 0 fail |
| make cover | ✅ tổng 90,1% (subtask 81,9%, task 86,2%, timelog 86,2%, setting 88,9%) |
| gitleaks | ✅ 220 commit, không có secret |
| go vet ./... | ✅ sạch |
| ai_log.py check | ✅ hợp lệ. Còn cảnh báo ở các entry cũ 2026-11-* (mục "Phần tôi đã sửa" trống), không có cảnh báo cho entry 12-12 |
| Trailer commit | ✅ mọi commit AI có `AI-Assisted` + `AI-Log`. Commit không có trailer là commit hook "ghi phần tự sửa", commit `Human-Edit`, hoặc revert |

## Bảo mật / Validate / UX
| Hạng mục | Ca đã kiểm | Kết quả | Test hoặc minh chứng |
|---|---|---|---|
| Khóa theo cấp vai trò | CEO khóa mọi vai trò; Admin chỉ khóa Manager/Member; Admin khóa Admin/CEO → 403 | ✅ | `TestLockUser_TargetRole_CF01`, `account_lock_integration_test.go` |
| Đi vòng bằng hạ vai trò | Hạ Admin khác → 403; Admin đổi vai trò thành CEO → 403; hạ Admin active cuối → 409 | ✅ | `lock_test.go:200,223,234` |
| Admin active cuối, đồng thời | 2 CEO khóa 2 Admin cùng lúc: đúng 1 thành công, không deadlock (5 vòng) | ✅ | `TestAccountLock_ConcurrentLastAdmins_CF01` |
| Khóa có hiệu lực ngay | Access token còn hạn → 401 ngay; WebSocket bị ngắt và không nối lại được; refresh token bị thu hồi | ✅ | `TestRequireAuth_DisabledAccountRejectedImmediately_CF01`, `TestWS_DisabledAccountRejected_CF01`, `TestAccountLock_TakesEffectImmediately_CF01`, `hub_test.go:99` |
| Khóa dòng đích | `GetUserByIDForUpdate` (`FOR UPDATE OF u`) sau khi khóa tập Admin theo `id` | ✅ | go-reviewer xác nhận |
| IDOR nhật ký dự án | Người ngoài dự án → 404 (không lộ dự án tồn tại) | ✅ | `TestProjectActivity_Errors_YCPCN15` |
| Số việc theo nhãn | Đếm theo phạm vi người xem, không lộ dự án khác | ✅ | test nhãn trong `label/service` |
| Toàn vẹn CSDL | FK ghép người nhận việc; migration dừng khi có vi phạm; `time_log` RESTRICT; activity log chỉ thêm | ✅ | `9ebd261`, `TestActivityLog_AppendOnly` |
| UI khóa tài khoản | Icon mức độ, thông điệp tiếng Việt cho 403/409, aria-label kèm họ tên | ✅ | `LockUserDialog.test.tsx`, `AdminOrgView.test.tsx` |

Ghi chú: thư mục `docs/design/artboards/` không có trong repo và lần chạy này không chụp màn hình Playwright. Phần UX chỉ kiểm qua ui-reviewer và test RTL.

## Review mã
- **go-reviewer** (xác nhận lại 3d8118b, dd6895b, 356da99): **không còn mục Chặn**. Các mục cũ #1, #2 (phần status), #3, #5, #10 đã sửa. #4 sửa một phần (xem Còn lại).
- **ui-reviewer**: 5 mục "Nên sửa" lần trước đều dưới 10 dòng nên đã sửa hết trong `2c882a0`.

## Lỗi tìm thấy và đã sửa
| # | Mô tả | Mức | Commit sửa |
|---|---|---|---|
| 1 | Hạ vai trò để đi vòng luật khóa; hạ được Admin active cuối | Chặn | `3d8118b` |
| 2 | Deadlock khi 2 người khóa đồng thời 2 Admin (thứ tự khóa dòng ngược nhau) | Chặn | `3d8118b` |
| 3 | Token/WebSocket vẫn dùng được tới 15 phút sau khi khóa | Nên sửa | `dd6895b` |
| 4 | Comment sai "CEO không có LockUsers", "không ai mở khóa được" | Nên sửa | `3d8118b` |
| 5 | Đọc tài khoản đích không `FOR UPDATE` | Nên sửa | `3d8118b` |
| 6 | Số việc theo nhãn lộ số liệu dự án khác; `/activity` trả 403 để dò dự án | Gợi ý | `3d8118b` |
| 7 | seed-demo không chạy lại được vì activity_log chỉ thêm | Nên sửa | `356da99` |
| 8 | `TaskFormDialog` dùng `text-xs` (không phải token) | Nên sửa (UI) | `2c882a0` |
| 9 | `noLabels` còn nói chỉ Admin tạo nhãn | Nên sửa (UI) | `2c882a0` |
| 10 | Hộp thoại khóa thiếu icon mức độ | Nên sửa (UI) | `2c882a0` |
| 11 | Thiếu thông điệp tiếng Việt cho lỗi 403 FORBIDDEN khi khóa | Nên sửa (UI) | `2c882a0` |
| 12 | Nút thao tác trên dòng nhân sự thiếu aria-label phân biệt | Nên sửa (UI) | `2c882a0` |

## Còn lại (không chặn PR)
**go-reviewer — Nên sửa**
- ~~**N1. Đổi vai trò chưa có hiệu lực ngay.**~~ **Đã xử lý:** `GetUserStatus` trả cả `role_code` trong một truy vấn; middleware và ws_handler ghi đè `p.Role` bằng vai trò trong CSDL. Có test `TestRequireAuth_RoleFromDBOverridesJWT_CF01` (API) và `TestRoleChange_OldTokenLosesAdmin_CF01` (integration: hạ Admin xuống Member, token cũ → 403).
- ~~**N2.** Thiếu integration test cho refresh/đăng nhập sau khi khóa.~~ **Đã xử lý:** `TestAccountLock_RefreshAndLoginRejected_CF01` chạy trên Postgres thật: refresh → 401, đăng nhập → 403 `AUTH_ACCOUNT_DISABLED`.

**go-reviewer — Gợi ý**
- G1: đổi `FOR UPDATE` → `FOR NO KEY UPDATE` trong `CountActiveAdminsForUpdate`/`GetUserByIDForUpdate`, để không chặn insert có FK (activity_log, refresh_token). `UpdateUser` hiện khóa cả khi chỉ đổi họ tên.
- G2: TOCTOU hẹp ở WebSocket (kiểm status trước upgrade/Join). Nên kiểm lại sau `Join`.
- G3: `NewRouter` nên fail-fast khi `Deps.UserStatus` nil.
- G4: mã `ACCOUNT_DISABLED` lệch tiền tố `AUTH_`. FE chưa hiện thông báo "Tài khoản đã bị khóa" mà chỉ đăng xuất.
- G5: `3d8118b` gộp thêm sửa số việc theo nhãn và `/activity` 404, đã nêu trong mô tả PR.
- Lần trước: chưa có endpoint đọc log cấp tài khoản; nên có test migration up→down→up.

**ui-reviewer — Gợi ý lần trước**
- EmptyState chưa có nút hành động.
- Chip nhãn chưa thống nhất.
- Câu chữ chưa đồng nhất giữa các màn.
- Hộp thoại nên dùng `aria-labelledby`.
- Nút Khóa trên dòng nên dùng màu nguy hiểm.

**Khác**
- `docs/testing/traceability-matrix.md` đang sửa dở ở máy người dùng, **không** commit trong nhánh này.
- Các mục trên chưa mở GitHub Issue, chờ người dùng quyết định làm trong nhánh `fix/*` hay mở issue.
