# 02 — Cơ cấu tổ chức và hồ sơ nhân sự (CF-02)

## 1. Truy vết

| Cam kết | Use case | Yêu cầu | Quyết định |
|---|---|---|---|
| CF-02: quản lý phòng ban, chức danh, hồ sơ kỹ năng nhân sự | UC01 (cấp phát và cập nhật nhân sự), UC02 (hồ sơ kỹ năng) | YCCN-07..11, 16 | Quyết định C ngày 20/11 nhánh `feature/org` (email chỉ đọc, chỉ CEO sửa CEO, tối đa 50 kỹ năng, xóa bị chặn khi còn tham chiếu…) |

## 2. Bản đồ code

| Tầng | File | Nội dung |
|---|---|---|
| Domain | `internal/domain/org.go` | `NormalizeOrgName`, `ValidateDepartmentParent` (chống vòng lặp cây), `ParseSkillLevel` (beginner/intermediate/senior), `ValidateUserSkills` (≤ 50, không trùng) |
| Application | `internal/application/org/service.go` | CRUD phòng ban (`saveDepartment` dùng chung tạo/sửa), chức danh, kỹ năng |
| Application | `internal/application/account/service.go` | `CreateUser`, `ListUsers` (lọc theo phòng ban **gồm cả phòng ban con**), `GetUser`, `UpdateUser`, `SetUserSkills` |
| Infrastructure | `infrastructure/postgres/org_repo.go`, `user_repo.go` | CTE đệ quy lọc phòng ban; ánh xạ lỗi unique/FK sang lỗi domain |
| Transport | `transport/httpapi/org_handler.go`, `user_handler.go` | `/departments`, `/job-titles`, `/skills`, `/users`, `/users/{id}/skills` |
| CSDL | `db/migrations/20261119192122_create_org_tables.sql` | `department` (cây tự tham chiếu), `job_title`, `skill`, `user_skill` |
| Frontend | `features/admin/` (`UsersPanel`, `DepartmentsPanel`, `CatalogPanel`, `SkillsDialog`, `UserFormDialog`, `model/departmentTree.ts`) | Màn "Nhân sự & phòng ban" |

## 3. Đường đi của request

### Đổi phòng ban cha (chống vòng lặp)

1. `PUT /api/v1/departments/{id}` với `{name, parentId}`. Router đòi `requirePermission(ManageOrg)`, tức Admin hoặc CEO.
2. `org.Service.saveDepartment`:
   - `Require(ManageOrg)`.
   - `NormalizeOrgName`.
   - Đọc **toàn bộ cây** thành map `id → parentId`.
3. `domain.ValidateDepartmentParent(self, parent, tree)`: đi ngược từ cha mới lên gốc.
   - Gặp chính `self` → `ErrDepartmentCycle`.
   - Gặp nút đã thăm (dữ liệu hỏng có vòng sẵn) → cũng dừng, không lặp vô hạn. Test `TestValidateDepartmentParent_CorruptLoopTerminates_CF02` chứng minh điều này.
4. Ghi CSDL. Trùng tên cùng cấp thì chỉ mục `uq_department_parent_name` báo lỗi → `ErrDepartmentNameTaken` → 409.

### Cập nhật hồ sơ kỹ năng

`PUT /users/{id}/skills` với danh sách `{skillId, level}`:
1. `ValidateUserSkills`.
2. `ReplaceSkills`: **thay toàn bộ** hồ sơ (xóa cũ, chèn mới).

## 4. Quy tắc nghiệp vụ

| Quy tắc | Cài đặt | Test |
|---|---|---|
| Không tạo vòng trong cây phòng ban | `ValidateDepartmentParent` | `TestValidateDepartmentParent_CF02` |
| Tên phòng ban duy nhất trong cùng cha (không phân biệt hoa thường) | `uq_department_parent_name` trên `(COALESCE(parent_id, 0…0), lower(name))` | `org_integration_test.go` |
| Xóa phòng ban / chức danh / kỹ năng còn được tham chiếu → 409, không xóa lan | FK `ON DELETE RESTRICT` + kiểm ở service | `TestOrgAPI_DomainErrorMapping_CF02` |
| Email không sửa được sau khi tạo | `PUT /users/{id}` từ chối trường `email` | `TestUserAPI_UpdateRejectsEmailChange_CF02` |
| Chỉ CEO sửa tài khoản CEO; không tự đổi vai trò của mình | `UpdateUser`: `AssignCEORole`, `ErrCannotChangeOwnRole` | `account/service_test.go` |
| Tối đa 50 kỹ năng, không trùng, level hợp lệ | `ValidateUserSkills` | `TestValidateUserSkills_CF02` |

## 5. Dữ liệu

```sql
-- Cây phòng ban, in theo cấp
WITH RECURSIVE t AS (
  SELECT id, name, parent_id, 0 AS cap, name::text AS duong_dan FROM department WHERE parent_id IS NULL
  UNION ALL
  SELECT d.id, d.name, d.parent_id, t.cap + 1, t.duong_dan || ' › ' || d.name
  FROM department d JOIN t ON d.parent_id = t.id
)
SELECT repeat('   ', cap) || name AS phong_ban, duong_dan FROM t ORDER BY duong_dan;

-- Hồ sơ kỹ năng, nguồn dữ liệu cho AI gợi ý người (CF-12)
SELECT u.full_name, s.name AS ky_nang, us.level
FROM user_skill us JOIN app_user u ON u.id = us.user_id JOIN skill s ON s.id = us.skill_id
ORDER BY u.full_name, s.name;
```

## 6. Đối chiếu thiết kế

| Thiết kế | Code | Đánh giá |
|---|---|---|
| D09: phòng ban dạng cây tự tham chiếu, chức danh là danh mục riêng | Đúng | ✅ |
| Bảng 4.7 cột `parent_department_id`, `code`, `head_user_id` | Cột `parent_id`; không có `code`, `head_user_id` | ⚠️ Rút gọn. Sửa Bảng 4.7 |
| Bảng 4.8 tên bảng `position` | Tên bảng `job_title` | ⚠️ `position` dễ nhầm với cột `position` (thứ tự) của `board_column` và `task`. Sửa tên trong quyển |
| Bảng 4.9 `skill.category`, `is_active` (ngừng dùng thay cho xóa) | Không có; xóa bị chặn nếu đang dùng | ⚠️ Mục đích "không mất dữ liệu đã gán" vẫn đạt bằng RESTRICT |
| Bảng 4.10 `user_skill.assigned_by_id`, `created_at`, `updated_at` | Không có | ⚠️ Mất dấu vết ai gán kỹ năng (liên quan YCPCN-15) |
| **D07, UC02: Quản lý dự án gán kỹ năng cho nhân sự** | `SetUserSkills` đòi quyền `users.manage`, tức **chỉ Admin/CEO** | ⚠️ **Lệch tác nhân.** Hoặc sửa UC02 (tác nhân = Quản trị viên), hoặc mở quyền cho Manager trên thành viên dự án của mình |
| UC02 ngoại lệ 5a: phát hiện tranh chấp khi hai người cùng sửa hồ sơ | `ReplaceSkills` thay toàn bộ, không có `version` | ❌ Người lưu sau thắng. Rủi ro thấp (ít người sửa); nêu trong quyển là hạn chế |
| UC02 luồng 4b: không có thay đổi thì bỏ qua ghi | Luôn ghi | ⚠️ Nhỏ, không ảnh hưởng kết quả |
| **YCCN-09: ghi nhận nghỉ việc, vô hiệu hóa tài khoản** | Cột `status` có giá trị `disabled`, nhưng **không có endpoint nào đặt `disabled`** | ❌ **Thiếu chức năng.** Hiện chỉ đổi được bằng SQL. Xem cách bổ sung ở mục 8 |
| YCCN-49, 50 nhập/xuất Excel (UC15) | Không có | ❌ Thuộc phần Mở rộng của bản cam kết. Ghi "chỉ dừng ở thiết kế" |
| Bảng 4.5: mọi bảng có `created_by`, `updated_by`, `is_deleted` | Chỉ có `created_at`/`updated_at` ở vài bảng | ⚠️ Xem file 13 |

## 7. Tự kiểm tra

- 🔎 Đọc `ValidateDepartmentParent` và tự vẽ ví dụ: A → B → C. Thử đặt cha của A là C, đi tay từng vòng lặp để thấy vì sao báo vòng.
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/domain -run 'Department|UserSkills' -v
  ```
- 🔎 Trên giao diện, đăng nhập Admin: tạo phòng ban con, thử kéo phòng ban cha vào làm con của chính nó. Phải thấy thông báo lỗi tiếng Việt. Xem `manual-test-guide.md` §4.1.
- 🔎 Đăng nhập Manager, mở DevTools và gọi `GET /api/v1/skills`. Phải thấy 403, vì Manager chưa đọc được danh mục (quyết định C 20/11). Ghi nhận điểm này nếu bạn định để Manager gán kỹ năng.

## 8. Bổ sung YCCN-09 (vô hiệu hóa tài khoản) với ít thay đổi nhất

Nếu bạn quyết định bổ sung, không cần đổi CSDL, vì cột `status` đã có `disabled`:

1. `domain/user.go`: đã có `ParseUserStatus`. Thêm luật "không tự vô hiệu chính mình; chỉ CEO vô hiệu CEO" (dùng lại cách của `UpdateUser`).
2. `db/queries/app_user.sql`: thêm `-- name: SetUserStatus :exec` → `UPDATE app_user SET status = @status, updated_at = now() WHERE id = @id;`. Chạy `make sqlc`.
3. `application/account/service.go`: thêm `SetStatus(ctx, actor, id, status)`.
   - Có `Require(ManageUsers)`.
   - Khi chuyển sang `disabled` thì **thu hồi mọi refresh token** của người đó (đã có `RevokeFamily`; cần thêm truy vấn thu hồi theo `user_id`).
4. `transport/httpapi/user_handler.go` + `router.go`: thêm `PUT /users/{userID}/status`.
5. Test: domain (luật), application (thu hồi token), API (ma trận quyền).
6. Frontend: nút "Vô hiệu hóa / Kích hoạt lại" ở `UsersPanel`.

Người bị vô hiệu sẽ bị chặn ở lần làm mới token kế tiếp (`CheckCanLogin`) và ở `/auth/me`. Dữ liệu lịch sử (task, time_log) giữ nguyên, vì FK là `RESTRICT` và không có xóa vật lý. Như vậy đúng tinh thần D17.

## 9. Câu hỏi phản biện

💬 **Vì sao kiểm vòng lặp ở tầng ứng dụng mà không dùng ràng buộc CSDL?**
CHECK không tham chiếu được dòng khác. Trigger thì làm được nhưng khó đọc. Quyển (Bảng 4.7) cũng ghi "chống chu trình kiểm tra ở tầng ứng dụng".

Hạn chế: hai Admin đổi chéo **cùng lúc** vẫn có thể tạo vòng, vì chưa khóa bảng (quyết định C 20/11, báo cáo gộp bước 04). Cách sửa là bọc trong transaction và `LOCK TABLE department IN SHARE ROW EXCLUSIVE MODE` trước khi đọc cây.

💬 **Lọc nhân sự theo phòng ban cha có ra người ở phòng ban con không?**
Có. Câu SQL trong `db/queries/app_user.sql` (khoảng dòng 98 và 120) dùng CTE đệ quy `WITH RECURSIVE dept_scope`. Mở file để chỉ cho hội đồng.

💬 **Xóa một kỹ năng đang có người dùng thì sao?**
Trả 409 `SKILL_IN_USE`. FK `fk_user_skill_skill` là `RESTRICT`, và service kiểm trước để có thông báo tiếng Việt rõ ràng.

## Checklist

- [ ] Tự vẽ và giải thích thuật toán chống vòng lặp
- [ ] Chạy câu SQL cây phòng ban trên dữ liệu seed
- [ ] Quyết định tác nhân UC02 (Admin hay Manager) và sửa một trong hai phía
- [ ] Quyết định YCCN-09: bổ sung theo mục 8, hay ghi "chưa cài đặt" trong quyển
- [ ] Đổi tên `position` → `job_title` trong Bảng 4.8 (nếu giữ code)
