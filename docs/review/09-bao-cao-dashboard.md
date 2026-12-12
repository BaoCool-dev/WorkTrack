# 09 — Báo cáo hiệu suất và Dashboard CEO (CF-10, CF-11)

> ⚠️ **File quan trọng nhất cho buổi bảo vệ.** Công thức ở đây phải khớp **từng chữ** giữa quyển (mục 4.2.6), code và con số trên màn hình. Hiện có **hai công thức lệch quyển** (mục 6).

## 1. Truy vết

| Cam kết | Use case | Yêu cầu / quy tắc | KPI | Quyết định |
|---|---|---|---|---|
| CF-10: tỷ lệ tuân thủ thời hạn, độ lệch giờ Estimated / Actual | UC08 | YCCN-29; R17; D05; mục 4.2.6 | **KPI 3**: khớp 100% với số tính tay trên ≥ 30 việc (`docs/testing/kpi3-report-fixture.md`, 32 việc) | Quyết định C 28–29/11 nhánh `feature/reports` |
| CF-11: Dashboard toàn công ty cho CEO, chỉ xem | UC08 | YCCN-40, 41; D06 | | `CLAUDE.md` §5.2 |

## 2. Bản đồ code

| Tầng | File | Nội dung |
|---|---|---|
| Domain | `internal/domain/report.go` | `ReportTask`, `Deadline()` (on_time / late / no_due / open), `Overdue()`, `HoursLevelOf` (ngưỡng 20%), `percent` (mẫu số 0 → nil), `summaryAcc.add` / `finish` (**mọi công thức ở đây**), `BuildProjectReport`, `BuildCompanyReport`, `WeekRange`, `WeeklyTargetMinutes = 40 giờ` |
| Application | `internal/application/report/service.go` | `ProjectReport` (Manager phụ trách hoặc CEO), `CompanyReport` (chỉ CEO), `MyWeek` |
| Infrastructure | `db/queries/report.sql` (`ListProjectReportTasks`, `ListCompanyReportTasks`, `ListReportProjects`, `SumUserMinutesBetween`); `infrastructure/postgres/report_repo.go` | SQL **chỉ lấy dòng**, Go tính công thức |
| Transport | `transport/httpapi/report_handler.go` | `GET /projects/{id}/reports`, `GET /reports/company`, `GET /me/week-hours`. **Chỉ có GET** |
| Frontend | `features/reports/` (`ProjectReport`, `CompanyDashboard`, `SummaryCards`, `StatCard`, `HoursByAssignee`, `ReportTables`, `WeekHours`, `model/format.ts`); `shared/lib/hoursLevel.ts` | Biểu đồ tự vẽ bằng div/SVG, không dùng thư viện |

> 💡 **Vì sao công thức nằm ở Go mà không nằm trong SQL như quyển?**
> Để **test KPI 3 mà không cần CSDL**: `TestBuildProjectReport_KPI3` đưa 32 việc mẫu vào và so với số tính tay. SQL chỉ lấy dòng thô (`report.sql`).
> Đánh đổi: đọc hết việc gốc của dự án vào bộ nhớ. Với quy mô SME (vài trăm đến vài nghìn việc) thì đủ nhanh.

## 3. Đường đi của request (`GET /projects/{id}/reports`)

1. `projects.Get`: xem được dự án.
   - Không phải CEO thì `RequireProjectManager`. Vì vậy **Member nhận 403**; Manager không phụ trách cũng 403; Admin nhận 404.
2. `ListProjectReportTasks` lấy mọi **việc gốc** của dự án từ `task_view`, kèm:
   - `actual_minutes`: giờ cha + giờ con.
   - `done_at`: **lần gần nhất** chuyển từ ngoài nhóm done vào done, theo `task_move_history`. Thiếu lịch sử thì dùng `updated_at`.
   - `reviewed`: từng có biên bản. `rejected`: từng bị từ chối ít nhất 1 lần.
3. `BuildProjectReport(tasks, now)`: cộng dồn tổng chung, cộng dồn theo từng người (nhóm "Chưa giao" ở cuối), và từng dòng việc.

## 4. Công thức thực tế trong code (`domain/report.go`)

| Chỉ số | Công thức code | Ghi chú |
|---|---|---|
| Đếm theo nhóm | số việc gốc todo / in_progress / done | |
| Tiến độ SP | Σ SP việc Done / Σ SP mọi việc | Việc không SP tính là 0 |
| **Tuân thủ thời hạn** | **on_time ÷ (on_time + late + no_due)** | Việc Done **không có hạn** vẫn nằm trong **mẫu số** |
| Đúng hạn | ngày Done (giờ VN) ≤ `due_date` | Xong 23:30 ngày đến hạn vẫn là đúng hạn |
| Giờ dự kiến / thực tế | Σ `estimated_minutes` / Σ `actual_minutes` **chỉ việc Done** | **Cộng tổng trước rồi mới so** (đúng lập luận của quyển) |
| Độ lệch | Σ thực tế − Σ dự kiến (phút) | |
| Mức giờ (màu) | `(a − e) × 5 < e` ⇔ vượt < 20% là vàng, ≥ 20% là đỏ, ≤ dự kiến là xanh | So bằng số nguyên, tránh sai số ở biên (B5) |
| **Tỷ lệ làm lại** | **số việc từng bị từ chối ≥ 1 lần ÷ số việc đã qua nghiệm thu** | Đếm theo **việc**, không theo biên bản |
| Quá hạn | chưa Done và hạn < hôm nay (giờ VN) | |
| Mẫu số = 0 | trả `null`, giao diện hiện "—" | Không hiện 0% hay 100% gây hiểu nhầm |
| Toàn công ty | Tính lại từ **toàn bộ việc**, không lấy trung bình tỷ lệ các dự án | Trung bình của tỷ lệ sai khi số việc mỗi dự án khác nhau |

## 5. Dữ liệu: tự tính tay để đối chiếu với màn hình

```sql
-- Tuân thủ thời hạn của một dự án, tính CẢ HAI cách để thấy khác biệt (mục 6)
WITH d AS (
  SELECT v.id, v.due_date,
         (COALESCE((SELECT max(h.moved_at) FROM task_move_history h
                    JOIN board_column c ON c.id = h.to_column_id
                    LEFT JOIN board_column f ON f.id = h.from_column_id
                    WHERE h.task_id = v.id AND c.status_group = 'done'
                      AND f.status_group IS DISTINCT FROM 'done'), v.updated_at)
          AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS ngay_done
  FROM task_view v
  WHERE v.project_id = (SELECT id FROM project WHERE name = 'Tên dự án của bạn')
    AND v.parent_task_id IS NULL AND v.status_group = 'done'
)
SELECT count(*) FILTER (WHERE due_date IS NOT NULL AND ngay_done <= due_date) AS dung_han,
       count(*) FILTER (WHERE due_date IS NOT NULL AND ngay_done >  due_date) AS tre,
       count(*) FILTER (WHERE due_date IS NULL)                               AS khong_han,
       round(100.0 * count(*) FILTER (WHERE due_date IS NOT NULL AND ngay_done <= due_date)
             / NULLIF(count(*), 0), 1)                                         AS ty_le_theo_CODE,
       round(100.0 * count(*) FILTER (WHERE due_date IS NOT NULL AND ngay_done <= due_date)
             / NULLIF(count(*) FILTER (WHERE due_date IS NOT NULL), 0), 1)     AS ty_le_theo_QUYEN
FROM d;

-- Tỷ lệ làm lại, cả hai cách
SELECT round(100.0 * count(DISTINCT r.task_id) FILTER (WHERE r.decision = 'rejected')
             / NULLIF(count(DISTINCT r.task_id), 0), 1) AS theo_CODE_dem_viec,
       round(100.0 * count(*) FILTER (WHERE r.decision = 'rejected')
             / NULLIF(count(*), 0), 1)                  AS theo_QUYEN_dem_bien_ban
FROM task_review r JOIN task t ON t.id = r.task_id
WHERE t.parent_task_id IS NULL
  AND r.project_id = (SELECT id FROM project WHERE name = 'Tên dự án của bạn');
```

## 6. Đối chiếu thiết kế

### 6.1. ❌ Tuân thủ thời hạn: mẫu số khác quyển

- **Quyển (4.2.6):** *"Điều kiện thời hạn khác rỗng là bắt buộc… nếu không loại các công việc không đặt thời hạn ra khỏi mẫu số, tỷ lệ tuân thủ sẽ bị kéo xuống một cách vô căn cứ."* Như vậy mẫu số = việc Done **có hạn**.
- **Code:** mẫu số = **mọi** việc Done. Quyết định C ngày 28/11 ghi rõ: *"sửa sau review — bản đầu bỏ việc không hạn khỏi mẫu số, trái công thức skill"*. Tức là Agent đã theo file skill `.claude/skills/worktrack-domain/SKILL.md` (dòng 48: "÷ tổng việc Done"), **không theo quyển**. Gốc của lệch là chính file skill này, do Claude soạn lúc dựng bộ cấu hình và chưa đối chiếu với mục 4.2.6. Đây là một **lỗi của AI đáng ghi vào AI Usage Log** (metric M16: lỗi hoặc ảo giác của AI đã phát hiện và sửa, kèm phân tích nguyên nhân).

Ví dụ: 10 việc Done gồm 6 đúng hạn, 2 trễ, 2 không hạn.

| Cách | Mẫu số | Kết quả |
|---|---|---|
| Quyển | 6 + 2 = 8 | **75,0%** |
| Code | 10 | **60,0%** |

👉 **Bạn phải chọn một.** Lập luận của quyển chặt hơn: không có hạn thì không thể nói là trễ. Nếu chọn theo quyển thì sửa ít:
1. `domain/report.go` `finish()`: `percent(k.onTime, k.onTime+k.late)`.
2. Sửa chú thích trên struct `Compliance`.
3. Cập nhật số kỳ vọng trong `report_test.go`, `docs/testing/kpi3-report-fixture.md` và skill `.claude/skills/worktrack-domain` (để Agent không sửa ngược lại).
4. Giao diện: giữ dòng "n việc không đặt hạn, không tính vào tỷ lệ".

Không cần đổi CSDL.

### 6.2. ❌ Tỷ lệ làm lại: đếm biên bản hay đếm việc

- **Quyển:** số **biên bản** `rejected` ÷ tổng số **biên bản**.
- **Code:** số **việc** từng bị từ chối ÷ số **việc** đã nghiệm thu.

Ví dụ: việc A bị từ chối 2 lần rồi duyệt (3 biên bản); B duyệt ngay (1); C duyệt ngay (1).

| Cách | Kết quả | Ý nghĩa |
|---|---|---|
| Quyển | 2 / 5 = **40%** | "Bao nhiêu lần bàn giao bị trả lại" |
| Code | 1 / 3 = **33,3%** | "Bao nhiêu việc phải làm lại ít nhất một lần" |

Cả hai đều hợp lý nhưng trả lời hai câu hỏi khác nhau. Chọn một, rồi sửa quyển hoặc sửa `summaryAcc` (cần thêm số biên bản vào `ReportTask`, sửa SQL `report.sql`).

### 6.3. Các điểm còn lại

| Thiết kế | Code | Đánh giá |
|---|---|---|
| R17: chỉ tính việc gốc | `WHERE v.parent_task_id IS NULL` trong `report.sql` | ✅ |
| Độ lệch: giờ con cộng lên cha, **cộng tổng rồi mới chia** | `actual_minutes` + `summaryAcc` | ✅ Đúng lập luận thống kê của quyển |
| **D05: chu kỳ (sprint) là kỳ gốc của mọi chỉ số**; năng suất = Σ SP Done **trong chu kỳ** | Không có sprint. Tính trên **toàn bộ đời dự án** | ❌ Sprint là phần Mở rộng. 👉 Sửa 4.2.6: thay `completed_sprint_id = $1` bằng "phạm vi dự án". Nêu chu kỳ là hướng phát triển |
| Quyển dùng cột `completed_at`, `deadline` | Dùng `done_at` suy từ lịch sử chuyển cột, cột `due_date` | ⚠️ Sửa câu SQL minh họa trong quyển, hoặc ghi "minh họa logic" |
| **UC08 tác nhân gồm Quản trị viên** | Admin **không** xem được báo cáo (404) | ⚠️ Sửa UC08 |
| **YCCN-41: lọc theo nhân sự, dự án, phòng ban, chu kỳ** | Báo cáo dự án có bảng theo người. Dashboard công ty có bảng theo dự án. **Không có bộ lọc thời gian hay phòng ban** | ❌ Ghi "chưa cài đặt" hoặc bổ sung lọc khoảng ngày (`done_at` trong khoảng). Không cần đổi CSDL |
| UC08 6a: đổi bộ lọc thì **truy vấn lại** | TanStack Query gọi lại API | ✅ |
| UC08 6b: không có dữ liệu thì trạng thái rỗng có giải thích | `null` → "—" + `EmptyState` | ✅ |
| YCPCN-02: Dashboard < 500 ms | Chưa đo | ❌ Đo bằng k6 hoặc `curl -w '%{time_total}'` |
| Việc Done **không có SP** → dự kiến 0 → mọi giờ thực tế bị tính là vượt | Đúng như công thức, nhưng làm báo cáo xấu khi demo | ⚠️ Gốc rễ là **R02 chưa có** (file 04 mục 8.1). Trước demo: đặt SP cho mọi việc cha |
| Done nhưng không tìm được thời điểm thì coi là đúng hạn | Quyết định C 29/11 | ⚠️ Nêu khi vấn đáp |
| Mục tiêu tuần 40 giờ cố định | Quyết định C 28/11 | ⚠️ Nhỏ |
| CF-11: Dashboard CEO chỉ xem | Chỉ có GET; `TestReportAPI_NoWriteEndpoints_CF11` | ✅ |

## 7. Tự kiểm tra

- 🔎 Mở `docs/testing/kpi3-report-fixture.md` và `domain/report_test.go` song song. Tự tính lại tay **3 dòng** bất kỳ (ví dụ dòng 2: Done 23:30 ngày 12, hạn ngày 12, nên đúng hạn) và **tổng tuân thủ của người A**.
- 🔎 Chạy test:
  ```bash
  cd backend && go test ./internal/domain -run 'Report|HoursLevel|WeekRange|Summarize' -v
  ```
- 🔎 Chạy 2 câu SQL ở mục 5 trên một dự án có dữ liệu. So `ty_le_theo_CODE` với số trên màn hình Báo cáo. **Phải khớp.** Nếu `ty_le_theo_QUYEN` khác thì bạn đã thấy tận mắt mục 6.1.
- 🔎 Đăng nhập Member và gõ URL báo cáo dự án: phải nhận 403. Đăng nhập CEO: thấy Dashboard công ty, không có nút sửa nào.

## 8. Câu hỏi phản biện

💬 **Vì sao cộng tổng rồi mới chia, không tính trung bình độ lệch từng việc?**
Một việc ước 1 giờ mà làm 3 giờ (lệch 200%) sẽ lấn át một việc 40 giờ làm đúng 40 giờ. Kết quả khi đó phản ánh kích thước việc chứ không phản ánh hiệu suất (quyển 4.2.6).

💬 **Tổng toàn công ty có phải là trung bình các dự án không?**
Không. Tính lại từ toàn bộ việc (`BuildCompanyReport`), vì trung bình của các tỷ lệ là sai khi số việc mỗi dự án khác nhau. Ví dụ: dự án 1 có 1/1 = 100%, dự án 2 có 0/9 = 0%. Trung bình ra 50%, nhưng thực tế là 1/10 = 10%.

💬 **Màn hình ghi 60%, quyển công thức ra 75%, cái nào đúng?**
Đây là câu **chắc chắn** bị hỏi nếu bạn chưa xử lý mục 6.1. Hãy thống nhất trước buổi bảo vệ.

💬 **Mốc "Done lúc" lấy ở đâu, việc bị mở lại rồi Done lại thì sao?**
Lấy lần **gần nhất** đi từ ngoài nhóm done vào done. Việc mở lại rồi Done lại thì tính theo lần sau. Nếu lần sau trễ hạn thì việc bị tính là trễ, kể cả khi lần đầu đúng hạn.

## Checklist

- [ ] Tính tay 3 dòng của bộ KPI 3 và khớp với test
- [ ] Chạy 2 câu SQL mục 5, so với màn hình
- [ ] **Quyết định công thức tuân thủ** (6.1), sửa code hoặc quyển, kể cả skill `worktrack-domain`
- [ ] **Quyết định công thức làm lại** (6.2)
- [ ] Sửa 4.2.6 bỏ phụ thuộc sprint, hoặc ghi rõ phạm vi
- [ ] Đặt SP cho mọi việc cha trong dữ liệu demo
- [ ] Sửa UC08 (tác nhân, bộ lọc)
