# 03 — Dự án, thành viên, cột Kanban, luật chuyển trạng thái (CF-03, phần cấu hình của CF-04)

## 1. Truy vết

| Cam kết | Use case | Yêu cầu / quy tắc | Quyết định |
|---|---|---|---|
| CF-03: khởi tạo dự án trống, thêm thành viên, cấu hình 2–8 cột | UC04, UC12 | YCCN-17, 18, 19, 20; R11, R14; D02, D13 | Quyết định C ngày 20/11 nhánh `feature/projects` |
| CF-04 (phần luật): chỉ Manager chuyển sang nhóm hoàn thành | UC12 | YCCN-19; R06 | `CLAUDE.md` §5.5 |

## 2. Bản đồ code

| Tầng | File | Nội dung |
|---|---|---|
| Domain | `internal/domain/project.go` | `ProjectStatus`, `ValidateProjectDates`, `StatusGroup` (todo/in_progress/done), `DefaultColumns` (5 cột), `ValidateColumnSpecs` (2–8 cột, tên không trùng, **phải có cột done**), `DefaultTransitions`, `ValidateTransitions`, `PruneTransitions`, `TransitionsForColumn`, `ValidateColumnOrder`, `CheckColumnDeletable` |
| Application | `internal/application/project/service.go` | `Create` (transaction tạo dự án + thành viên + 5 cột + luật), `canView` (ai xem được), `manage` (ai quản lý được), `lockedManage`, `AddColumn`, `UpdateColumn`, `DeleteColumn`, `ReorderColumns`, `ReplaceTransitions`, `AddMember`, `RemoveMember`, `SetWIPLimit` |
| Infrastructure | `infrastructure/postgres/project_repo.go` | Truy vấn dự án, cột, luật; `LockProject` = `SELECT manager_id, wip_limit FROM project WHERE id=$1 FOR UPDATE` |
| Transport | `transport/httpapi/project_handler.go` | `/projects`, `/projects/{id}`, `/members`, `/member-candidates`, `/board`, `/columns`, `/column-order`, `/transitions` |
| CSDL | `db/migrations/20261120003549_create_project_tables.sql` | `project`, `project_member`, `board_column`, `workflow_transition` |
| Frontend | `features/projects/` (`ProjectList`, `ProjectFormDialog`, `ProjectDetail`, `MembersPanel`, `ColumnsPanel`, `ColumnFormDialog`, `TransitionsPanel`) | Danh sách, chi tiết, tab cấu hình |

## 3. Đường đi của request

### 3.1. Tạo dự án (`POST /api/v1/projects`)

`project.Service.Create`:
1. `Require(CreateProject)`: **chỉ vai trò Manager**. Admin, CEO, Member nhận 403.
2. `normalize`:
   - Tên 1–150 ký tự (`ProjectNameMaxRunes`, gộp khoảng trắng). Quyển ghi 3–200 ký tự, cần thống nhất.
   - Mô tả ≤ 2000 ký tự.
   - Ngày bắt đầu ≤ ngày kết thúc.
   - Trạng thái mặc định `new`.
3. **Một transaction** (`tx.InTx`):
   - Chèn `project` (`manager_id = created_by = người tạo`).
   - Thêm người tạo vào `project_member`.
   - Tạo 5 cột mặc định: Backlog, To Do (todo) · In Progress, Chờ nghiệm thu (in_progress) · Done (done).
   - Sinh luật mặc định: Manager được đi giữa **mọi cặp cột**; Member được đi giữa các cặp **không đụng nhóm done**.
4. Bất kỳ bước nào lỗi thì rollback toàn bộ, không có dự án dở dang (UC04 ngoại lệ 6a ✅).

### 3.2. Ai xem / ai quản lý (`canView` và `manage`)

| Người gọi | Xem dự án | Sửa cấu hình |
|---|---|---|
| CEO | Mọi dự án | ❌ (403) |
| Manager phụ trách (`project.manager_id`) | ✓ | ✓ |
| Manager khác nhưng là thành viên | ✓ | ❌ (403) |
| Member là thành viên | ✓ | ❌ (403) |
| Không phải thành viên | **404** (giấu sự tồn tại) | 404 |
| Admin | **404** chi tiết, **403** danh sách | 404 |

### 3.3. Sửa cấu hình cột

Mọi thao tác cột đi qua `lockedManage`: transaction + **khóa dòng dự án** để hai thao tác cấu hình song song không làm hỏng thứ tự.

- **Đổi thứ tự** `PUT /column-order` gửi **đủ danh sách id** theo thứ tự mới. `ValidateColumnOrder` kiểm đủ và không trùng. Ràng buộc `uq_board_column_position` là `DEFERRABLE INITIALLY DEFERRED`, nên trong transaction được phép trùng vị trí tạm thời, đến cuối transaction mới kiểm.
- **Xóa cột**: `CheckColumnDeletable` đòi còn > 2 cột, không xóa cột done cuối cùng, cột không còn công việc. Cột đã có lịch sử nghiệm thu cũng bị chặn (FK `RESTRICT` của `task_review`, xem file 08).
- **Đổi nhóm của cột / xóa cột**: `PruneTransitions` tự bỏ các luật không còn hợp lệ.

## 4. Quy tắc nghiệp vụ

| Quy tắc | Cài đặt | Test |
|---|---|---|
| R11: 2 đến 8 cột | `ValidateColumnSpecs`, `CheckColumnDeletable`; CSDL `ck_board_column_position` (0–7) | `domain/project_test.go` |
| Luôn có ít nhất 1 cột nhóm done | `ValidateColumnSpecs`, `CheckColumnDeletable` | `domain/project_test.go` |
| Member không có luật vào/ra nhóm done | `ValidateTransitions`, `PruneTransitions`; ở kéo thả còn `CheckMove` (file 05) | `domain/project_test.go`, `TestCheckMove_CF04` |
| Tên dự án duy nhất (R14) | `uq_project_name` trên `lower(name)` | `project_integration_test.go` |
| Tên cột duy nhất trong dự án | `uq_board_column_name (project_id, lower(name))` | |
| Luật chuyển chỉ trỏ tới cột **cùng dự án** | FK ghép `(project_id, from_column_id) → board_column(project_id, id)` | `tc_constraints_integration_test.go` |
| Chỉ thêm Manager/Member chưa bị khóa làm thành viên | `AddMember` + `CanBeAssigned` | `application/project/service_test.go` |

> 💡 **FK ghép `(project_id, id)` là điểm thiết kế hay, nên nói khi bảo vệ.**
> Nếu chỉ có `FK (to_column_id) → board_column(id)`, một luật có thể trỏ tới cột của **dự án khác**. Nhờ `uq_board_column_project_id UNIQUE (project_id, id)` và FK ghép, CSDL tự đảm bảo mọi thứ nằm trong cùng dự án. Bảng `task` cũng dùng cách này cho `column_id` và `parent_task_id`.

## 5. Dữ liệu

```sql
-- Cấu hình bảng của một dự án
SELECT p.name AS du_an, c.position, c.name AS cot, c.status_group,
       (SELECT count(*) FROM task t WHERE t.column_id = c.id) AS so_viec
FROM board_column c JOIN project p ON p.id = c.project_id
WHERE p.name = 'Tên dự án của bạn'
ORDER BY c.position;

-- Ma trận luật chuyển của một dự án (đọc như bảng ô đánh dấu ở tab "Luật chuyển")
SELECT f.name AS tu_cot, t.name AS den_cot, string_agg(w.role, ', ' ORDER BY w.role) AS vai_tro
FROM workflow_transition w
JOIN board_column f ON f.id = w.from_column_id
JOIN board_column t ON t.id = w.to_column_id
JOIN project p ON p.id = w.project_id
WHERE p.name = 'Tên dự án của bạn'
GROUP BY f.position, f.name, t.position, t.name ORDER BY f.position, t.position;
```

## 6. Đối chiếu thiết kế

| Thiết kế | Code | Đánh giá |
|---|---|---|
| UC04: tạo dự án **từ mẫu** hoặc trống (YCCN-17), D… mẫu dự án | Chỉ tạo **trống** với 5 cột mặc định. Không có bảng `project_template*` | ⚠️ Bản cam kết CF-03 ghi rõ "dự án trống". "Dự án từ mẫu" nằm trong phần **Mở rộng**. Trong quyển, đánh dấu luồng 3 (chọn mẫu) là Mở rộng |
| UC04 bước 4: chỉ định thành viên **lúc tạo** | Tạo xong mới thêm thành viên ở tab Thành viên | ⚠️ Kết quả như nhau; sửa câu chữ UC04 |
| Bảng 4.16 `project.status` mặc định `draft` | Mặc định `new` | ⚠️ Đổi tên trong quyển |
| Bảng 4.16 `planned_end_date` | `end_date` | ⚠️ Đổi tên trong quyển |
| Bảng 4.16 `story_point_to_hour_rate` **theo dự án** | Hệ số **toàn hệ thống** `system_setting.story_point_hours` (B1, Admin sửa) | ⚠️ **Quan trọng cho R01.** Xem file 04 |
| Bảng 4.16 `allow_unassigned_task`, `template_id` | Không có; mọi dự án đều cho phép việc chưa giao | ⚠️ |
| Bảng 4.16 `owner_manager_id` | `manager_id` | ⚠️ Đổi tên |
| Bảng 4.17 `project_member.role_in_project` (D04) | Không có. Vai trò trong dự án **suy ra**: người là `project.manager_id` thì là Manager dự án, còn lại là thành viên | ⚠️ Đơn giản hơn; đủ cho 4 vai trò. Sửa D04 và Bảng 4.17 |
| Bảng 4.18 `project_label` (R13: dự án bật tập nhãn) | Không có; mọi dự án dùng **toàn bộ** nhãn hệ thống | ⚠️ / ❌ R13 không áp dụng. Xem file 04 |
| Bảng 4.19 `board_column.display_order`, `category` (not_started/in_progress/completed), `wip_limit` theo cột | `position`, `status_group` (todo/in_progress/done); không có WIP theo cột | ⚠️ Đổi tên trong quyển. WIP theo cột là "tùy chọn" (D11), chưa làm |
| Bảng 4.20 `workflow_transition.allowed_role`, `requires_comment` | `role`; không có `requires_comment` | ⚠️ Lý do bắt buộc chỉ có ở Từ chối nghiệm thu (file 08) |
| R11 vế 2: không xóa cột done khi còn việc đã xong | `CheckColumnDeletable` chặn xóa **mọi** cột còn việc | ✅ (chặt hơn) |
| D13: mọi công thức đọc **nhóm trạng thái**, không đọc tên cột | Đúng; báo cáo, WIP, Log time đều dùng `status_group` | ✅ |
| Ràng buộc `uq_board_column_order` DEFERRABLE (Bảng 4.36) | `uq_board_column_position` DEFERRABLE INITIALLY DEFERRED | ✅ |
| Bàn giao dự án cho Manager khác | Không có (quyết định C 20/11) | ❌ Nếu Manager nghỉ thì dự án không ai sửa được. Cần nêu là hạn chế |

## 7. Tự kiểm tra

- 🔎 Đọc `DefaultTransitions`. Với 5 cột mặc định, tính tay số dòng luật được sinh ra:
  - Manager: 5 × 4 = 20 dòng.
  - Member: các cặp không đụng Done là 4 × 3 = 12 dòng.
  - Tổng: 32 dòng.
  Kiểm bằng SQL: `SELECT role, count(*) FROM workflow_transition WHERE project_id = '…' GROUP BY role;`
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/domain -run 'Column|Transition' -v
  ```
- 🔎 Trên giao diện (Manager): thử xóa cột Done duy nhất, thử thêm cột thứ 9, thử bật ô "Member → Done" trong ma trận luật. Cả ba phải bị chặn kèm thông báo tiếng Việt. Xem `manual-test-guide.md` §4.2.
- 🔎 Đăng nhập Admin, gõ thẳng URL `/projects/<id>`. Phải thấy trang 404, không phải 403.

## 8. Câu hỏi phản biện

💬 **Vì sao Admin nhận 403 ở danh sách mà 404 ở chi tiết?**
- Danh sách là **chức năng**: Admin không có quyền dùng chức năng xem dự án, nên trả 403.
- Chi tiết là **tài nguyên cụ thể**: hệ thống không xác nhận dự án đó có tồn tại với người không được xem, nên trả 404.

Đây là quyết định có chủ ý (quyết định C 20/11). Nói được lý do là đủ.

💬 **Thêm cột mới thì luật chuyển cho cột đó lấy ở đâu?**
`TransitionsForColumn` sinh luật mặc định cho riêng cột mới: Manager hai chiều với mọi cột; Member hai chiều với các cột không thuộc nhóm done.

💬 **Đổi một cột từ nhóm in_progress sang done thì công việc đang ở cột đó ra sao?**
- Công việc không di chuyển, nhưng **nhóm trạng thái** của chúng đổi ngay. Lý do: `task_view` đọc `status_group` từ cột.
- Hệ quả 1: báo cáo coi chúng là Done.
- Hệ quả 2: mốc "Done lúc" lấy từ lịch sử chuyển cột nên có thể lệch (báo cáo gộp bước 11, mục f).

Đây là lý do nên khuyên Manager không đổi nhóm của cột khi đã có việc. Cách sửa chặt hơn: chặn đổi nhóm khi cột còn việc, giống `CheckColumnDeletable`.

## Checklist

- [ ] Kể lại 4 bước trong transaction `Create`
- [ ] Giải thích FK ghép `(project_id, id)` và vì sao cần
- [ ] Đếm đúng 32 luật mặc định bằng SQL
- [ ] Quyết định cách ghi trong quyển cho: mẫu dự án, `role_in_project`, hệ số SP theo dự án, `project_label`
- [ ] Quyết định có chặn "đổi nhóm cột khi còn việc" hay không
