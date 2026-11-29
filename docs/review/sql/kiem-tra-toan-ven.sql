-- =====================================================================================
-- WorkTrack — dò bất biến dữ liệu (CHỈ ĐỌC, không sửa gì).
-- Chạy:   psql "$DATABASE_URL" -f docs/review/sql/kiem-tra-toan-ven.sql
-- Mỗi khối in tiêu đề rồi các dòng VI PHẠM. Khối không in dòng nào = ổn.
-- Khối đánh dấu [THÔNG TIN] không phải lỗi, chỉ để bạn biết.
-- Cách xử lý từng loại: docs/review/12-du-lieu-sua-khong-dap.md
-- =====================================================================================
\pset pager off
\pset footer off

\echo '== 01. Việc con lồng quá 1 cấp (R16) — trigger lẽ ra đã chặn'
SELECT c.id AS con, c.parent_task_id AS cha
FROM task c JOIN task p ON p.id = c.parent_task_id
WHERE p.parent_task_id IS NOT NULL;

\echo '== 02. Việc con nằm khác dự án với việc cha — FK ghép lẽ ra đã chặn'
SELECT c.id FROM task c JOIN task p ON p.id = c.parent_task_id
WHERE c.project_id <> p.project_id;

\echo '== 03. Dự án có số cột ngoài khoảng 2–8 (R11)'
SELECT p.name, count(c.id) AS so_cot
FROM project p LEFT JOIN board_column c ON c.project_id = p.id
GROUP BY p.id, p.name HAVING count(c.id) NOT BETWEEN 2 AND 8;

\echo '== 04. Dự án không có cột nhóm done (báo cáo, nghiệm thu sẽ hỏng)'
SELECT p.name FROM project p
WHERE NOT EXISTS (SELECT 1 FROM board_column c WHERE c.project_id = p.id AND c.status_group = 'done');

\echo '== 05. Dự án không có cột nhóm todo (tạo việc mới sẽ lỗi)'
SELECT p.name FROM project p
WHERE NOT EXISTS (SELECT 1 FROM board_column c WHERE c.project_id = p.id AND c.status_group = 'todo');

\echo '== 06. Vị trí cột không liên tục 0..n-1'
SELECT p.name, array_agg(c.position ORDER BY c.position) AS vi_tri
FROM board_column c JOIN project p ON p.id = c.project_id
GROUP BY p.id, p.name HAVING max(c.position) <> count(*) - 1 OR min(c.position) <> 0;

\echo '== 07. Luật chuyển cho Member vào/ra nhóm done (trái CLAUDE.md §5.5)'
SELECT p.name, f.name AS tu, t.name AS den
FROM workflow_transition w
JOIN project p ON p.id = w.project_id
JOIN board_column f ON f.id = w.from_column_id
JOIN board_column t ON t.id = w.to_column_id
WHERE w.role = 'member' AND (f.status_group = 'done' OR t.status_group = 'done');

\echo '== 08. Story Point ngoài thang Fibonacci (CSDL chỉ CHECK 1–100)'
SELECT id, title, story_point FROM task
WHERE story_point IS NOT NULL AND story_point NOT IN (1, 2, 3, 5, 8, 13, 21);

\echo '== 09. Có SP nhưng thiếu giờ dự kiến, hoặc ngược lại (R01)'
SELECT id, title, story_point, estimated_minutes FROM task
WHERE (story_point IS NOT NULL AND estimated_minutes IS NULL)
   OR (story_point IS NULL AND estimated_minutes IS NOT NULL);

\echo '== 10. Việc cha đang làm hoặc đã Done mà chưa có SP (R02 — làm báo cáo "vượt giờ")'
SELECT p.name AS du_an, v.title, v.status_group
FROM task_view v JOIN project p ON p.id = v.project_id
WHERE v.parent_task_id IS NULL AND v.story_point IS NULL AND v.status_group IN ('in_progress', 'done')
ORDER BY p.name, v.status_group;

\echo '== 11. KPI 2 — việc gốc Done mà không có giờ thực tế (kể cả giờ việc con)'
SELECT p.name AS du_an, v.title
FROM task_view v JOIN project p ON p.id = v.project_id
WHERE v.parent_task_id IS NULL AND v.status_group = 'done' AND v.actual_minutes = 0;

\echo '== 12. Người nhận việc không còn là thành viên dự án (và không phải Manager phụ trách)'
SELECT p.name AS du_an, t.title, u.full_name
FROM task t JOIN project p ON p.id = t.project_id JOIN app_user u ON u.id = t.assignee_id
WHERE t.assignee_id <> p.manager_id
  AND NOT EXISTS (SELECT 1 FROM project_member pm WHERE pm.project_id = t.project_id AND pm.user_id = t.assignee_id);

\echo '== 13. Người nhận việc đã bị vô hiệu hóa'
SELECT t.title, u.full_name FROM task t JOIN app_user u ON u.id = t.assignee_id
WHERE u.status = 'disabled' AND t.parent_task_id IS NULL;

\echo '== 14. [THÔNG TIN] WIP đang vượt giới hạn (thường do Manager vừa giảm giới hạn)'
SELECT p.name AS du_an, u.full_name, count(*) AS dang_lam, p.wip_limit
FROM task t
JOIN board_column c ON c.id = t.column_id AND c.status_group = 'in_progress'
JOIN project p ON p.id = t.project_id JOIN app_user u ON u.id = t.assignee_id
WHERE t.parent_task_id IS NULL
GROUP BY p.name, u.full_name, p.wip_limit HAVING count(*) > p.wip_limit;

\echo '== 15. time_log ghi project_id khác dự án của công việc'
SELECT l.id, l.task_id FROM time_log l JOIN task t ON t.id = l.task_id WHERE l.project_id <> t.project_id;

\echo '== 16. time_log có ngày làm việc ở tương lai (giờ VN)'
SELECT l.id, l.work_date FROM time_log l
WHERE l.work_date > (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;

\echo '== 17. Một người ghi quá 24 giờ trong một ngày (R03 theo ngày — code chưa chặn)'
SELECT u.full_name, l.work_date, round(sum(l.minutes) / 60.0, 2) AS tong_gio
FROM time_log l JOIN app_user u ON u.id = l.user_id
GROUP BY u.full_name, l.work_date HAVING sum(l.minutes) > 1440;

\echo '== 18. time_log ghi trước ngày tạo công việc'
SELECT l.id, l.work_date, (t.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS ngay_tao_viec
FROM time_log l JOIN task t ON t.id = l.task_id
WHERE l.work_date < (t.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;

\echo '== 19. [THÔNG TIN] Việc đang Done nhưng không có lịch sử vào Done (mốc "Done lúc" sẽ dùng updated_at)'
SELECT v.title, v.updated_at FROM task_view v
WHERE v.parent_task_id IS NULL AND v.status_group = 'done'
  AND NOT EXISTS (
    SELECT 1 FROM task_move_history h JOIN board_column c ON c.id = h.to_column_id
    WHERE h.task_id = v.id AND c.status_group = 'done');

\echo '== 20. [THÔNG TIN] Việc Done chưa từng có biên bản Duyệt (Manager kéo thẳng vào Done)'
SELECT v.title FROM task_view v
WHERE v.parent_task_id IS NULL AND v.status_group = 'done'
  AND NOT EXISTS (SELECT 1 FROM task_review r WHERE r.task_id = v.id AND r.decision = 'approved');

\echo '== 21. Biên bản nghiệm thu nằm trên việc con (nghiệm thu chỉ ở việc cha)'
SELECT r.id FROM task_review r JOIN task t ON t.id = r.task_id WHERE t.parent_task_id IS NOT NULL;

\echo '== 22. Tài khoản active mà chưa có mật khẩu — CHECK lẽ ra đã chặn'
SELECT email FROM app_user WHERE status = 'active' AND password_hash IS NULL;

\echo '== 23. [THÔNG TIN] Tài khoản chờ kích hoạt đã quá hạn link (cần gửi lại thư)'
SELECT email, activation_expires_at FROM app_user
WHERE status = 'pending' AND activation_expires_at < now();

\echo '== 24. Dự án mà Manager phụ trách không còn là Manager đang hoạt động'
SELECT p.name, u.full_name, r.code AS vai_tro, u.status
FROM project p JOIN app_user u ON u.id = p.manager_id JOIN role r ON r.id = u.role_id
WHERE r.code <> 'manager' OR u.status <> 'active';

\echo '== 25. Vòng lặp trong cây phòng ban'
WITH RECURSIVE walk AS (
  SELECT id AS goc, parent_id AS cur, 1 AS buoc FROM department WHERE parent_id IS NOT NULL
  UNION ALL
  SELECT w.goc, d.parent_id, w.buoc + 1 FROM walk w JOIN department d ON d.id = w.cur
  WHERE w.cur IS NOT NULL AND w.cur <> w.goc AND w.buoc < 100
)
SELECT DISTINCT d.name FROM walk w JOIN department d ON d.id = w.goc WHERE w.cur = w.goc;

\echo '== 26. [THÔNG TIN] Refresh token hết hạn hoặc đã thu hồi còn tồn (ứng viên dọn dẹp)'
SELECT count(*) AS so_dong FROM refresh_token WHERE revoked_at IS NOT NULL OR expires_at < now();

\echo '== 27. [THÔNG TIN] KPI 4 — p95 thời gian phân rã AI (chỉ model thật)'
SELECT count(*) AS so_lan,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms) AS p95_ms,
       round(100.0 * count(*) FILTER (WHERE duration_ms < 10000) / NULLIF(count(*), 0), 1) AS pct_duoi_10s
FROM ai_usage_log WHERE task_kind = 'decompose' AND success AND model <> 'fake';

\echo '== 28. [THÔNG TIN] Migration đã áp dụng'
SELECT version_id, is_applied, tstamp FROM goose_db_version ORDER BY id DESC LIMIT 5;

\echo '== Xong.'
