# 12 — Khi kiểm tra thấy dữ liệu có vấn đề: sửa đúng chỗ, không đập đi xây lại

> Nguyên tắc chung: **sửa ở lớp rẻ nhất mà vẫn đúng**. Thứ tự từ rẻ đến đắt:
>
> 1. **Sửa quyển** (code hợp lý, thiết kế mô tả khác).
> 2. **Sửa dữ liệu** (dữ liệu sai, code và schema đúng).
> 3. **Sửa code** (luật thiếu hoặc sai, schema đủ).
> 4. **Thêm migration mới** (schema thiếu ràng buộc, cột hoặc bảng).
> 5. ~~Xóa CSDL làm lại~~: chỉ cho dữ liệu dev, **không bao giờ** cho môi trường có người dùng thật (vòng SUS).

## 1. Ba quy tắc không được phá

1. **Không sửa migration đã áp dụng** (`CLAUDE.md` §5 quy tắc 12). goose đã ghi tên file vào `goose_db_version`. Sửa file cũ thì máy khác hoặc server sẽ có schema khác máy bạn. Luôn dùng `make migrate-new name=…` để tạo file mới.
2. **Sao lưu trước mọi thao tác ghi bằng tay**, kể cả trên dev:
   ```bash
   pg_dump -Fc -f ~/worktrack-$(date +%Y%m%d-%H%M).dump "$DATABASE_URL"
   ```
   Khôi phục vào một CSDL **nháp** để thử cách sửa trước:
   ```bash
   createdb worktrack_nhap
   pg_restore -d worktrack_nhap ~/worktrack-YYYYMMDD-HHMM.dump
   ```
3. **Mọi câu sửa dữ liệu chạy trong transaction**, xem trước bằng `SELECT`, rồi `UPDATE … RETURNING` để thấy đúng những dòng bị đổi, cuối cùng mới `COMMIT`:
   ```sql
   BEGIN;
   SELECT … ;                      -- 1. xem những dòng sẽ bị sửa
   UPDATE … RETURNING id, …;       -- 2. sửa và in ra
   -- 3. kiểm lại bằng file sql/kiem-tra-toan-ven.sql (khối liên quan)
   COMMIT;                         -- hoặc ROLLBACK; nếu thấy lạ
   ```
   Lưu câu đã chạy vào `docs/data-fixes/YYYY-MM-DD-<mo-ta>.sql` và commit. Đó là dấu vết khi hội đồng hỏi "dữ liệu thực nghiệm có bị sửa tay không?".

## 2. Quy trình chẩn đoán

```text
Bước 1  psql "$DATABASE_URL" -f docs/review/sql/kiem-tra-toan-ven.sql   → biết khối nào có dòng vi phạm
Bước 2  Với mỗi khối có dòng, trả lời:
        (a) Dữ liệu sai do ĐÂU?  → thao tác qua giao diện / API  |  seed  |  sửa tay SQL  |  bug code
        (b) Luật nào bị vi phạm? → tra mã R.. trong file 13 hoặc các file 01–10
Bước 3  Chọn lớp sửa theo bảng ở mục 3
Bước 4  Nếu là bug code: viết TEST TÁI HIỆN trước (đỏ), sửa code (xanh), rồi mới sửa dữ liệu cũ
Bước 5  Chạy lại file kiểm tra → khối đó phải rỗng
```

## 3. Bảng tra: phát hiện → cách sửa tối ưu

| Khối trong `kiem-tra-toan-ven.sql` | Nguyên nhân hay gặp | Cách sửa ít tốn nhất | Có cần migration? |
|---|---|---|---|
| 01, 02 (con lồng cấp, khác dự án) | Sửa tay SQL. Trigger và FK lẽ ra đã chặn | Xóa hoặc chuyển dòng sai về đúng cha bằng SQL trong transaction | Không |
| 03–06 (cột) | Sửa tay SQL | Dùng **giao diện** tab Cột Kanban để thêm/xóa/sắp xếp. Vị trí lệch: `PUT /column-order` với đủ danh sách | Không |
| 07 (Member có luật vào Done) | Sửa tay SQL | Mở tab Luật chuyển rồi **Lưu lại**. `ReplaceTransitions` kiểm lại toàn bộ. Hoặc `DELETE FROM workflow_transition WHERE role='member' AND …` | Không |
| 08 (SP ngoài Fibonacci) | Dữ liệu trước khi có luật, hoặc sửa tay | Manager sửa SP qua giao diện (giờ dự kiến tự tính lại). Muốn CSDL chặn luôn: **công thức 4** | Tùy chọn |
| 09 (SP và dự kiến lệch nhau) | Sửa tay | Sửa SP qua giao diện. `Update` tính lại dự kiến | Không |
| **10 (việc đang làm hoặc Done mà thiếu SP)** | **R02 chưa có trong code** | Ngắn hạn: Manager đặt SP qua giao diện. Dài hạn: thêm R02 (file 04 mục 8.1) | Không |
| **11 (KPI 2: Done mà 0 giờ)** | Member quên log, hoặc đã xóa việc con có log | Nếu còn trong 24 giờ: Member log bù. Quá 24 giờ: Manager **từ chối nghiệm thu** để mở lại, log, rồi duyệt lại (đúng quy trình, có dấu vết). Tránh SQL chèn `time_log` tay | Không |
| 12, 13 (người nhận không hợp lệ) | Người bị gỡ khỏi dự án hoặc bị vô hiệu sau khi được giao | Manager giao lại qua giao diện | Không |
| 14 (WIP vượt) | Manager giảm giới hạn khi đang có việc | Không phải lỗi; người đó phải xong việc trước khi nhận thêm | Không |
| 15, 16, 18 (time_log sai dự án / tương lai / trước ngày tạo) | Sửa tay, hoặc seed ghi lùi ngày | Tác giả xóa log qua giao diện rồi ghi lại. Dữ liệu seed: sửa `cmd/seed` | Không |
| **17 (quá 24 giờ / ngày)** | **R03 theo ngày chưa có** | Tác giả xóa dòng thừa. Dài hạn: **công thức 9** | Không |
| 19, 20 (Done không có lịch sử / không có biên bản) | Dữ liệu seed, hoặc Manager kéo thẳng vào Done | Thông tin. Với dữ liệu thực nghiệm SUS: hướng dẫn Manager luôn đi qua nút Duyệt | Không |
| 24 (Manager phụ trách không hợp lệ) | Người đó bị đổi vai trò | Chưa có chức năng bàn giao. Tạm thời: `UPDATE project SET manager_id = … WHERE id = …` (nhớ thêm người mới vào `project_member`). Lưu script vào `docs/data-fixes/` | Không |
| 25 (vòng phòng ban) | Hai Admin đổi chéo cùng lúc (file 02 mục 9) | `UPDATE department SET parent_id = NULL WHERE id = …` để cắt vòng | Không |
| **Xóa việc con làm mất giờ** | FK CASCADE (file 06 mục 7) | Không khôi phục được nếu không có bản sao lưu. Phòng ngừa: **công thức 5** | Có |

## 4. Các công thức sửa schema (đã chạy thử trên PostgreSQL 16 với schema thật)

Mỗi công thức là **một file migration mới**: `make migrate-new name=<ten>`, dán phần `Up` và `Down`, chạy `make migrate-up`. Sau đó nếu có đổi `db/queries/*.sql` thì chạy `make sqlc`, và cập nhật test. Không công thức nào cần xóa dữ liệu.

### Công thức 1: thêm cột có giá trị mặc định (mở rộng an toàn)

PostgreSQL 11 trở lên thêm cột `DEFAULT` hằng số **không cần ghi lại bảng**. Mẫu chung: thêm cột → điền dữ liệu cũ → (nếu cần) thêm ràng buộc.

### Công thức 2: cờ "cột chờ nghiệm thu" thay cho suy theo vị trí (file 08)

```sql
-- +goose Up
ALTER TABLE board_column ADD COLUMN is_review boolean NOT NULL DEFAULT false;
-- Điền cho dữ liệu cũ đúng như luật hiện tại: cột in_progress cuối cùng, khi dự án có ≥ 2 cột in_progress
UPDATE board_column c SET is_review = true
WHERE c.id IN (SELECT DISTINCT ON (project_id) id FROM board_column
               WHERE status_group = 'in_progress' ORDER BY project_id, position DESC)
  AND (SELECT count(*) FROM board_column x
       WHERE x.project_id = c.project_id AND x.status_group = 'in_progress') >= 2;
ALTER TABLE board_column ADD CONSTRAINT ck_board_column_review_in_progress
    CHECK (NOT is_review OR status_group = 'in_progress');
CREATE UNIQUE INDEX uq_board_column_review ON board_column (project_id) WHERE is_review;
-- +goose Down
DROP INDEX uq_board_column_review;
ALTER TABLE board_column DROP CONSTRAINT ck_board_column_review_in_progress;
ALTER TABLE board_column DROP COLUMN is_review;
```

Sau đó sửa `domain.ReviewTargets` để đọc cờ, sửa `DefaultColumns` để đặt cờ cho "Chờ nghiệm thu", và thêm ô chọn ở `ColumnFormDialog`.

### Công thức 3: thêm giá trị cho cột kiểu "danh sách" (CHECK `IN (…)`)

Dự án dùng `text + CHECK` thay cho ENUM, nên chỉ cần thay CHECK, không cần `ALTER TYPE`:

```sql
-- +goose Up
ALTER TABLE notification DROP CONSTRAINT ck_notification_type;
ALTER TABLE notification ADD CONSTRAINT ck_notification_type
    CHECK (type IN ('task_assigned', 'task_commented', 'review_rejected', 'task_mentioned'));
-- +goose Down
DELETE FROM notification WHERE type = 'task_mentioned';
ALTER TABLE notification DROP CONSTRAINT ck_notification_type;
ALTER TABLE notification ADD CONSTRAINT ck_notification_type
    CHECK (type IN ('task_assigned', 'task_commented', 'review_rejected'));
```

Nhớ thêm hằng số vào `domain.NotificationType` và `Valid()`.

### Công thức 4: siết ràng buộc khi dữ liệu cũ **có thể đang vi phạm** (`NOT VALID` → sửa → `VALIDATE`)

Ví dụ: chặn SP ngoài thang Fibonacci ngay ở CSDL (issue #6).

```sql
-- +goose Up
-- NOT VALID: chỉ kiểm dòng MỚI, không quét dữ liệu cũ → migration không thất bại vì dữ liệu cũ
ALTER TABLE task ADD CONSTRAINT ck_task_story_point_fibonacci
    CHECK (story_point IS NULL OR story_point IN (1, 2, 3, 5, 8, 13, 21)) NOT VALID;
-- +goose Down
ALTER TABLE task DROP CONSTRAINT ck_task_story_point_fibonacci;
```

Sau khi đã sửa dữ liệu cũ (qua giao diện, hoặc SQL làm tròn lên số Fibonacci gần nhất, có ghi lại), chạy **một migration thứ hai**:

```sql
-- +goose Up
ALTER TABLE task VALIDATE CONSTRAINT ck_task_story_point_fibonacci;
-- +goose Down
SELECT 1;
```

Nếu còn dòng vi phạm, lệnh `VALIDATE` báo lỗi và **không đổi gì**. Đã thử: thông báo là *"check constraint … is violated by some row"*.

### Công thức 5: đổi hành vi khóa ngoại (CASCADE ↔ RESTRICT)

Mẫu đã có sẵn trong repo: `…102034_restrict_task_review_column_fks.sql`. Áp dụng cho `time_log` (file 06 mục 7):

```sql
-- +goose Up
ALTER TABLE time_log DROP CONSTRAINT fk_time_log_task;
ALTER TABLE time_log ADD CONSTRAINT fk_time_log_task
    FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE RESTRICT;
-- +goose Down
ALTER TABLE time_log DROP CONSTRAINT fk_time_log_task;
ALTER TABLE time_log ADD CONSTRAINT fk_time_log_task
    FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE;
```

Đã thử: sau migration, `DELETE` một việc con có log bị chặn bằng lỗi FK. Cần thêm ánh xạ lỗi ở application (`ErrSubtaskHasTimeLogs` → 409) để người dùng thấy câu tiếng Việt thay vì lỗi 500.

### Công thức 6: đổi tên cột cho khớp thiết kế. **Không khuyến nghị**

Đổi tên kéo theo sửa `db/queries/*.sql`, `make sqlc`, mọi struct, DTO và frontend. Rủi ro cao, giá trị thấp. **Sửa bảng trong quyển cho khớp tên thật** (file 13 có danh sách).

Nếu thật sự cần, làm 3 bước "mở rộng → chuyển → thu hẹp":
1. Thêm cột mới và chép dữ liệu.
2. Sửa code đọc/ghi cột mới.
3. Migration sau cùng xóa cột cũ.

### Công thức 7: sửa view `task_view`

`CREATE OR REPLACE VIEW` chỉ cho **thêm cột ở cuối**. Đổi hay bỏ cột thì làm như các migration hiện có: `DROP VIEW task_view; CREATE VIEW task_view AS …`. Phần `Down` phải tạo lại **đúng bản trước**. Hãy chép từ migration gần nhất đã định nghĩa view (`…114535_add_time_log.sql`).

### Công thức 8: lỡ chạy một migration sai

- **Trên dev:** `make migrate-down` lùi đúng 1 file (lệnh này bị chặn với Claude; bạn tự chạy). Sửa file **chưa commit/chưa push** rồi `make migrate-up`.
- **Đã lên server hoặc đã push:** **không** lùi. Viết migration mới để sửa (forward-fix).

### Công thức 9: luật cần đếm nhiều dòng mà CSDL khó chặn (R03 theo ngày)

Không cần migration. Đặt ở application, trong transaction, có **khóa tư vấn** để hai request song song không cùng lọt:

```sql
-- trong cùng transaction với INSERT time_log
SELECT pg_advisory_xact_lock(hashtext(@user_id::text || @work_date::text));
SELECT COALESCE(sum(minutes), 0) FROM time_log WHERE user_id = @user_id AND work_date = @work_date;
-- Go: nếu tổng + số mới > 1440 → domain.ErrTimeLogDayLimit (422)
```

Khóa tự nhả khi transaction kết thúc. Thêm query vào `db/queries/time_log.sql`, rồi `make sqlc`.

## 5. Khi nào thì được "làm lại từ đầu"?

Chỉ khi **tất cả** điều sau đều đúng:
- Đang ở **CSDL dev** của chính bạn, chưa có dữ liệu thực nghiệm (SUS, KPI) cần giữ.
- Đã `pg_dump` sao lưu.
- Mục đích là đưa về trạng thái seed sạch để demo hoặc test.

Lệnh và cảnh báo nằm ở `docs/testing/manual-test-guide.md` §7.4. Với dữ liệu **thực nghiệm người dùng**, không bao giờ làm lại. Dữ liệu đó là minh chứng của KPI 2, 3, 4, 5 và vòng SUS.

## 6. Dữ liệu cho KPI: tách riêng để không bị "nhiễm"

Đề xuất trước vòng SUS 1:

1. Tạo **CSDL riêng** cho môi trường triển khai, không dùng chung CSDL dev.
2. Seed tối thiểu: tài khoản, phòng ban, kỹ năng. **Không** seed công việc giả, vì KPI 2 và 3 phải đo trên dữ liệu người dùng thật làm ra.
3. Chạy `kiem-tra-toan-ven.sql` **mỗi tối** trong tuần thực nghiệm, lưu kết quả vào `docs/testing/evidence/data-check-YYYYMMDD.txt`. Đây là bằng chứng dữ liệu sạch.

## Checklist

- [ ] Chạy `kiem-tra-toan-ven.sql` trên CSDL dev, ghi lại khối nào có dòng
- [ ] Với mỗi khối có dòng: xác định nguyên nhân và lớp sửa theo bảng mục 3
- [ ] Tạo thư mục `docs/data-fixes/` cho các câu sửa tay
- [ ] Quyết định có làm công thức 2, 4, 5, 9 hay không (ghi vào file 13)
- [ ] Lên kế hoạch CSDL riêng cho môi trường thực nghiệm
