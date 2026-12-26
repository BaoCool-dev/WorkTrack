# Kết quả đo KPI

## Kết quả mới nhất của KPI-02 và KPI-04 (đo lại ngày 26/12/2026, web thật)

| Chỉ số | Kết quả | Kết luận | Chi tiết |
|---|---|---|---|
| KPI-02, kiểm thử theo kịch bản | 4/4 nhóm thử đúng mong đợi; 10 việc hoàn thành, 0 việc có tổng giờ bằng 0 | **Đạt trong kiểm thử theo kịch bản, từ khi có luật chặn** | mục 12 |
| KPI-02, số vận hành (không tính việc thử) | Trước luật: 2/4 việc thiếu giờ. Sau luật: 0/1 | Báo riêng; sau luật mới có 1 việc, chưa đủ để kết luận | mục 12 |
| KPI-04 | 86/90 lượt thành công dưới 10 giây (95,6%) | **Đạt** (mục tiêu từ 95%) | mục 11 |

Mục 1–10 là các lần đo trước (24/12 và 25/12/2026), giữ nguyên số liệu và kết luận tại thời điểm đo. KPI-01 và KPI-03 không đo lại: xem mục 8 và mục 2.

---

# Lần đo trước, 24/12/2026: KPI-02 và KPI-03

> KPI-03 đo lúc 17:26 ngày 24/12/2026 (giờ VN), máy local, commit `f6a76a5` (nhánh `fix/tat-jit-postgres`, `backend/` không có thay đổi chưa commit).
> KPI-02 và số liệu AI đo lúc 17:29 ngày 24/12/2026 (giờ VN), CSDL của web thật, bản đang chạy `fa92294` (ghi nhận lúc 17:03 cùng ngày), migration `20261224080500`.

## 1. Tóm tắt (lần đo trước, 24/12/2026)

| Chỉ số | Mục tiêu | Mẫu | Kết quả | Kết luận |
|---|---|---|---|---|
| KPI-03: Dashboard khớp số tính tay | 100%, từ 30 công việc | 32 công việc gốc (dữ liệu mẫu) | 186/186 giá trị khớp, 0 lệch | **Đạt ở tầng công thức**, trên dữ liệu mẫu (xem hạn chế) |
| KPI-02: việc gốc hoàn thành mà không có giờ | 0 | 69 việc gốc hoàn thành, trong đó 65 việc do script nạp mẫu tạo | **2** việc không có giờ, đều ngoài dữ liệu mẫu (2/4) | **Không đạt**; mẫu thật chỉ có 4 việc |
| AI phân rã: dưới 10 giây | ít nhất 30 lần gọi (skill `gemini-ai`, KPI 4) | 15 lần gọi, 8 thành công | 7 lỗi; p95 lần thành công 4.190 ms; 8/8 lần thành công dưới 10 giây | **Thiếu mẫu**, chưa kết luận được |

## 2. KPI-03

### Cách đo

1. `cd backend && go test ./internal/domain -run KPI3 -v -count=1` → `TestBuildProjectReport_KPI3` PASS (1 test).
2. So từng ô của `docs/testing/kpi3-report-fixture.md` với `backend/internal/domain/report_test.go`.
3. Test chỉ kiểm độ lệch và mức giờ của 8/32 dòng. Để đủ 32 dòng, chạy thêm hàm `BuildProjectReport` trên cùng dữ liệu và so đầu ra với bảng. Mã phụ trợ nằm ngoài repo.
4. Tính lại các tổng từ cột đầu vào của bảng bằng script độc lập với code Go.

### Kết quả

| Phần so | Số giá trị | Khớp | Lệch |
|---|---|---|---|
| Đầu vào: bảng và `report_test.go` (32 việc × 8 cột) | 256 | 256 | 0 |
| Từng việc: thời hạn, quá hạn, độ lệch, mức giờ (32 × 4) | 128 | 128 | 0 |
| Tổng dự án (test so) | 18 | 18 | 0 |
| Theo người: 3 người và nhóm chưa giao (test so, 4 × 10) | 40 | 40 | 0 |
| **Cộng phần kết quả báo cáo** (không tính đầu vào) | **186** | **186** | **0** |

Số kỳ vọng ở hai bảng tổng của fixture và trong `report_test.go` giống nhau, không có chỗ lệch.

### 3 dòng để tự tính lại bằng tay

Quy ước: dự kiến = SP × 240 phút; vượt dưới 20% là `warn`, từ 20% là `bad`; "hôm nay" là 28/11/2026.

| Việc | Dữ liệu vào | Cần tính | Đáp án trong bảng | Vì sao chọn |
|---|---|---|---|---|
| 3 (An) | 5 SP, thực tế 1.400 phút, hạn 15/11, xong 16/11 00:30 | dự kiến, lệch, mức giờ, thời hạn | 1.200; +200; `warn`; trễ | Trễ 30 phút qua nửa đêm giờ VN |
| 12 (Bình) | 3 SP, thực tế 864 phút, hạn 11/11, xong 13/11 | như trên | 720; +144; `bad`; trễ | Vượt đúng 20% |
| 22 (An) | 2 SP, thực tế 600 phút, hạn 25/11, đang làm, từng bị trả | dự kiến, lệch, mức giờ, quá hạn | 480; +120; `bad`; quá hạn | Ô này từng bị ghi sai trong bảng |

### Hạn chế

- Đo hàm tính báo cáo (`domain/report.go`) trên dữ liệu mẫu. Lần này **không** kiểm câu SQL lấy dữ liệu, API hay số hiện trên màn hình Dashboard, và không dùng dữ liệu người dùng thật.
- Bảng "tính tay" được lập trong phiên làm việc có AI. Nhật ký `docs/ai-log/entries/2026-11-28-02-feature-reports.md` ghi việc 22 ban đầu là `warn`, sửa thành `bad` sau khi test đỏ. Vì vậy bảng chưa phải đối chứng độc lập cho tới khi sinh viên tự tính lại.
- `docs/review/16-ke-hoach-tu-day-len.md` ghi công thức tuân thủ và làm lại trong code khác quyển. "Khớp 100%" là khớp công thức đang cài (việc không hạn vẫn nằm trong mẫu số), chưa phải khớp công thức trong quyển. Lần này không mở quyển để kiểm lại.

## 3. KPI-02 (lần đo trước, 24/12/2026, khi chưa có luật chặn)

### Hệ thống có chặn hoàn thành khi chưa ghi giờ không?

**Không.** Quản lý chuyển được công việc gốc sang nhóm hoàn thành dù chưa có giờ nào.

| Đường vào nhóm hoàn thành | Code | Những gì được kiểm |
|---|---|---|
| Kéo thả | `backend/internal/application/kanban/service.go:187-215` (`checkRules`), `backend/internal/domain/kanban.go:71-87` (`CheckMove`) | quyền, luật chuyển cột, Story Point, WIP; không kiểm giờ |
| Duyệt nghiệm thu | `backend/internal/application/kanban/review.go:128-175` (`decideLocked`) | quyền, cột chờ nghiệm thu, version, rồi các luật kéo thả; không kiểm giờ |
| CSDL | `backend/db/migrations/` | không có trigger hay ràng buộc nào gắn việc hoàn thành với `time_log` |

- Không tìm thấy test nào về việc chặn này. Ngược lại, `service_test.go:642-644` (`TestMove_R02_ParentWithoutStoryPointCannotFinish`) xác nhận việc có Story Point được chuyển thẳng sang hoàn thành mà không cần giờ.
- Người ghi giờ còn xóa được dòng của mình trong 24 giờ sau khi việc hoàn thành (`backend/internal/application/timelog/service.go:148-177`), nên một việc có thể thành 0 giờ sau khi đã đạt.
- Vì vậy, nếu web thật cho kết quả 0 thì đó là do người dùng ghi giờ đủ, không phải do hệ thống bảo đảm.

### Cách đo

- Việc gốc: `parent_task_id IS NULL`, đang ở cột có `status_group = 'done'`. "Không có giờ": không có `time_log` ở chính nó và ở mọi việc con.
- Ngày hoàn thành: lần gần nhất chuyển từ ngoài vào nhóm hoàn thành, giờ VN, cùng luật với báo cáo; thiếu lịch sử thì dùng `updated_at`.
- Dữ liệu nạp mẫu: mô tả dự án bắt đầu bằng `[Dùng thử]` (`scripts/seed-dung-thu.sql`) hoặc `[Demo]` (`scripts/seed-demo.sql`). Trong dự án mẫu, việc không có nhật ký `move` trong `activity_log` là do script tạo; có nhật ký là do người thao tác trên web.
- Xóa mềm/lưu trữ: `task` và `time_log` trên CSDL thật không có cột nào như vậy, nên không cần lọc thêm. Dashboard toàn công ty (`backend/db/queries/report.sql`) cũng không lọc theo trạng thái dự án; script giữ đúng như vậy.
- Cách chạy: một lần, SSH user `azureuser` (user `deploy` bị từ chối khóa lúc 17:03), rồi `sudo -u deploy docker exec` để gọi `psql` trong container postgres. Giao dịch READ ONLY, `statement_timeout` 5 giây, kết thúc bằng ROLLBACK. Chỉ xuất số tổng hợp và tên cột.
- Script đã chạy thử trên CSDL dev local, không lỗi. Số local không dùng cho báo cáo.

```sql
\set ON_ERROR_STOP on
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '5s';

-- (0) Bối cảnh
SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS') AS gio_vn,
       current_setting('transaction_read_only') AS chi_doc,
       (SELECT max(version_id) FROM goose_db_version WHERE is_applied) AS migration;

-- (0a) Cột của task, time_log; có cột xóa mềm/lưu trữ thì dừng trước khi đếm
SELECT table_name, string_agg(column_name, ', ' ORDER BY ordinal_position) AS cot
FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN ('task', 'time_log') GROUP BY 1 ORDER BY 1;
SELECT count(*) > 0 AS co_xoa_mem FROM information_schema.columns
WHERE table_schema = 'public' AND table_name IN ('task', 'time_log')
  AND column_name ~* '(delet|archiv|trash|hidden|remov|active|void|cancel)' \gset
\if :co_xoa_mem
\echo 'DUNG: co cot xoa mem/luu tru'
ROLLBACK;
\quit
\endif

-- (1) KPI-02
WITH goc AS (
  SELECT t.id,
         (p.description LIKE '[Dùng thử]%' OR p.description LIKE '[Demo]%') AS du_an_mau,
         EXISTS (SELECT 1 FROM activity_log a WHERE a.entity_type = 'task' AND a.entity_id = t.id
                   AND a.action = 'move') AS co_nhat_ky_chuyen_cot,
         (SELECT max(h.moved_at) FROM task_move_history h
            JOIN board_column ct ON ct.id = h.to_column_id
            LEFT JOIN board_column cf ON cf.id = h.from_column_id
           WHERE h.task_id = t.id AND ct.status_group = 'done'
             AND cf.status_group IS DISTINCT FROM 'done') AS done_ls,
         t.updated_at,
         NOT EXISTS (SELECT 1 FROM time_log l JOIN task x ON x.id = l.task_id
                      WHERE x.id = t.id OR x.parent_task_id = t.id) AS khong_gio
  FROM task t
  JOIN board_column c ON c.id = t.column_id
  JOIN project p ON p.id = t.project_id
  WHERE t.parent_task_id IS NULL AND c.status_group = 'done'
), g AS (
  SELECT *, COALESCE(done_ls, updated_at) >= timestamptz '2026-12-20 00:00:00+07' AS tu_2012 FROM goc
)
SELECT n.nhom, count(g.id) AS hoan_thanh, count(g.id) FILTER (WHERE g.khong_gio) AS khong_co_gio,
       count(g.id) FILTER (WHERE g.done_ls IS NULL) AS thieu_lich_su_done
FROM (VALUES (1, '1. Toàn bộ'),
             (2, '2. Hoàn thành từ 20/12/2026'),
             (3, '3. Dự án nạp mẫu'),
             (4, '3a. Dự án mẫu, không có nhật ký chuyển cột (script tạo)'),
             (5, '3b. Dự án mẫu, có nhật ký chuyển cột (người thao tác)'),
             (6, '4. Ngoài dự án mẫu'),
             (7, '4a. Ngoài dự án mẫu, từ 20/12/2026')) n(k, nhom)
LEFT JOIN g ON CASE n.k WHEN 1 THEN true
                        WHEN 2 THEN g.tu_2012
                        WHEN 3 THEN g.du_an_mau
                        WHEN 4 THEN g.du_an_mau AND NOT g.co_nhat_ky_chuyen_cot
                        WHEN 5 THEN g.du_an_mau AND g.co_nhat_ky_chuyen_cot
                        WHEN 6 THEN NOT g.du_an_mau
                        WHEN 7 THEN NOT g.du_an_mau AND g.tu_2012 END
GROUP BY n.k, n.nhom ORDER BY n.k;

-- (2) ai_usage_log, phân rã, theo model (dòng cuối: tất cả)
SELECT COALESCE(model, 'TẤT CẢ') AS model, count(*) AS so_lan_goi,
       count(*) FILTER (WHERE NOT success) AS so_loi,
       count(*) FILTER (WHERE success) AS thanh_cong,
       round(percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms) FILTER (WHERE success)) AS p95_ms_thanh_cong,
       count(*) FILTER (WHERE success AND duration_ms < 10000) AS thanh_cong_duoi_10s,
       count(*) FILTER (WHERE duration_ms < 10000) AS moi_lan_duoi_10s,
       min(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS tu_ngay,
       max(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS den_ngay
FROM ai_usage_log WHERE task_kind = 'decompose'
GROUP BY GROUPING SETS ((model), ()) ORDER BY GROUPING(model), 1;

ROLLBACK;
```

### Kết quả

| Nhóm | Hoàn thành | Không có giờ |
|---|---|---|
| 1. Toàn bộ | 69 | **2** |
| 2. Hoàn thành từ 20/12/2026 | 3 | **1** |
| 3. Dự án nạp mẫu | 65 | 0 |
| 3a. — do script tạo | 65 | 0 |
| 3b. — do người thao tác trên web | 0 | 0 |
| 4. Ngoài dự án mẫu | 4 | **2** |
| 4a. Ngoài dự án mẫu, từ 20/12/2026 | 3 | **1** |

Mọi việc hoàn thành đều có lịch sử chuyển cột, không việc nào phải dùng `updated_at`.

### Hạn chế

- Không dùng 67/69 việc có giờ làm bằng chứng: 65 việc là dữ liệu mẫu, giờ do script ghi. Mẫu do người dùng tạo chỉ có 4 việc, quá ít để suy rộng.
- Chưa tra 2 việc vi phạm là việc nào và vì sao (quên ghi giờ, xóa giờ hay việc thử), vì phạm vi đo chỉ cho xuất số tổng hợp.
- "Ngoài dự án mẫu" nhận ra qua mô tả dự án, chưa chắc đều là việc thật: có thể gồm việc tự tạo để thử.
- Số liệu là ảnh chụp tại một thời điểm.

## 4. AI phân rã (`task_kind = 'decompose'`) (lần đo trước, 24/12/2026)

| Model | Số lần gọi | Số lỗi | Thành công | p95 lần thành công | Thành công dưới 10 giây | Khoảng ngày |
|---|---|---|---|---|---|---|
| gemini-2.5-flash | 1 | 1 | 0 | — | 0 | 30/11 |
| gemini-3.5-flash-lite | 8 | 0 | 8 | 4.190 ms | 8 | 30/11–24/12 |
| gemini-3.8-flash | 6 | 6 | 0 | — | 0 | 30/11–20/12 |
| **Tất cả** | **15** | **7** | **8** | **4.190 ms** | **8** | 30/11–24/12 |

- Tính cả lần lỗi thì 15/15 lần dưới 10 giây, nhưng lần lỗi trả về sớm không phải là đạt. Tỷ lệ gọi thành công là 8/15 (53,3%).
- p95 là giá trị nội suy (`percentile_cont`) trên 8 mẫu, chỉ để tham khảo.
- Mỗi dòng là một lần gọi model. Khi đầu ra sai định dạng, hệ thống gọi lại, nên một yêu cầu của người dùng có thể thành 2 dòng.
- Chưa tra nguyên nhân 7 lần lỗi (`error_code` không nằm trong phạm vi câu SQL). Không gọi AI để lấy thêm mẫu.

---

# Lần đo trước, đêm 24/12/2026: KPI-01, KPI-02 sau PR #39, KPI-04

> Số ở mục 1–4 là của lần đo trước, giữ nguyên. Mục 5–9 là phần thêm, bắt đầu ghi lúc 23:52 24/12/2026 (giờ VN).

## 5. KPI-01: đồng bộ Kanban (soát file trong repo lúc 23:52 24/12/2026, không đo lại)

**Chưa đạt yêu cầu bằng chứng tại lúc soát:** chưa có 30 lượt giữa hai trình duyệt và chưa có biên bản UAT. Phần đo bổ sung sau đó ở mục 8.

### Các phép đo hiện có

| Phép đo | Số lượt | p95 | Đo bằng gì | Nguồn |
|---|---|---|---|---|
| 21/11/2026, localhost | 40 | 10 ms | Script Node, 2 kết nối WebSocket | `docs/testing/evidence/kpi1-kanban-sync-latency.md:4-12`, `docs/testing/evidence/kpi1-kanban-sync-latency.json:3-14` |
| 24/12/2026, VPS tạm, đang tải 200 người dùng ảo | 40 | 77,5 ms | như trên | `docs/testing/evidence/load/kpi1-do-tre-dong-bo-khi-tai-200vu.json:3-14`, `docs/testing/evidence/load/ket-qua-do-tai.md:78-82` |
| 24/12/2026, VPS tạm, như trên, tắt JIT | 40 | 95,3 ms | như trên | `docs/testing/evidence/load/kpi1-do-tre-dong-bo-khi-tai-200vu-tat-jit.json:3-14`, `docs/testing/evidence/load/ket-qua-do-tai.md:135` |
| TC_KANBAN_103, hai tab trình duyệt | **1** | không tính được (1 lượt: 117 ms) | Playwright MCP | `docs/testing/test-cases.md:583` |

- Ba phép đo 40 lượt **không** đo giữa hai trình duyệt và cũng **không** đo bằng k6. Script Node mở hai kết nối WebSocket (`scripts/kpi/kanban-sync-latency.mjs:117-119`) và dừng đồng hồ khi máy khách B nhận sự kiện (`:122-138`). k6 chỉ tạo tải nền.
- Các số này gồm thời gian máy chủ ghi dữ liệu và đường mạng, không gồm thời gian trình duyệt vẽ lại thẻ (`ket-qua-do-tai.md:151`).
- Số lượt giữa hai trình duyệt: **1/30**.

### Biên bản UAT Kanban

- Biên bản UAT từ 10 kịch bản: **chưa có**. Số kịch bản đạt, người thực hiện, ngày thực hiện: **chưa có**.
- Đã tìm trong `docs/`, các file docx, xlsx, pdf, csv và tên file từng bị xóa trong lịch sử git.
- Các tài liệu gần giống nhưng không phải biên bản UAT:
  - `docs/testing/manual-test-guide.md:757-775`: hướng dẫn bấm tay Kanban, không có cột kết quả. Ô kiểm KPI 1 ở dòng 1580 còn để trống.
  - `docs/testing/test-cases.md:581-584`: 4 ca Kanban trên giao diện, đều ghi Pass, chạy bằng Playwright MCP.
  - `docs/testing/test-report.md:12`: người thực hiện là "Claude Code (chế độ tự chạy), người dùng soát lại", nên không thay được người dùng nghiệm thu.
  - `docs/review/nghiep-vu/admin-kich-ban.md`: kịch bản cho vai trò Admin.

## 6. KPI-02 trên web thật sau PR #39 (lần đo trước, 24/12/2026)

### Bản đang chạy (kiểm lúc 23:50 24/12/2026, giờ VN)

- PR #39 merge lúc 23:38:03, commit merge `886cf54`.
- Trên VPS: ảnh `worktrack-api:886cf54` và `worktrack-web:886cf54` đang chạy, mã nguồn ở đúng commit `886cf548118e3213af9dbdb7c0882035a0f4883b`.
- **Deploy xong lúc 23:44:58 ngày 24/12/2026 (giờ VN)**, theo `deploy/.deploy-history` trên VPS và nhật ký GitHub Actions (lần chạy 51627356855). Container API khởi động lúc 23:44:57.

### Số việc hoàn thành và số việc có tổng giờ = 0

Chạy một lần lúc 23:54:14 ngày 24/12/2026 (giờ VN), giao dịch chỉ đọc, sau khi người dùng duyệt câu SQL. Migration `20261224080500`.

| Nhóm | Việc gốc đã hoàn thành | Tổng giờ = 0 (tính cả việc con) |
|---|---|---|
| Tất cả | 69 | **2** |
| Hoàn thành trước giờ deploy | 69 | **2** |
| Hoàn thành từ giờ deploy | 0 | 0 |
| Không có lịch sử, không tách được | 0 | 0 |

- Mọi việc đều có lịch sử chuyển cột nên tách được hết. Giờ hoàn thành là lần gần nhất đi từ ngoài vào nhóm hoàn thành.
- **Chưa kết luận được cho giai đoạn sau deploy:** mới qua khoảng 9 phút, chưa có việc nào hoàn thành. Số 0 ở nhóm này không phải bằng chứng là luật chặn hoạt động trên web thật.
- Tính trên toàn bộ dữ liệu thì vẫn **không đạt** (2/69). Hai việc cũ giữ nguyên, không sửa.

```sql
\set ON_ERROR_STOP on
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '5s';

SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS') AS gio_vn,
       current_setting('transaction_read_only') AS chi_doc,
       (SELECT max(version_id) FROM goose_db_version WHERE is_applied) AS migration;

WITH goc AS (
  SELECT t.id,
         -- lần gần nhất đi từ ngoài vào nhóm hoàn thành; NULL = CSDL không đủ dữ liệu để tách
         (SELECT max(h.moved_at)
            FROM task_move_history h
            JOIN board_column ct ON ct.id = h.to_column_id
            LEFT JOIN board_column cf ON cf.id = h.from_column_id
           WHERE h.task_id = t.id AND ct.status_group = 'done'
             AND cf.status_group IS DISTINCT FROM 'done') AS xong_luc,
         -- tổng phút của việc gốc và mọi việc con
         (SELECT COALESCE(sum(l.minutes), 0)
            FROM time_log l JOIN task x ON x.id = l.task_id
           WHERE x.id = t.id OR x.parent_task_id = t.id) AS tong_phut
  FROM task t
  JOIN board_column c ON c.id = t.column_id
  WHERE t.parent_task_id IS NULL AND c.status_group = 'done'
), g AS (
  SELECT *, CASE WHEN xong_luc IS NULL THEN 3
                 WHEN xong_luc < timestamptz '2026-12-24 23:44:58+07' THEN 1
                 ELSE 2 END AS nhom
  FROM goc
)
SELECT n.ten AS nhom,
       count(g.id) AS da_hoan_thanh,
       count(g.id) FILTER (WHERE g.tong_phut = 0) AS tong_gio_bang_0
FROM (VALUES (0, 'Tất cả'),
             (1, 'Hoàn thành trước 23:44:58 24/12/2026'),
             (2, 'Hoàn thành từ 23:44:58 24/12/2026'),
             (3, 'Không có lịch sử, không tách được')) n(k, ten)
LEFT JOIN g ON n.k = 0 OR g.nhom = n.k
GROUP BY n.k, n.ten ORDER BY n.k;

ROLLBACK;
```

## 7. KPI-04: AI phân rã, 30 lượt (lần đo trước, 23:51:55–23:57:59 ngày 24/12/2026, giờ VN)

**Không đạt:** 27/30 lượt thành công dưới 10 giây (**90%**), mục tiêu là từ 95% (`docs/review/10-tro-ly-ai.md:7`).

| Chỉ số | Giá trị |
|---|---|
| Thành công dưới 10 giây | 27/30 = 90% |
| Lỗi | 3, đều là `AI_UNAVAILABLE` do Gemini trả 503 UNAVAILABLE |
| Quá giờ, lỗi hạn mức (429) | 0 |
| p95 thời gian phản hồi, cả 30 lượt | 5.750 ms |
| p95 của 27 lượt thành công | 5.750 ms (p50 2.422 ms, lớn nhất 5.898 ms) |
| p95 nếu coi lượt lỗi là không bao giờ xong | không có giá trị, vì lượt lỗi chiếm 10% |

### Cách đo

- API WorkTrack build từ `70f7828`, cùng nội dung với `886cf54` trên web thật. Chạy ở máy local, CSDL tạm riêng, `gemini-3.5-flash-lite`, timeout 10 giây (đã đọc lại cấu hình hiệu lực qua API trước khi đo).
- 30 yêu cầu khác nhau được lưu lúc 23:51:11, trước lượt đầu: `kpi4-30-yeu-cau.json` (SHA-256 bắt đầu bằng `ff18ba0f`, không đổi sau khi đo).
- Gọi `POST /projects/{id}/ai/decompose` bằng tài khoản Quản lý, cách nhau 12,5 giây. Script không gọi lại lượt lỗi. `ai_usage_log` có đúng 30 dòng, nên ứng dụng cũng không tự gọi lại lần nào.
- Thời gian đo ở phía gọi, từ lúc gửi tới lúc nhận xong. p95 lấy theo thứ hạng (nearest-rank).
- Dữ liệu gốc: `kpi4-ket-qua-tung-luot.json`.

### Từng lượt

| Lượt | Giờ gọi | Thời gian (ms) | HTTP | Mã lỗi | Số việc | Kết quả |
|---|---|---|---|---|---|---|
| 1 | 23:51:55 | 5898 | 200 | — | 5 | Đạt |
| 2 | 23:52:07 | 5229 | 200 | — | 3 | Đạt |
| 3 | 23:52:20 | 2227 | 200 | — | 5 | Đạt |
| 4 | 23:52:32 | 1732 | 200 | — | 5 | Đạt |
| 5 | 23:52:45 | 1460 | 503 | AI_UNAVAILABLE (Gemini 503 UNAVAILABLE) | 0 | **Không đạt** |
| 6 | 23:52:57 | 2717 | 200 | — | 4 | Đạt |
| 7 | 23:53:10 | 5750 | 200 | — | 5 | Đạt |
| 8 | 23:53:22 | 1975 | 200 | — | 4 | Đạt |
| 9 | 23:53:35 | 4552 | 503 | AI_UNAVAILABLE (Gemini 503 UNAVAILABLE) | 0 | **Không đạt** |
| 10 | 23:53:47 | 2070 | 200 | — | 6 | Đạt |
| 11 | 23:54:00 | 2100 | 200 | — | 5 | Đạt |
| 12 | 23:54:12 | 2756 | 200 | — | 4 | Đạt |
| 13 | 23:54:25 | 4319 | 200 | — | 4 | Đạt |
| 14 | 23:54:37 | 4025 | 200 | — | 4 | Đạt |
| 15 | 23:54:50 | 5489 | 200 | — | 5 | Đạt |
| 16 | 23:55:02 | 2914 | 200 | — | 6 | Đạt |
| 17 | 23:55:15 | 1539 | 200 | — | 3 | Đạt |
| 18 | 23:55:27 | 5639 | 200 | — | 4 | Đạt |
| 19 | 23:55:40 | 5646 | 200 | — | 6 | Đạt |
| 20 | 23:55:52 | 4409 | 200 | — | 5 | Đạt |
| 21 | 23:56:05 | 1688 | 200 | — | 4 | Đạt |
| 22 | 23:56:17 | 2260 | 200 | — | 5 | Đạt |
| 23 | 23:56:30 | 836 | 503 | AI_UNAVAILABLE (Gemini 503 UNAVAILABLE) | 0 | **Không đạt** |
| 24 | 23:56:42 | 2173 | 200 | — | 5 | Đạt |
| 25 | 23:56:55 | 2075 | 200 | — | 5 | Đạt |
| 26 | 23:57:07 | 2407 | 200 | — | 4 | Đạt |
| 27 | 23:57:20 | 2422 | 200 | — | 6 | Đạt |
| 28 | 23:57:32 | 4479 | 200 | — | 5 | Đạt |
| 29 | 23:57:45 | 1631 | 200 | — | 4 | Đạt |
| 30 | 23:57:57 | 2073 | 200 | — | 4 | Đạt |

### Hạn chế

- Đo từ mạng của máy local trong khoảng 6 phút của một buổi tối, chưa phải trên môi trường triển khai.
- Lỗi 503 đến từ phía Gemini, tỷ lệ có thể khác vào lúc khác.
- Chỉ kiểm có trả về danh sách việc hợp lệ, không chấm chất lượng phân rã.

## 8. KPI-01: đo bổ sung giữa hai trình duyệt (23:58:43–23:59:29 ngày 24/12/2026, giờ VN)

**Đây là đo tự động ở local. Đạt về độ trễ:** 40/40 lượt hợp lệ, p95 = **105 ms**, mục tiêu tối đa 2.000 ms.

| Số lượt | Lỗi hoặc quá giờ | Nhỏ nhất | p50 | p95 | Lớn nhất |
|---|---|---|---|---|---|
| 40 | 0 | 30 ms | 41 ms | **105 ms** | 112 ms |

### Cách đo

- Playwright điều khiển hai tiến trình Google Chrome 159 riêng, có cửa sổ, 1366×768. A là Quản lý phụ trách, B là Thành viên, cùng mở một bảng Kanban.
- Web và API build từ `origin/main` (`886cf54`), chạy trên máy local với CSDL tạm riêng.
- A kéo thẻ bằng thao tác chuột qua lại giữa Tồn đọng và Cần làm. Bắt đầu tính từ sự kiện nhả chuột ở A. Dừng khi tiêu đề thẻ nằm trong cột đích, trong khung nhìn của B, và B đã qua một khung hình kế tiếp.
- Hai mốc dùng chung đồng hồ của một máy, độ phân giải 1 ms. B không tải lại trang lần nào.
- Trước đó có chạy thử 2 lượt (115 và 43 ms) để kiểm script, không tính vào 40 lượt.
- Script để ngoài repo: `~/worktrack-e2e/kpi01/do-2-trinh-duyet.js`. Dữ liệu gốc: `kpi1-hai-trinh-duyet-tung-luot.json`.

### Từng lượt

| Lượt | Giờ bắt đầu | Từ → đến | Độ trễ (ms) | Lỗi |
|---|---|---|---|---|
| 1 | 23:58:43.219 | Tồn đọng → Cần làm | 78 | — |
| 2 | 23:58:44.588 | Cần làm → Tồn đọng | 45 | — |
| 3 | 23:58:45.567 | Tồn đọng → Cần làm | 40 | — |
| 4 | 23:58:46.722 | Cần làm → Tồn đọng | 38 | — |
| 5 | 23:58:48.018 | Tồn đọng → Cần làm | 41 | — |
| 6 | 23:58:49.305 | Cần làm → Tồn đọng | 108 | — |
| 7 | 23:58:50.427 | Tồn đọng → Cần làm | 47 | — |
| 8 | 23:58:51.427 | Cần làm → Tồn đọng | 39 | — |
| 9 | 23:58:52.584 | Tồn đọng → Cần làm | 83 | — |
| 10 | 23:58:53.865 | Cần làm → Tồn đọng | 77 | — |
| 11 | 23:58:55.181 | Tồn đọng → Cần làm | 47 | — |
| 12 | 23:58:56.214 | Cần làm → Tồn đọng | 43 | — |
| 13 | 23:58:57.542 | Tồn đọng → Cần làm | 36 | — |
| 14 | 23:58:58.719 | Cần làm → Tồn đọng | 37 | — |
| 15 | 23:58:59.716 | Tồn đọng → Cần làm | 93 | — |
| 16 | 23:59:00.947 | Cần làm → Tồn đọng | 46 | — |
| 17 | 23:59:02.163 | Tồn đọng → Cần làm | 43 | — |
| 18 | 23:59:03.138 | Cần làm → Tồn đọng | 31 | — |
| 19 | 23:59:04.454 | Tồn đọng → Cần làm | 39 | — |
| 20 | 23:59:05.497 | Cần làm → Tồn đọng | 54 | — |
| 21 | 23:59:06.675 | Tồn đọng → Cần làm | 105 | — |
| 22 | 23:59:07.994 | Cần làm → Tồn đọng | 62 | — |
| 23 | 23:59:09.125 | Tồn đọng → Cần làm | 75 | — |
| 24 | 23:59:10.312 | Cần làm → Tồn đọng | 47 | — |
| 25 | 23:59:11.536 | Tồn đọng → Cần làm | 34 | — |
| 26 | 23:59:12.754 | Cần làm → Tồn đọng | 39 | — |
| 27 | 23:59:13.723 | Tồn đọng → Cần làm | 41 | — |
| 28 | 23:59:14.785 | Cần làm → Tồn đọng | 37 | — |
| 29 | 23:59:15.950 | Tồn đọng → Cần làm | 32 | — |
| 30 | 23:59:17.066 | Cần làm → Tồn đọng | 30 | — |
| 31 | 23:59:18.375 | Tồn đọng → Cần làm | 37 | — |
| 32 | 23:59:19.600 | Cần làm → Tồn đọng | 38 | — |
| 33 | 23:59:20.751 | Tồn đọng → Cần làm | 42 | — |
| 34 | 23:59:21.903 | Cần làm → Tồn đọng | 37 | — |
| 35 | 23:59:22.923 | Tồn đọng → Cần làm | 35 | — |
| 36 | 23:59:24.068 | Cần làm → Tồn đọng | 45 | — |
| 37 | 23:59:25.332 | Tồn đọng → Cần làm | 112 | — |
| 38 | 23:59:26.389 | Cần làm → Tồn đọng | 38 | — |
| 39 | 23:59:27.578 | Tồn đọng → Cần làm | 35 | — |
| 40 | 23:59:28.601 | Cần làm → Tồn đọng | 33 | — |

### Hạn chế

- Cả hai trình duyệt và máy chủ ở cùng một máy nên không có độ trễ mạng thật.
- Bảng chỉ có 4 thẻ và 2 người xem.
- Script bỏ qua hướng dẫn lần đầu trên bảng để lớp phủ không che thẻ.

### UAT Kanban

- Đã soạn phiếu trống 12 kịch bản: `uat-kanban.md`. **Chưa ai thực hiện, 0/12 có kết quả.**

## 9. Tóm tắt đêm 24/12/2026 (lần đo trước)

| KPI | Kết quả | Kết luận |
|---|---|---|
| KPI-01, độ trễ giữa hai trình duyệt | 40 lượt, p95 105 ms, local | **Đạt** |
| KPI-01, UAT Kanban | 0/12 kịch bản đã thử | **Chưa có kết quả** |
| KPI-02, toàn bộ web thật | 2/69 việc có tổng giờ = 0 | **Không đạt** |
| KPI-02, từ lúc deploy PR #39 | 0 việc hoàn thành | **Chưa đủ dữ liệu** |
| KPI-04 | 27/30 = 90%, p95 5.750 ms | **Không đạt** (mục tiêu từ 95%) |

Ghi xong lúc 00:00 25/12/2026 (giờ VN). KPI-03 không đo lại, xem mục 2.

---

# Lần đo trước, 25/12/2026: đo lại KPI-04 sau khi thêm gọi lại khi gặp 503

> Số 27/30 = 90% ở mục 7 và mục 9 là của lần đo trước, giữ nguyên.

## 10. KPI-04 đo lại, 30 lượt (lần đo trước, 00:23:32–00:29:39 ngày 25/12/2026, giờ VN)

**Vẫn không đạt:** 28/30 lượt thành công dưới 10 giây (**93,3%**), mục tiêu là từ 95%, tức ít nhất 29/30.

| Chỉ số | Lần trước (mục 7) | Lần này |
|---|---|---|
| Mã nguồn API | `70f7828`, không gọi lại | `151870c`, gọi lại một lần khi 503 |
| Thành công dưới 10 giây | 27/30 = 90% | **28/30 = 93,3%** |
| Lượt có lần gọi đầu bị 503 | 3 | 7 |
| Lượt được gọi lại cứu | — | 5/7 |
| Tỷ lệ nếu không có gọi lại | 27/30 = 90% | 23/30 = 76,7% |
| p95, cả 30 lượt | 5.750 ms | 6.604 ms |
| p95, các lượt thành công | 5.750 ms | 6.239 ms |

### Cách đo

- Cùng danh sách `kpi4-30-yeu-cau.json` (SHA-256 bắt đầu bằng `ff18ba0f`), cùng model `gemini-3.5-flash-lite`, timeout 10 giây, cách nhau 12,5 giây.
- API chạy trong container Docker ở máy local, CSDL tạm riêng. Script `scripts/kpi/ai-decompose.mjs` và code chốt ở `151870c` trước khi đo.
- Đo đúng một đợt, giữ mọi lượt. Có gọi lại hay không lấy từ log của API, ghép theo `request_id`.
- Dữ liệu gốc: `kpi4-goi-lai-503-tung-luot.json`.

### Hai lượt không đạt

- Lượt 11: Gemini trả 503 cả hai lần.
- Lượt 18: lần đầu 503, lần gọi lại Gemini trả 504 DEADLINE_EXCEEDED khi gần hết 10 giây.

### Từng lượt

| Lượt | Giờ gọi | Thời gian (ms) | HTTP | Gọi lại | Số việc | Kết quả |
|---|---|---|---|---|---|---|
| 1 | 00:23:32 | 3140 | 200 | — | 4 | Đạt |
| 2 | 00:23:45 | 1909 | 200 | — | 4 | Đạt |
| 3 | 00:23:57 | 5200 | 200 | có, chờ 419 ms, lần hai: ok | 5 | Đạt |
| 4 | 00:24:10 | 4217 | 200 | có, chờ 481 ms, lần hai: ok | 5 | Đạt |
| 5 | 00:24:22 | 2154 | 200 | — | 4 | Đạt |
| 6 | 00:24:35 | 5544 | 200 | — | 5 | Đạt |
| 7 | 00:24:47 | 2110 | 200 | — | 6 | Đạt |
| 8 | 00:25:00 | 6604 | 200 | — | 5 | Đạt |
| 9 | 00:25:12 | 4895 | 200 | — | 5 | Đạt |
| 10 | 00:25:25 | 5768 | 200 | — | 6 | Đạt |
| 11 | 00:25:37 | 2308 | 503 | có, chờ 573 ms, lần hai: 503 | 0 | **Không đạt** |
| 12 | 00:25:50 | 4919 | 200 | — | 4 | Đạt |
| 13 | 00:26:02 | 6239 | 200 | có, chờ 542 ms, lần hai: ok | 4 | Đạt |
| 14 | 00:26:15 | 2445 | 200 | — | 4 | Đạt |
| 15 | 00:26:27 | 2454 | 200 | — | 5 | Đạt |
| 16 | 00:26:40 | 4012 | 200 | — | 6 | Đạt |
| 17 | 00:26:52 | 1640 | 200 | — | 3 | Đạt |
| 18 | 00:27:05 | 9636 | 503 | có, chờ 418 ms, lần hai: 504 | 0 | **Không đạt** |
| 19 | 00:27:17 | 2973 | 200 | — | 6 | Đạt |
| 20 | 00:27:30 | 2376 | 200 | — | 5 | Đạt |
| 21 | 00:27:42 | 3830 | 200 | có, chờ 585 ms, lần hai: ok | 5 | Đạt |
| 22 | 00:27:55 | 1937 | 200 | — | 4 | Đạt |
| 23 | 00:28:07 | 2692 | 200 | — | 4 | Đạt |
| 24 | 00:28:20 | 4628 | 200 | — | 5 | Đạt |
| 25 | 00:28:32 | 5467 | 200 | — | 5 | Đạt |
| 26 | 00:28:45 | 3532 | 200 | có, chờ 509 ms, lần hai: ok | 4 | Đạt |
| 27 | 00:28:57 | 5804 | 200 | — | 6 | Đạt |
| 28 | 00:29:10 | 1760 | 200 | — | 5 | Đạt |
| 29 | 00:29:22 | 4404 | 200 | — | 4 | Đạt |
| 30 | 00:29:35 | 3568 | 200 | — | 4 | Đạt |

### Hạn chế

- Mỗi đợt chỉ 30 lượt trong khoảng 6 phút, từ mạng máy local, chưa phải trên môi trường triển khai.
- Tỷ lệ 503 của Gemini khác nhau giữa hai đợt (3/30 và 7/30), nên chênh lệch 90% và 93,3% không đo riêng tác dụng của gọi lại.

---

# Đo lại ngày 26/12/2026 trên worktrackvn.com: KPI-04 và KPI-02

## 11. KPI-04: 3 đợt, 90 lượt (16:24:51–18:43:10 ngày 26/12/2026, giờ VN)

**Đạt:** 86/90 lượt thành công dưới 10 giây (**95,6%**), mục tiêu là từ 95%.

| Đợt | Thời gian | Đạt | Tỷ lệ | Lỗi 503 | p95 cả đợt | Lượt chậm nhất |
|---|---|---|---|---|---|---|
| 1 | 16:24:51–16:30:56 | 29/30 | 96,7% | 1 | 3.586 ms | 5.023 ms |
| 2 | 17:30:57–17:37:01 | 27/30 | 90,0% | 3 | 4.157 ms | 5.502 ms |
| 3 | 18:37:02–18:43:10 | 30/30 | 100% | 0 | 9.197 ms | **9.799 ms** |
| **Cộng** | | **86/90** | **95,6%** | **4** | 5.767 ms | **9.799 ms** (9,8 giây) |

### Bốn lượt không đạt

Cả bốn đều là HTTP 503 `AI_UNAVAILABLE`. Không có lượt nào hỏng vì quá 10 giây hay vì hết hạn mức (429).

| Đợt | Lượt | Giờ gọi | Thời gian (ms) |
|---|---|---|---|
| 1 | 28 | 16:30:28 | 1818 |
| 2 | 6 | 17:31:59 | 4036 |
| 2 | 10 | 17:32:49 | 2717 |
| 2 | 20 | 17:34:54 | 2855 |

### Cách đo

- Gọi API của web thật, bản `e42e37e` (có gọi lại một lần khi gặp 503).
- Cùng danh sách 30 yêu cầu với hai lần đo trước (`kpi4-30-yeu-cau.json`, SHA-256 bắt đầu bằng `ff18ba0f`). Các lượt cách nhau 12,5 giây, các đợt nghỉ 60 phút.
- Lượt đạt là lượt thành công và dưới 10 giây. Lượt lỗi tính là không đạt. Tính cả 3 đợt, không bỏ lượt nào.
- p95 lấy theo thứ hạng (nearest-rank), tính cả lượt lỗi.
- Dữ liệu gốc để ngoài repo: `~/worktrack-e2e/do-lai-kpi/kpi04-tung-luot.json`.

### Hạn chế

- Kết quả sát ngưỡng: cần ít nhất 86/90 lượt để đạt 95%, thêm một lượt lỗi là không đạt. Xét riêng thì đợt 2 dưới 95%.
- Đợt 3 có 2 lượt trên 9 giây (9.197 và 9.799 ms), gần giới hạn 10 giây.
- Cả 3 đợt đo trong một buổi. Lỗi 503 có thể khác vào lúc khác.
- Chỉ kiểm có trả về danh sách việc hợp lệ, không chấm chất lượng phân rã.

## 12. KPI-02: kiểm thử theo kịch bản và số vận hành

### Kiểm thử theo kịch bản (16:31:05–16:31:20 ngày 26/12/2026, giờ VN)

**Đạt trong kiểm thử theo kịch bản, từ khi có luật chặn** (PR #39, deploy lúc 23:44:58 ngày 24/12/2026).

| Nhóm thử | Mong đợi | Kết quả | Phản hồi |
|---|---|---|---|
| 10 việc gốc không ghi giờ, thử hoàn thành | bị chặn | **10/10 bị chặn**, việc vẫn ở "Chờ nghiệm thu" | 422 `TASK_HOURS_REQUIRED` |
| 5 việc gốc ghi giờ trực tiếp, thử hoàn thành | được | **5/5 hoàn thành** | 200 |
| 5 việc gốc chỉ có giờ ở việc con, thử hoàn thành | được | **5/5 hoàn thành** (giờ trực tiếp 0, tổng 30 phút) | 200 |
| 3 việc đã hoàn thành, xóa bản ghi giờ cuối cùng | bị chặn | **3/3 bị chặn**, giờ vẫn còn 30 phút | 409 `TIME_LOG_LAST_ON_DONE` |

- Đếm bằng SELECT trong dự án thử lúc 16:31:55 (giao dịch chỉ đọc): 20 việc gốc, 10 việc đã hoàn thành, **0 việc trong đó có tổng giờ bằng 0**.
- Script gọi API bằng tài khoản Quản lý, trong một dự án tạo riêng tên "[Kiểm thử KPI-02] 26/12".
- Mỗi việc không có giờ được thử cả kéo thả lẫn duyệt nghiệm thu (20 lần thử). Các việc có giờ dùng xen kẽ hai cách.
- Xóa giờ thử trên 2 việc ghi giờ trực tiếp và 1 việc có giờ ở việc con.
- Script và dữ liệu gốc để ngoài repo: `~/worktrack-e2e/kiem-chung-kpi02/`.

### Số vận hành (đo riêng ngày 26/12/2026, không tính việc thử)

| Giai đoạn | Việc gốc đã hoàn thành | Tổng giờ bằng 0 |
|---|---|---|
| Trước khi có luật chặn | 4 | **2** |
| Sau khi có luật chặn | 1 | **0** |

- 20 việc trong dự án thử **không** được gộp vào bảng này. Lần đo sau phải loại dự án thử, vì mô tả của nó không có nhãn `[Dùng thử]` hay `[Demo]` nên câu SQL ở mục 3 sẽ tính nó vào nhóm "Ngoài dự án mẫu".
- Hai việc thiếu giờ có từ trước khi có luật, giữ nguyên, không sửa dữ liệu.

### Hạn chế

- Kiểm thử theo kịch bản chứng minh luật chặn hoạt động, không chứng minh người dùng ghi giờ đầy đủ khi làm việc thật.
- Sau khi có luật mới có 1 việc vận hành hoàn thành, quá ít để suy rộng.
- Chưa thử trên giao diện, chưa thử vai trò Thành viên và chưa thử hai người thao tác cùng lúc trên web thật.
