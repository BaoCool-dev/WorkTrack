# 04 — Công việc cha: tạo, giao, tự nhận, Story Point, nhãn (CF-06)

## 1. Truy vết

| Cam kết | Use case | Yêu cầu / quy tắc | Quyết định |
|---|---|---|---|
| CF-06: tạo công việc cha, giao việc, tự nhận việc, Story Point quy đổi giờ | UC05 nhánh A (tạo + giao), nhánh C (tự nhận); UC03 (nhãn) | YCCN-13, 22, 23, 31, 33; R01, R09, R10, R13, R15, R20; D01, D18 | B1 (1 SP = 4 giờ, Admin sửa), quyết định C 20/11 nhánh `feature/tasks` (thang Fibonacci, chỉ nhận ở nhóm todo, ≤ 10 nhãn…) |

## 2. Bản đồ code

| Tầng | File | Nội dung |
|---|---|---|
| Domain | `internal/domain/task.go` | `Task`, `NormalizeTaskTitle` (≤ 200), `NormalizeTaskDescription` (≤ 5000), `ValidateStoryPoint` (1, 2, 3, 5, 8, 13, 21), `EstimateMinutes(sp, h)`, `ValidateStoryPointHours` (1–40), `NormalizeLabelIDs` (≤ 10), `CanBeAssigned` |
| Application | `internal/application/task/service.go` | `Create`, `Update`, `Claim`, `Get`, `List`, `ListMine`, `MyWIP`, `fields`, `estimate`, `checkAssignee`, `checkWIP`, `lockForWrite`, `notifyAssigned`, `reloadAndPublish` |
| Application | `internal/application/setting/service.go`, `label/service.go` | Hệ số B1; danh mục nhãn |
| Infrastructure | `infrastructure/postgres/task_repo.go`; `db/queries/task.sql`, `label.sql`, `system_setting.sql` | Truy vấn trên `task_view`; `FirstTodoColumn`; `SetAssignee` |
| Transport | `transport/httpapi/task_handler.go` | `/projects/{id}/tasks`, `/tasks/{id}`, `/tasks/{id}/claim`, `/me/tasks`, `/me/wip`, `/labels`, `/settings` |
| CSDL | `…095746_create_task_tables.sql`, `…204233_add_kanban_wip_version_history.sql` | `task`, `task_label`, `label`, `system_setting`, cột `task.version` |
| Frontend | `features/tasks/` (`TaskFormDialog`, `ProjectTasksPanel`, `TaskTable`, `TaskDetailDialog`, `MyTasksView`, `LabelsPanel`, `SettingsPanel`, `model/schemas.ts`) | |

## 3. Đường đi của request

### 3.1. Manager tạo công việc (`POST /projects/{id}/tasks`)

1. `projects.Get` kiểm quyền xem, rồi `RequireProjectManager`: **chỉ Manager phụ trách** được tạo.
2. `fields(in)`: chuẩn hóa tiêu đề, mô tả; SP phải thuộc thang Fibonacci; nhãn bỏ trùng, ≤ 10.
3. Có SP thì `estimate`: đọc **hệ số hiện tại** từ `system_setting`, tính `estimated_minutes = sp × h × 60`, rồi **lưu luôn** (ảnh chụp, R01).
4. Transaction:
   - `checkAssignee`: người nhận phải là thành viên, vai trò Manager/Member, chưa bị khóa.
   - `FirstTodoColumn`: việc mới **luôn vào cột todo đầu tiên**.
   - Chèn `task` + `task_label`.
   - `notifyAssigned`: có người nhận khác người tạo thì ghi thông báo `task_assigned` **trong cùng transaction**.
5. Sau commit, `reloadAndPublish(EventTaskCreated)` gửi WebSocket tới người đang mở bảng.

### 3.2. Member tự nhận việc (`POST /tasks/{id}/claim`)

`task.Service.Claim` (`application/task/service.go` khoảng dòng 362):
1. Việc phải là việc **cha**. Người gọi phải có quyền `tasks.claim` (**chỉ Member**).
2. Transaction + `lockForWrite`: khóa dự án, rồi khóa việc.
3. Trên dữ liệu đã khóa:
   - Đã có người nhận → `ErrTaskAlreadyAssigned` (409). **Đây chính là R10.**
   - Không ở nhóm todo → `ErrTaskNotClaimable`.
   - Người nhận không hợp lệ → 403.
   - `checkWIP`: đã đủ WIP trong dự án → `ErrWIPLimitReached`. Đây là R09, chỉ đếm việc cha (R20).
4. `SetAssignee`. Nhận việc **không đổi cột**.

### 3.3. Sửa công việc (`PUT /tasks/{id}`)

1. Chỉ Manager phụ trách được sửa.
2. Story Point:
   - **SP không đổi** → giữ `estimated_minutes` cũ, kể cả khi Admin đã đổi hệ số. Như vậy báo cáo quá khứ không đổi (R01).
   - **SP đổi** → tính lại theo hệ số hiện tại.
   - **Bỏ SP** → dự kiến về rỗng.
3. Đổi người nhận của việc **đang làm** → kiểm WIP của người mới.

## 4. Quy tắc nghiệp vụ

| Quy tắc | Cài đặt | Test |
|---|---|---|
| R01 dự kiến = SP × hệ số, **lưu ảnh chụp** | `estimate` + nhánh `switch` trong `Update` | `TestEstimateMinutes_CF06_B1`, `TestUpdate_ReplaceAndEstimateSnapshot_CF06_B1`, `TestCreate_NoStoryPointNoEstimate_CF06` |
| SP theo Fibonacci | `ValidateStoryPoint` (domain); CSDL chỉ CHECK 1–100 | `TestValidateStoryPoint_CF06` |
| SP chỉ ở việc cha | CSDL `ck_task_story_point_parent_only` | `tc_constraints_integration_test.go` |
| R10 không nhận việc đã có người | khóa dòng + kiểm `AssigneeID != nil` | `TestClaim_MemberTakesUnassignedTodo_CF06`, `TestClaim_Rules_CF06` |
| R09, R20 WIP khi nhận việc, chỉ đếm việc cha | `checkWIP` → `CountProjectWIP` | `TestClaim_BlockedWhenWIPFull_CF05`, `TestUpdate_ReassignInProgressChecksNewAssigneeWIP_CF05` |
| Chỉ Manager phụ trách tạo/sửa; Member không giao việc cho người khác | `RequireProjectManager` | `TestCreate_OnlyProjectManager_CF06`, `TestTaskAPI_ForbiddenWrites_CF06` |
| Người nhận phải là thành viên hợp lệ | `checkAssignee` + `CanBeAssigned` | `TestCanBeAssigned_CF06` |
| Hệ số B1 từ 1–40 | `ValidateStoryPointHours` + CHECK `ck_system_setting_story_point_hours` | `TestValidateStoryPointHours_CF06_B1` |

## 5. Dữ liệu

```sql
-- R01: so ảnh chụp với hệ số hiện tại. Khác nhau nghĩa là Admin đã đổi hệ số sau khi đặt SP — ĐÚNG thiết kế.
SELECT t.title, t.story_point, t.estimated_minutes / 60.0 AS gio_du_kien,
       t.story_point * s.int_value AS gio_neu_tinh_lai_hom_nay
FROM task t CROSS JOIN system_setting s
WHERE s.key = 'story_point_hours' AND t.parent_task_id IS NULL AND t.story_point IS NOT NULL
ORDER BY t.created_at DESC LIMIT 20;

-- Việc cha chưa có Story Point (ảnh hưởng báo cáo, xem mục 6 và file 09)
SELECT p.name AS du_an, v.title, v.column_name, v.status_group
FROM task_view v JOIN project p ON p.id = v.project_id
WHERE v.parent_task_id IS NULL AND v.story_point IS NULL
ORDER BY v.status_group DESC, p.name;
```

## 6. Đối chiếu thiết kế

| Thiết kế | Code | Đánh giá |
|---|---|---|
| D01, R01: lưu ảnh chụp dự kiến | Đúng | ✅ |
| Bảng 4.16: hệ số quy đổi **theo dự án** (`story_point_to_hour_rate`) | Hệ số **toàn hệ thống** (B1) | ⚠️ Sửa D01/Bảng 4.16, hoặc ghi "bản cài đặt dùng một hệ số chung, Admin cấu hình" |
| Bảng 4.22: `estimated_hours numeric(6,2)`, `deadline`, `board_column_id`, `reporter_id` | `estimated_minutes integer`, `due_date`, `column_id`, `created_by` | ⚠️ Lưu **phút nguyên** để tránh sai số số thực khi cộng. Đổi tên cột trong quyển |
| Bảng 4.22: CHECK SP thuộc {1, 2, 3, 5, 8, 13, 21} ở CSDL | CSDL chỉ CHECK 1–100; Fibonacci chặn ở domain | ⚠️ Có issue #6. Muốn chặt thì tạo **migration mới** (file 12, công thức 4) |
| **R02 / D18: việc cha phải có SP trước khi vào nhóm đang làm** | **Không chặn** ở đâu cả | ❌ **Nên bổ sung.** Đây là luật trong quyển, và thiếu nó khiến báo cáo sai (việc Done có SP rỗng → dự kiến 0 → "vượt giờ"). Cách thêm: mục 8 |
| **R15: phát hiện tranh chấp khi sửa** | `Update` khóa dòng nhưng **không nhận `version` từ client**. Hai Manager mở form cùng lúc thì người lưu sau ghi đè | ❌ Kéo thả và nghiệm thu có kiểm `version`; form sửa thì không. Cách thêm: mục 8 |
| R08: hạn không vượt ngày kết thúc chu kỳ | Không có chu kỳ (sprint là phần Mở rộng) | ❌ Mở rộng |
| R13: chỉ gắn nhãn dự án bật (`project_label`) | Gắn được mọi nhãn hệ thống | ⚠️ Không có `project_label`. Ghi lại trong quyển |
| Bảng 4.15 `label.color_hex`, `is_active` | Không có | ⚠️ Màu nhãn tính ở frontend (`LabelChip`) |
| Bảng 4.22 `assignment_status` + bảng `task_assignment` (YCCN-34: Member chấp nhận/từ chối phân công) | Không có; giao là có hiệu lực ngay | ❌ YCCN-34 chưa có. Nằm ngoài CF-06 nên ghi "chưa cài đặt" |
| UC05 5a: dự án có thể bắt buộc chỉ định người nhận | Luôn cho tạo việc chưa giao | ⚠️ |
| Bảng 4.22 `is_at_risk`, `completed_at`, `completed_sprint_id`, `sprint_id` | Không có. Mốc Done **suy ra** từ `task_move_history` | ⚠️ / ❌ Xem file 09 |

## 7. Tự kiểm tra

- 🔎 Đọc `Update`, giải thích từng nhánh `switch` về Story Point bằng một ví dụ:
  - Hệ số đang là 4. Đặt SP 5 → 20 giờ.
  - Admin đổi hệ số thành 6.
  - Sửa tiêu đề → vẫn 20 giờ.
  - Đổi SP thành 8 → 48 giờ.
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/application/task -run 'Claim|Update|Create' -v
  ```
- 🔎 Thử tranh chấp nhận việc:
  - Mở hai trình duyệt bằng hai tài khoản Member khác nhau trong cùng dự án.
  - Cùng bấm "Nhận việc" trên một thẻ chưa giao.
  - Một người thành công, người kia nhận 409 với thông báo tiếng Việt.
- 🔎 Thử lỗ hổng R15:
  - Mở form Sửa cùng một việc ở hai tab Manager.
  - Tab 1 đổi tiêu đề thành "A" rồi lưu. Tab 2 đổi hạn rồi lưu.
  - Tiêu đề quay về giá trị cũ, vì tab 2 gửi cả form.
  - Đó là bằng chứng cho dòng ❌ ở mục 6.

## 8. Hai sửa đổi nhỏ nên cân nhắc (không phải đập đi xây lại)

### 8.1. Bổ sung R02 (chặn vào nhóm đang làm khi chưa có SP)

1. `domain/kanban.go`: thêm vào struct `Move` trường `ParentHasSP bool`. Trong `CheckMove`, nếu `To == GroupInProgress && From != GroupInProgress && !m.ParentHasSP` thì trả `ErrTaskStoryPointRequired`.
2. `domain/errors.go`: khai báo lỗi mới. `transport/httpapi/errors.go`: ánh xạ 422 `TASK_STORY_POINT_REQUIRED` với câu *"Cần ước lượng Story Point trước khi bắt đầu công việc"*.
3. `application/kanban/service.go` `checkRules`: truyền `task.StoryPoint != nil` vào `Move`.
4. Frontend `features/kanban/model/dropRules.ts`: chặn sớm cùng lý do để không phải chờ server.
5. Test: thêm ca vào `TestCheckMove_CF04` và `service_test.go`.
6. Dữ liệu cũ: chạy câu SQL ở mục 5 để liệt kê việc đang làm mà thiếu SP, rồi Manager bổ sung SP **qua giao diện**. Không cần migration.

### 8.2. Bổ sung kiểm `version` cho form sửa (R15)

1. `application/task/service.go`: thêm `Version *int` vào `Input`. Trong `Update`, sau `lockForWrite`, nếu `in.Version != nil && *in.Version != locked.Version` thì trả `ErrTaskVersionConflict` (lỗi này đã có và đã được ánh xạ 409).
2. `transport/httpapi/dto.go`: thêm `version` vào body của PUT.
3. Frontend `TaskFormDialog`: gửi `task.version` đang hiển thị. Gặp 409 thì báo *"Công việc vừa được người khác sửa, tải lại để xem bản mới"*.
4. Không cần đổi CSDL, vì cột `version` đã có và `Update` trong `task.sql` đã tăng `version`.

## 9. Câu hỏi phản biện

💬 **Vì sao lưu dự kiến thay vì tính lại khi đọc?**
Nếu tính lại, Admin đổi hệ số từ 4 lên 6 thì mọi báo cáo đã chốt sẽ đổi theo. Báo cáo lịch sử phải bất biến (R01, quyển mục 4.1.5).

💬 **Vì sao lưu phút mà không lưu giờ?**
Số nguyên cộng không sai số. Log 20 phút ba lần ra đúng 60 phút, trong khi `0.333 × 3` không ra đúng 1. Frontend đổi sang giờ khi hiển thị (`shared/lib/format.ts`).

💬 **Nhận việc của bạn khác mô tả R10 trong quyển?**
Đúng. Quyển dùng `UPDATE … WHERE assignee_id IS NULL`. Code dùng `SELECT … FOR UPDATE` rồi kiểm tra, vì trong cùng transaction còn phải đếm WIP. Cả hai đều chống được hai người cùng nhận (xem file 00 mục 5).

💬 **CEO có tạo được công việc không?**
Theo code thì không, `RequireProjectManager` chặn. Theo D06 của quyển thì có. Xem file 01 mục 7 để thống nhất.

## Checklist

- [ ] Giải thích R01 bằng ví dụ ở mục 7
- [ ] Làm thí nghiệm tranh chấp nhận việc
- [ ] Làm thí nghiệm R15 và quyết định có sửa (mục 8.2)
- [ ] Quyết định R02 (mục 8.1); nếu không làm thì ghi rõ trong quyển là hạn chế
- [ ] Sửa Bảng 4.22 cho đúng tên cột thật (`column_id`, `due_date`, `estimated_minutes`…)
