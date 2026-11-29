# 07 — Ghi nhận giờ thực tế / Log time (CF-08)

## 1. Truy vết

| Cam kết | Use case | Yêu cầu / quy tắc | KPI | Quyết định |
|---|---|---|---|---|
| CF-08: log time trên công việc cha và con | UC06 | YCCN-36, 37; R03, R04, R05; D… | **KPI 2**: 0 việc gốc Done mà không có giờ | Quyết định C ngày 28/11 nhánh `feature/logtime` |

## 2. Bản đồ code

| Tầng | File | Nội dung |
|---|---|---|
| Domain | `internal/domain/timelog.go` | `TimeLogMaxMinutes = 1440`, `TimeLogNoteMaxRunes = 500`, `TimeLogDoneWindow = 24h`, `vnZone` (UTC+7 cố định), `NormalizeTimeLog`, `CheckLogWindow`, `ResolveWorkDate`, `CheckTimeLogActor`, `CheckTimeLogDelete` |
| Application | `internal/application/timelog/service.go` | `List` (gồm log của con), `Create`, `Delete`, `checkActor`, `rootOf`, `checkWindows`, `publishRoot` |
| Infrastructure | `infrastructure/postgres/timelog_repo.go`; `db/queries/time_log.sql` (`LastDoneAt`…) | |
| Transport | `transport/httpapi/timelog_handler.go` | `GET/POST /tasks/{id}/time-logs`, `DELETE /time-logs/{logId}` |
| CSDL | `db/migrations/20261127114535_add_time_log.sql` | Bảng `time_log`; `task_view` thêm `logged_minutes`, `actual_minutes`, `subtask_count`, `subtask_done_count` |
| Frontend | `features/tasks/components/TimeLogSection.tsx`, `LogTimeDialog.tsx`, `model/timeLogForm.ts`; `shared/ui/HoursLevelMark.tsx`, `shared/lib/hoursLevel.ts` | Ô số giờ nhận "1,5" hoặc "1.5", làm tròn sang phút |

## 3. Đường đi của request (`POST /tasks/{id}/time-logs` với `{minutes, note, workDate?}`)

1. `view`: xem được dự án.
2. `checkActor` (kiểm sớm, ngoài transaction):
   - Tìm **việc gốc** (`rootOf`): việc con thì lấy cha.
   - `CheckTimeLogActor`: Manager phụ trách, hoặc **người nhận của việc gốc**. CEO và Admin bị cấm.
3. `NormalizeTimeLog`: 1 ≤ phút ≤ 1440; ghi chú bắt buộc, 1–500 ký tự.
4. `ResolveWorkDate`:
   - Bỏ trống → hôm nay theo giờ Việt Nam.
   - Không được là ngày tương lai, không được trước ngày tạo công việc.
5. Transaction:
   - Khóa dự án → khóa công việc.
   - **Kiểm lại** người được log trên dữ liệu đã khóa (việc có thể vừa bị giao lại).
   - `checkWindows(now, locked, root)`: nếu chính công việc **hoặc việc cha** đang ở nhóm done và đã vào done **quá 24 giờ** thì chặn, trả 409 `TIME_LOG_CLOSED`. Mốc "vào done" lấy từ `LastDoneAt` (lịch sử chuyển cột); không có lịch sử thì dùng `updated_at`.
   - Chèn `time_log`.
6. Sau commit, `publishRoot` phát `task.updated` cho **việc gốc**, để thanh giờ trên thẻ Kanban cập nhật ngay ở người khác.

**Xóa** (`DELETE /time-logs/{id}`): chỉ **người đã ghi** xóa được (`CheckTimeLogDelete`), và cũng theo luật 24 giờ.

## 4. Giờ thực tế được tính ở đâu?

Code **không lưu** tổng giờ vào bảng `task`. Mỗi lần đọc, `task_view` tính:

```text
logged_minutes = SUM(time_log.minutes) của chính công việc
actual_minutes = logged_minutes + SUM(time_log.minutes) của mọi việc con
```

Báo cáo (file 09), thẻ Kanban (thanh giờ) và chi tiết công việc đều đọc từ `task_view`, nên **chỉ có một nguồn số liệu**.

## 5. Quy tắc nghiệp vụ

| Quy tắc | Cài đặt | Test |
|---|---|---|
| R03: mỗi lần ghi > 0 và ≤ 24 giờ | `NormalizeTimeLog` + CHECK `ck_time_log_minutes (1–1440)` | `TestNormalizeTimeLog_BVAAndErrorGuessing_CF08`, `TestTimeLog_BoundaryValuesStored_DB_CF08` |
| R04: không ghi vào việc Done quá 24 giờ (đúng 24 giờ vẫn ghi được) | `CheckLogWindow` + `checkWindows` (xét cả việc cha) | `TestCheckLogWindow_Boundaries_CF08`, `TestCreateDoneWindow_CF08`, `TestTimeLog_DoneWithin24h_DB_CF08` |
| Bị từ chối nghiệm thu (rời Done) thì mở lại cho ghi | `CheckLogWindow` chỉ xét khi đang ở nhóm done | `TestCreate_ReopenedAfterDone_CF08` |
| Ngày làm việc theo giờ VN, không tương lai, không trước ngày tạo việc | `ResolveWorkDate` | `TestResolveWorkDate_VNMidnightBoundary_CF08` |
| Ai được ghi | `CheckTimeLogActor` (bảng quyết định) | `TestCheckTimeLogActor_DecisionTable_CF08`, `TestTimeLog_PermissionMatrix_DB_CF08` |
| Việc bị giao lại / chuyển Done **đúng lúc đang ghi** | Kiểm lại trong transaction | `TestCreate_ReassignedDuringTx_CF08`, `TestCreate_DoneDuringTx_CF08` |
| Ghi thất bại thì không để lại log | Rollback | `TestCreateRollback_NoLogLeft_CF08` |
| Chỉ tác giả xóa log của mình | `CheckTimeLogDelete` | `TestDelete_CF08`, `TestDelete_MoreCases_CF08` |

## 6. Dữ liệu

```sql
-- KPI 2: việc gốc đã Done mà KHÔNG có giờ (kể cả giờ của con). Mục tiêu: 0 dòng.
SELECT p.name AS du_an, v.title, v.column_name
FROM task_view v JOIN project p ON p.id = v.project_id
WHERE v.parent_task_id IS NULL AND v.status_group = 'done' AND v.actual_minutes = 0;

-- R03 theo NGÀY: một người ghi quá 24 giờ trong một ngày (code hiện KHÔNG chặn, xem mục 7)
SELECT u.full_name, l.work_date, sum(l.minutes) / 60.0 AS tong_gio
FROM time_log l JOIN app_user u ON u.id = l.user_id
GROUP BY u.full_name, l.work_date HAVING sum(l.minutes) > 1440;

-- Bảng công tuần này của một người (giống khối "Giờ của tôi tuần này")
SELECT l.work_date, t.title, l.minutes / 60.0 AS gio, l.note
FROM time_log l JOIN task t ON t.id = l.task_id
WHERE l.user_id = (SELECT id FROM app_user WHERE email = 'member@worktrack.local')
  AND l.work_date >= date_trunc('week', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::date
ORDER BY l.work_date, l.created_at;
```

## 7. Đối chiếu thiết kế

| Thiết kế | Code | Đánh giá |
|---|---|---|
| UC06 luồng chính, 3b (log vào con, cộng lên cha), 5a (sai dữ liệu), 5b (Done quá 24 giờ) | Đúng | ✅ |
| **R05: cộng dồn `actual_hours` trong cùng transaction (cột lưu sẵn)** | **Không có cột.** Tính khi đọc trong `task_view` | ⚠️ Khác cách, **cùng mục tiêu** "tổng và chi tiết không bao giờ lệch", thậm chí chắc hơn vì không có hai nơi lưu. Đánh đổi là hiệu năng khi dữ liệu lớn. 👉 Sửa R05, Bảng 4.2 (`actualHours`, `AddTimeLog`) và Bảng 4.22 trong quyển. Đây là câu hội đồng **rất hay hỏi** |
| **R03: không vượt 24 giờ **một ngày**** | Chỉ chặn **mỗi lần ghi** ≤ 24 giờ. Ba lần ghi 10 giờ cùng ngày vẫn lọt | ❌ Có thể bổ sung ở application với ít thay đổi: trong transaction, `SELECT COALESCE(sum(minutes),0) FROM time_log WHERE user_id=$1 AND work_date=$2`, cộng số mới > 1440 thì trả lỗi `TIME_LOG_DAY_LIMIT`. Cần **khóa** để hai lần ghi song song không cùng lọt: dùng `pg_advisory_xact_lock(hashtext(user_id::text || work_date::text))`. Không cần migration |
| **YCCN-37: chỉnh sửa bản ghi thời gian** + Bảng 4.27 `time_log.version` | **Không có sửa**; chỉ xóa rồi ghi lại. Không có cột `version` | ❌ Quyết định C 28/11: "phạm vi Lõi không yêu cầu sửa log". Bản cam kết CF-08 không nhắc sửa. 👉 Ghi rõ trong quyển; bỏ luồng 3a của UC06 hoặc đánh dấu Mở rộng |
| Bảng 4.27 `hours numeric(4,2)`, `description`, `logged_at` | `minutes integer`, `note`, `created_at` | ⚠️ Đổi tên trong quyển; lý do lưu phút ở file 04 mục 9 |
| **Bảng 4.27 `task_id` ON DELETE RESTRICT** | **CASCADE** | ❌ Xem file 06 mục 7 |
| Bảng 4.27 CHECK `work_date` không vượt hôm nay | Kiểm ở Go (`ResolveWorkDate`); CSDL không có CHECK | ⚠️ CHECK với `now()` không ổn định nên kiểm ở ứng dụng là hợp lý. Ghi chú trong quyển |
| UC06 6a: phát hiện tranh chấp khi sửa bản ghi | Không có sửa nên không áp dụng | — |
| Không có Log time từ CEO/Admin | Đúng theo quyết định | ✅ |
| Ai được log: người nhận việc gốc + Manager phụ trách (để ghi bù) | Quyển UC06 tác nhân "Nhân viên, Quản lý dự án" | ✅ |

## 8. Tự kiểm tra

- 🔎 Đọc `checkWindows` và trả lời: vì sao truyền **cả** `locked` lẫn `root`? (Gợi ý: cha đã nghiệm thu xong thì giờ của con cộng lên cha cũng phải bị khóa.)
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/domain -run 'TimeLog|LogWindow|WorkDate' -v
  cd backend && go test ./internal/application/timelog -v
  ```
- 🔎 Thử biên 24 giờ. Chỉ làm trên **CSDL dev**, với một việc **thử** đã ở cột Done:
  1. Lùi mốc vào Done 25 giờ (commit thật để API nhìn thấy):
     ```sql
     UPDATE task_move_history SET moved_at = moved_at - interval '25 hours'
     WHERE id = (SELECT id FROM task_move_history WHERE task_id = '<id việc thử>' ORDER BY moved_at DESC LIMIT 1);
     ```
  2. Mở việc đó trên giao diện. Hộp Log giờ phải đổi thành khối khóa, và gọi API phải nhận 409 `TIME_LOG_CLOSED`.
  3. Đặt lại mốc: chạy lại câu trên với `+ interval '25 hours'`.

  Hoặc đọc test integration `TestTimeLog_DoneWithin24h_DB_CF08` để thấy cách dựng dữ liệu biên mà không đụng CSDL dev.
- 🔎 Chạy câu KPI 2 ở mục 6 trên dữ liệu thực nghiệm. Đây là bằng chứng cho bản cam kết.

## 9. Câu hỏi phản biện

💬 **Quyển nói cộng dồn trong cùng giao dịch, sao code không có cột tổng giờ?**
Tính khi đọc bằng view nên tổng **luôn** bằng chi tiết. Không cần lo cập nhật cột tổng bị quên ở đường xóa log, xóa việc con hay giao lại.

Chi phí: mỗi lần đọc phải `SUM`. Với quy mô SME (vài nghìn log) và chỉ mục `ix_time_log_task`, chi phí này nhỏ. Khi lớn hơn có thể chuyển sang materialized view hoặc cột cộng dồn có trigger.

💬 **Vì sao không cho ghi vào việc đã Done quá 24 giờ?**
Báo cáo độ lệch giờ được chốt khi việc xong. Cho ghi mãi về sau thì con số sau nghiệm thu thay đổi, mất tính minh bạch (quyển mục 2.1.6). 24 giờ là khoảng ân hạn để ghi bù cuối ngày.

💬 **Sao lại lấy "lúc vào Done" từ lịch sử chuyển cột mà không có cột `completed_at`?**
Lịch sử đã có sẵn từ CF-04, và lấy từ đó thì không thêm cột cần đồng bộ.

Hạn chế: đổi nhóm của cột sau khi đã có việc thì mốc có thể lệch (báo cáo gộp bước 11, mục f). Hãy nói hạn chế này trước khi bị hỏi.

## Checklist

- [ ] Giải thích được `task_view.actual_minutes` và vì sao không có cột tổng
- [ ] Giải thích luật 24 giờ, kể cả trường hợp việc con của việc cha đã Done
- [ ] Chạy câu KPI 2 trên dữ liệu thực nghiệm
- [ ] Quyết định R03 theo ngày (bổ sung hay ghi hạn chế)
- [ ] Quyết định YCCN-37 (sửa log): sửa quyển
- [ ] Sửa R05, Bảng 4.2, 4.22, 4.27 trong quyển
