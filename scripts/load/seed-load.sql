\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database() <> 'worktrack_load' THEN RAISE EXCEPTION 'Chỉ chạy trên CSDL worktrack_load, đang ở: %', current_database(); END IF; END $$;
-- Dữ liệu đo tải 200 người dùng (mục 3.4.2, NFR-01/02/05). Chạy SAU cmd/seed và seed-demo.sql, một lần:
--   psql "$URL_LOAD" -X -f scripts/load/seed-load.sql
-- 200 tài khoản load001…load200@load.worktrack.local (3 CEO, 12 Manager, 185 Member), mật khẩu = mật khẩu
-- của member@worktrack.local. 12 dự án đang chạy: 1 dự án 60 Member/180 việc, 11 dự án 11–12 Member/30 việc.
-- Mỗi Manager/Member có một việc "[Riêng] …" ở cột "Cần làm" để kịch bản k6 không giẫm thẻ của nhau.

BEGIN;
SELECT setseed(0.2026);

INSERT INTO app_user(email, full_name, role_id, status, password_hash, department_id, created_at)
SELECT format('load%s@load.worktrack.local', lpad(i::text, 3, '0')), 'Người dùng tải ' || lpad(i::text, 3, '0'),
       (SELECT id FROM role WHERE code = CASE WHEN i <= 3 THEN 'ceo' WHEN i <= 15 THEN 'manager' ELSE 'member' END),
       'active', (SELECT password_hash FROM app_user WHERE email = 'member@worktrack.local'),
       (SELECT id FROM department WHERE i > 0 ORDER BY random() LIMIT 1), now() - interval '90 days'
FROM generate_series(1, 200) i;

DO $$
DECLARE
  n_member int; n_task int; mem_from int := 16; mgr uuid; pid uuid; cols uuid[]; members uuid[];
  names text[] := ARRAY['Tồn đọng','Cần làm','Đang làm','Chờ nghiệm thu','Hoàn thành'];
  grps  text[] := ARRAY['todo','todo','in_progress','in_progress','done'];
  pos int[]; sp int; tid uuid; who uuid; ci int; r float; due date; created timestamptz; done_at timestamptz; p int; i int; j int;
BEGIN
  FOR p IN 1..12 LOOP
    -- 60 + 4×12 + 7×11 = 185 Member
    n_member := CASE WHEN p = 1 THEN 60 WHEN p <= 5 THEN 12 ELSE 11 END;
    n_task   := CASE WHEN p = 1 THEN 180 ELSE 30 END;
    SELECT id INTO mgr FROM app_user WHERE email = format('load%s@load.worktrack.local', lpad((p + 3)::text, 3, '0'));
    SELECT array_agg(id ORDER BY email) INTO members FROM app_user
    WHERE email BETWEEN format('load%s@load.worktrack.local', lpad(mem_from::text, 3, '0'))
                    AND format('load%s@load.worktrack.local', lpad((mem_from + n_member - 1)::text, 3, '0'));
    mem_from := mem_from + n_member;

    INSERT INTO project(name, description, status, start_date, end_date, manager_id, created_by, wip_limit, created_at)
    VALUES (format('Dự án đo tải %s', lpad(p::text, 2, '0')), '[Load] Dữ liệu đo tải', 'in_progress',
            current_date - 60, current_date + 60, mgr, mgr, 5, now() - interval '60 days')
    RETURNING id INTO pid;
    INSERT INTO project_member(project_id, user_id) SELECT pid, u FROM unnest(members || mgr) u;
    FOR i IN 1..5 LOOP
      INSERT INTO board_column(project_id, name, position, status_group) VALUES (pid, names[i], i - 1, grps[i]);
    END LOOP;
    SELECT array_agg(id ORDER BY position) INTO cols FROM board_column WHERE project_id = pid;
    INSERT INTO workflow_transition(project_id, from_column_id, to_column_id, role)
    SELECT pid, a.id, b.id, x.role FROM board_column a, board_column b, (VALUES ('manager'), ('member')) x(role)
    WHERE a.project_id = pid AND b.project_id = pid AND a.id <> b.id
      AND (x.role = 'manager' OR (a.status_group <> 'done' AND b.status_group <> 'done'));

    -- Việc riêng: mỗi người một việc ở "Cần làm"
    pos := ARRAY[0,0,0,0,0];
    FOREACH who IN ARRAY members || mgr LOOP
      INSERT INTO task(project_id, column_id, title, description, story_point, estimated_minutes, assignee_id,
                       due_date, original_due_date, position, created_by, created_at, updated_at)
      VALUES (pid, cols[2], '[Riêng] Việc đo tải của ' || (SELECT full_name FROM app_user WHERE id = who),
              'Việc riêng cho kịch bản đo tải.', 3, 720, who, current_date + 14, current_date + 14, pos[2], mgr,
              now() - interval '20 days', now() - interval '20 days');
      pos[2] := pos[2] + 1;
    END LOOP;

    -- Phần còn lại trải đủ 5 cột: 25% / 15% / 25% / 10% / 25%. Người nhận xoay vòng nên không ai vượt WIP 5.
    FOR i IN 1..(n_task - n_member - 1) LOOP
      r := (i * 37 % 100);
      ci := CASE WHEN r < 25 THEN 1 WHEN r < 40 THEN 2 WHEN r < 65 THEN 3 WHEN r < 75 THEN 4 ELSE 5 END;
      sp := (ARRAY[1,2,3,3,5,5,8,13])[1 + floor(random() * 8)::int];
      created := now() - make_interval(days => 15 + floor(random() * 40)::int);
      due := (created + make_interval(days => 5 + floor(random() * 30)::int))::date;
      who := CASE WHEN ci = 1 AND i % 2 = 0 THEN NULL ELSE members[1 + i % n_member] END;
      INSERT INTO task(project_id, column_id, title, description, story_point, estimated_minutes, assignee_id,
                       due_date, original_due_date, position, created_by, created_at, updated_at)
      VALUES (pid, cols[ci], format('Công việc đo tải %s.%s', p, i),
              'Mô tả công việc mẫu. Tiêu chí hoàn thành: chạy đúng, có kiểm thử tự động.',
              sp, sp * 240, who, due, due, pos[ci], mgr, created, created)
      RETURNING id INTO tid;
      pos[ci] := pos[ci] + 1;
      IF ci >= 3 THEN
        INSERT INTO task_move_history(task_id, from_column_id, to_column_id, moved_by, moved_at)
        VALUES (tid, cols[2], cols[3], who, created + interval '1 day');
        FOR j IN 1..3 LOOP
          INSERT INTO time_log(task_id, user_id, minutes, note, work_date, created_at)
          VALUES (tid, who, 30 + floor(random() * 210)::int, 'Thực hiện công việc',
                  (created + make_interval(days => j))::date, created + make_interval(days => j));
        END LOOP;
      END IF;
      IF ci >= 4 THEN
        INSERT INTO task_move_history(task_id, from_column_id, to_column_id, moved_by, moved_at)
        VALUES (tid, cols[3], cols[4], who, created + interval '4 days');
      END IF;
      IF ci = 5 THEN
        done_at := created + make_interval(days => 5 + floor(random() * 9)::int);
        INSERT INTO task_move_history(task_id, from_column_id, to_column_id, moved_by, moved_at)
        VALUES (tid, cols[4], cols[5], mgr, done_at);
        INSERT INTO task_review(task_id, reviewer_id, decision, reason, from_column_id, to_column_id, created_at)
        VALUES (tid, mgr, 'approved', NULL, cols[4], cols[5], done_at);
        UPDATE task SET updated_at = done_at WHERE id = tid;
      END IF;
    END LOOP;
  END LOOP;
END $$;
COMMIT;
ANALYZE;

SELECT r.code AS vai_tro, count(*) FROM app_user u JOIN role r ON r.id = u.role_id
WHERE u.email LIKE 'load%@load.worktrack.local' GROUP BY 1 ORDER BY 1;
-- Lọc theo email Manager, KHÔNG dùng LIKE với tiền tố tiếng Việt: PostgreSQL Homebrew trên macOS bị sập (lỗi
-- collate.c của macOS) khi lập kế hoạch cho câu LIKE 'Dự án…%', kéo cả cụm CSDL local khởi động lại.
SELECT p.name, (SELECT count(*) FROM project_member m WHERE m.project_id = p.id) - 1 AS member,
       count(*) AS viec, count(*) FILTER (WHERE left(t.title, 7) = '[Riêng]') AS viec_rieng,
       count(*) FILTER (WHERE t.story_point IS NULL) AS thieu_sp
FROM project p JOIN task t ON t.project_id = p.id JOIN app_user u ON u.id = p.manager_id
WHERE u.email LIKE 'load%@load.worktrack.local' GROUP BY p.id ORDER BY p.name COLLATE "C";
SELECT max(n) AS wip_lon_nhat FROM (SELECT count(*) n FROM task t JOIN board_column c ON c.id = t.column_id
  JOIN project p ON p.id = t.project_id JOIN app_user u ON u.id = p.manager_id
  WHERE u.email LIKE 'load%@load.worktrack.local' AND c.status_group = 'in_progress'
  GROUP BY t.project_id, t.assignee_id) x;
