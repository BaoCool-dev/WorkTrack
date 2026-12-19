-- Dữ liệu demo "dày" cho môi trường dev: nhiều nhân sự, nhiều dự án, nhiều công việc ở mọi trạng thái,
-- việc con, log giờ, bình luận, nghiệm thu (có bị trả lại), thông báo — để thử giao diện ở mức dữ liệu thật.
--
-- Chạy SAU make seed:   make seed-demo   (hoặc psql "$DATABASE_URL" -f scripts/seed-demo.sql)
-- Chạy lại được: mỗi lần xóa sạch dữ liệu demo cũ (dự án có mô tả bắt đầu "[Demo]", tài khoản
-- @demo.worktrack.local) rồi tạo lại. Không đụng tới dữ liệu của make seed ngoài việc thêm
-- member@/manager@ vào vài dự án demo và gửi thông báo cho member@, và thêm (nếu chưa có) 3 nhóm
-- kỹ thuật, 2 chức danh, 6 kỹ năng theo mảng việc, 2 nhãn chung "Mobile", "DevOps".
-- Quy mô (GV10, công ty phần mềm vừa và nhỏ < 200 người): 150 nhân sự demo; dự án lớn ~60 thành viên,
-- tải việc chênh lệch rõ để thử Gợi ý nhân sự (chỉ 15 người điểm cao nhất vào prompt).
-- Mật khẩu mọi tài khoản demo đang hoạt động = mật khẩu của member@worktrack.local (in ra ở make seed).
-- KHÔNG chạy trên máy chủ thật.

\set ON_ERROR_STOP on
BEGIN;

-- Hàm tạm (chỉ sống trong phiên này) --------------------------------------------------------------

-- Phần tử ngẫu nhiên của mảng text.
CREATE FUNCTION pg_temp.pick(a text[]) RETURNS text LANGUAGE sql AS
$$ SELECT a[1 + floor(random() * array_length(a, 1))::int] $$;

-- Tạo dự án + 5 cột mặc định + luật chuyển mặc định (Manager: mọi cặp; Member: mọi cặp không đụng Done).
CREATE FUNCTION pg_temp.make_project(p_name text, p_desc text, p_status text, p_manager uuid,
                                     p_start date, p_end date, p_wip int) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE pid uuid; cols text[] := ARRAY['Tồn đọng','Cần làm','Đang làm','Chờ nghiệm thu','Hoàn thành'];
        grps text[] := ARRAY['todo','todo','in_progress','in_progress','done']; i int;
BEGIN
  INSERT INTO project(name, description, status, start_date, end_date, manager_id, created_by, wip_limit, created_at)
  VALUES (p_name, '[Demo] ' || p_desc, p_status, p_start, p_end, p_manager, p_manager, p_wip,
          coalesce(p_start::timestamptz, now() - interval '30 days'))
  RETURNING id INTO pid;
  FOR i IN 1..5 LOOP
    INSERT INTO board_column(project_id, name, position, status_group) VALUES (pid, cols[i], i - 1, grps[i]);
  END LOOP;
  INSERT INTO workflow_transition(project_id, from_column_id, to_column_id, role)
  SELECT pid, a.id, b.id, 'manager' FROM board_column a, board_column b
  WHERE a.project_id = pid AND b.project_id = pid AND a.id <> b.id;
  INSERT INTO workflow_transition(project_id, from_column_id, to_column_id, role)
  SELECT pid, a.id, b.id, 'member' FROM board_column a, board_column b
  WHERE a.project_id = pid AND b.project_id = pid AND a.id <> b.id
    AND a.status_group <> 'done' AND b.status_group <> 'done';
  INSERT INTO project_member(project_id, user_id) VALUES (pid, p_manager) ON CONFLICT DO NOTHING;
  RETURN pid;
END $$;

-- Tạo n công việc cha cho dự án, phân bổ theo tỉ lệ cột, kèm việc con, log giờ, bình luận, nghiệm thu.
-- weights: tỉ lệ (%) cho Tồn đọng, Cần làm, Đang làm, Chờ nghiệm thu, Hoàn thành.
CREATE FUNCTION pg_temp.make_tasks(pid uuid, n int, weights int[], members uuid[]) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  mgr uuid; sp_hours int; col record; cols uuid[]; grps text[]; i int; k int; j int;
  r float; acc int; ci int; tid uuid; sid uuid; who uuid; sp int; due date; created timestamptz;
  done_at timestamptz; pos int[] := ARRAY[0,0,0,0,0]; total_min int; logs int; m int; title text;
  wip jsonb := '{}'::jsonb; cnt int; lbl uuid[]; made int := 0;
  verbs text[] := ARRAY['Xây dựng','Thiết kế','Viết API','Sửa lỗi','Kiểm thử','Tối ưu','Bổ sung','Tích hợp','Rà soát','Cập nhật'];
  things text[] := ARRAY['đăng nhập bằng email','giỏ hàng','thanh toán qua ví điện tử','trang chủ','danh sách sản phẩm',
    'bộ lọc tìm kiếm','báo cáo doanh thu theo tháng','phân quyền người dùng','thông báo đẩy','xuất file Excel',
    'quản lý kho','đơn hàng đổi trả','lịch sử giao dịch','hồ sơ khách hàng','mã giảm giá','đánh giá sản phẩm',
    'đồng bộ dữ liệu với hệ thống kế toán','màn hình quản trị','nhật ký thao tác','gửi email xác nhận đơn hàng',
    'tải ảnh sản phẩm','tích điểm thành viên','vận chuyển và theo dõi đơn','trang câu hỏi thường gặp'];
  tails text[] := ARRAY['','','',' cho ứng dụng di động',' trên trang quản trị',' theo yêu cầu khách hàng',
    ' (bản 2)',' và viết tài liệu hướng dẫn sử dụng cho người dùng cuối'];
  reasons text[] := ARRAY['Thiếu kiểm thử cho trường hợp lỗi mạng.','Giao diện chưa đúng thiết kế trên màn hình nhỏ.',
    'Chưa xử lý trường hợp dữ liệu rỗng.','Thông báo lỗi còn bằng tiếng Anh.','Hiệu năng chậm khi có hơn 1.000 dòng.'];
  notes text[] := ARRAY['Phân tích yêu cầu','Viết code phần chính','Sửa theo góp ý review','Viết test','Họp thống nhất với nhóm',
    'Tìm nguyên nhân lỗi','Hoàn thiện giao diện','Kiểm tra lại trên môi trường thử'];
  comments text[] := ARRAY['Mình đã đẩy bản đầu, mọi người xem giúp nhé.','Phần này cần chờ API của nhóm Backend.',
    'Đã sửa theo góp ý, nhờ anh nghiệm thu lại.','Có cần hỗ trợ thêm trên di động không?','Ghi chú: dùng lại component bảng chung.',
    'Mình bị kẹt ở bước cấu hình, chiều nay sẽ hỏi lại.','Ok, mình nhận phần này.'];
BEGIN
  SELECT manager_id INTO mgr FROM project WHERE id = pid;
  SELECT coalesce((SELECT int_value FROM system_setting WHERE key = 'story_point_hours'), 4) INTO sp_hours;
  SELECT array_agg(id ORDER BY position), array_agg(status_group ORDER BY position) INTO cols, grps
  FROM board_column WHERE project_id = pid;
  SELECT array_agg(id) INTO lbl FROM label WHERE project_id IS NULL OR project_id = pid;

  FOR i IN 1..n LOOP
    -- chọn cột theo tỉ lệ
    r := random() * 100; acc := 0; ci := 5;
    FOR k IN 1..5 LOOP acc := acc + weights[k]; IF r < acc THEN ci := k; EXIT; END IF; END LOOP;

    sp := (ARRAY[1,2,3,3,5,5,8,13])[1 + floor(random() * 8)::int];
    created := now() - make_interval(days => 5 + floor(random() * 45)::int, hours => floor(random() * 10)::int);
    title := pg_temp.pick(verbs) || ' ' || pg_temp.pick(things) || pg_temp.pick(tails);

    -- người nhận: việc chưa làm có thể chưa giao; việc đang làm tôn trọng giới hạn WIP 5/người
    who := NULL;
    IF grps[ci] <> 'todo' OR random() < 0.5 THEN
      who := members[1 + floor(random() * array_length(members, 1))::int];
      IF grps[ci] = 'in_progress' THEN
        cnt := coalesce((wip ->> who::text)::int, 0);
        IF cnt >= 4 THEN ci := 5; ELSE wip := wip || jsonb_build_object(who::text, cnt + 1); END IF;
      END IF;
    END IF;

    -- hạn chót: việc chưa xong ~25% đã quá hạn, ~25% không đặt hạn
    r := random();
    IF r < 0.25 THEN due := NULL;
    ELSIF grps[ci] <> 'done' AND r < 0.5 THEN due := current_date - (1 + floor(random() * 12)::int);
    ELSE due := current_date + (floor(random() * 30)::int - CASE WHEN grps[ci] = 'done' THEN 25 ELSE 0 END);
    END IF;

    INSERT INTO task(project_id, column_id, title, description, story_point, estimated_minutes, assignee_id,
                     due_date, position, created_by, created_at, updated_at)
    VALUES (pid, cols[ci], title,
            CASE WHEN random() < 0.6 THEN 'Mô tả: ' || title || '. Tiêu chí hoàn thành: chạy đúng trên Chrome và Safari, có test tự động.' ELSE '' END,
            sp, sp * sp_hours * 60, who, due, pos[ci], mgr, created, created)
    RETURNING id INTO tid;
    pos[ci] := pos[ci] + 1; made := made + 1;

    -- 0–2 nhãn
    INSERT INTO task_label(task_id, label_id)
    SELECT tid, l FROM unnest(lbl) l WHERE random() < 0.3 LIMIT 2;

    -- lịch sử chuyển cột tối thiểu để báo cáo tính được ngày xong / tỉ lệ trả lại
    IF ci >= 3 THEN
      INSERT INTO task_move_history(task_id, from_column_id, to_column_id, moved_by, moved_at)
      VALUES (tid, cols[2], cols[3], coalesce(who, mgr), created + interval '1 day');
    END IF;
    IF ci >= 4 THEN
      INSERT INTO task_move_history(task_id, from_column_id, to_column_id, moved_by, moved_at)
      VALUES (tid, cols[3], cols[4], coalesce(who, mgr), created + interval '3 days');
      -- ~25% từng bị trả lại một lần trước đó
      IF random() < 0.25 THEN
        INSERT INTO task_review(task_id, reviewer_id, decision, reason, from_column_id, to_column_id, created_at)
        VALUES (tid, mgr, 'rejected', pg_temp.pick(reasons), cols[4], cols[3], created + interval '2 days');
        IF ci = 4 AND who IS NOT NULL THEN
          INSERT INTO notification(user_id, type, task_id, actor_id, created_at, read_at)
          VALUES (who, 'review_rejected', tid, mgr, created + interval '2 days', NULL);
        END IF;
      END IF;
    END IF;
    IF ci = 3 AND random() < 0.2 THEN
      -- đang làm lại sau khi bị trả lại (nhãn "Bị trả lại")
      INSERT INTO task_review(task_id, reviewer_id, decision, reason, from_column_id, to_column_id, created_at)
      VALUES (tid, mgr, 'rejected', pg_temp.pick(reasons), cols[4], cols[3], now() - interval '1 day');
    END IF;
    IF ci = 5 THEN
      -- xong: ~70% đúng hạn
      done_at := CASE WHEN due IS NULL THEN created + interval '6 days'
                      WHEN random() < 0.7 THEN due::timestamptz - interval '1 day'
                      ELSE due::timestamptz + make_interval(days => 1 + floor(random() * 5)::int) END;
      IF done_at > now() THEN done_at := now() - interval '2 hours'; END IF;
      IF done_at < created + interval '4 days' THEN done_at := created + interval '4 days'; END IF;
      INSERT INTO task_move_history(task_id, from_column_id, to_column_id, moved_by, moved_at)
      VALUES (tid, cols[4], cols[5], mgr, done_at);
      INSERT INTO task_review(task_id, reviewer_id, decision, reason, from_column_id, to_column_id, created_at)
      VALUES (tid, mgr, 'approved', NULL, cols[4], cols[5], done_at);
      UPDATE task SET updated_at = done_at WHERE id = tid;
    END IF;

    -- log giờ cho việc đã bắt đầu: tổng 40–160% giờ ước tính (có việc vượt định mức)
    IF ci >= 3 AND who IS NOT NULL THEN
      total_min := (sp * sp_hours * 60 * (0.4 + random() * 1.2))::int;
      logs := 1 + floor(random() * 4)::int;
      FOR j IN 1..logs LOOP
        m := greatest(30, least(480, total_min / logs));
        INSERT INTO time_log(task_id, user_id, minutes, note, work_date, created_at)
        VALUES (tid, who, m, pg_temp.pick(notes),
                least(current_date, (created + make_interval(days => j))::date), created + make_interval(days => j));
      END LOOP;
    END IF;

    -- việc con (~25% việc có người nhận)
    IF who IS NOT NULL AND random() < 0.25 THEN
      FOR j IN 1..(2 + floor(random() * 3)::int) LOOP
        INSERT INTO task(project_id, column_id, parent_task_id, title, assignee_id, position, created_by, created_at, updated_at)
        VALUES (pid, CASE WHEN ci = 5 OR random() < 0.4 THEN cols[5] WHEN random() < 0.5 THEN cols[3] ELSE cols[1] END,
                tid, 'Bước ' || j || ': ' || pg_temp.pick(notes), who, j - 1, mgr, created, created)
        RETURNING id INTO sid;
        IF random() < 0.5 THEN
          INSERT INTO time_log(task_id, user_id, minutes, note, work_date, created_at)
          VALUES (sid, who, 30 + floor(random() * 150)::int, pg_temp.pick(notes),
                  least(current_date, (created + interval '2 days')::date), created + interval '2 days');
        END IF;
      END LOOP;
    END IF;

    -- bình luận (~30%)
    IF random() < 0.3 THEN
      FOR j IN 1..(1 + floor(random() * 4)::int) LOOP
        INSERT INTO task_comment(task_id, author_id, body, created_at)
        VALUES (tid, CASE WHEN who IS NOT NULL AND j % 2 = 1 THEN who ELSE mgr END, pg_temp.pick(comments),
                created + make_interval(hours => 6 * j));
      END LOOP;
    END IF;

    -- thông báo được giao việc
    IF who IS NOT NULL AND random() < 0.5 THEN
      INSERT INTO notification(user_id, type, task_id, actor_id, created_at, read_at)
      VALUES (who, 'task_assigned', tid, mgr, created,
              CASE WHEN random() < 0.6 THEN created + interval '1 hour' END);
    END IF;
  END LOOP;
  RETURN made;
END $$;

-- Dọn dữ liệu demo cũ -------------------------------------------------------------------------------
DO $$
DECLARE base_mgr uuid;
BEGIN
  SELECT id INTO base_mgr FROM app_user WHERE lower(email) = 'manager@worktrack.local';
  IF base_mgr IS NULL THEN
    RAISE EXCEPTION 'Chưa có dữ liệu nền — chạy "make seed" trước rồi mới chạy "make seed-demo".';
  END IF;
END $$;

CREATE TEMP TABLE old_p AS SELECT id FROM project WHERE description LIKE '[Demo]%';
CREATE TEMP TABLE old_u AS SELECT id FROM app_user WHERE email LIKE '%@demo.worktrack.local';
-- CHỈ DÙNG CHO DỮ LIỆU DEMO: activity_log là bảng chỉ-thêm (trigger chặn UPDATE/DELETE), nhưng
-- actor_id có FK RESTRICT nên không xóa được app_user demo cũ nếu còn nhật ký. Tạm tắt trigger
-- ngay trong transaction của seed (rollback thì trigger tự bật lại), xóa nhật ký của người dùng/
-- dự án demo cũ, rồi bật lại. Đặt trước DELETE FROM project vì FK project_id là ON DELETE SET NULL —
-- xóa dự án trước sẽ làm mất dấu project_id. Không bao giờ dùng cách này với dữ liệu thật.
ALTER TABLE activity_log DISABLE TRIGGER trg_activity_log_append_only;
DELETE FROM activity_log WHERE actor_id IN (SELECT id FROM old_u) OR project_id IN (SELECT id FROM old_p);
ALTER TABLE activity_log ENABLE TRIGGER trg_activity_log_append_only;
DELETE FROM notification WHERE task_id IN (SELECT id FROM task WHERE project_id IN (SELECT id FROM old_p)) OR user_id IN (SELECT id FROM old_u)
                            OR actor_id IN (SELECT id FROM old_u);
DELETE FROM ai_usage_log WHERE project_id IN (SELECT id FROM old_p) OR user_id IN (SELECT id FROM old_u);
DELETE FROM task_review WHERE task_id IN (SELECT id FROM task WHERE project_id IN (SELECT id FROM old_p));
DELETE FROM time_log WHERE task_id IN (SELECT id FROM task WHERE project_id IN (SELECT id FROM old_p));
DELETE FROM task_comment WHERE task_id IN (SELECT id FROM task WHERE project_id IN (SELECT id FROM old_p));
DELETE FROM task_move_history WHERE task_id IN (SELECT id FROM task WHERE project_id IN (SELECT id FROM old_p));
DELETE FROM task_label WHERE task_id IN (SELECT id FROM task WHERE project_id IN (SELECT id FROM old_p));
DELETE FROM task WHERE project_id IN (SELECT id FROM old_p) AND parent_task_id IS NOT NULL;
DELETE FROM task WHERE project_id IN (SELECT id FROM old_p);
DELETE FROM workflow_transition WHERE project_id IN (SELECT id FROM old_p);
DELETE FROM project_member WHERE project_id IN (SELECT id FROM old_p) OR user_id IN (SELECT id FROM old_u);
DELETE FROM board_column WHERE project_id IN (SELECT id FROM old_p);
DELETE FROM project WHERE id IN (SELECT id FROM old_p);
DELETE FROM refresh_token WHERE user_id IN (SELECT id FROM old_u);
DELETE FROM user_skill WHERE user_id IN (SELECT id FROM old_u);
DELETE FROM app_user WHERE id IN (SELECT id FROM old_u);

-- Tạo dữ liệu demo ---------------------------------------------------------------------------------
DO $$
DECLARE
  pw text; base_mgr uuid; base_member uuid; ceo uuid;
  dep_be uuid; dep_fe uuid; dep_qa uuid; dep_tech uuid; dep_mb uuid; dep_ops uuid; dep_ba uuid;
  jt_pm uuid; jt_dev uuid; jt_qa uuid; jt_ops uuid; jt_ba uuid;
  -- nv01..nv26 giữ nguyên tên/vai trò/trạng thái như bản cũ (kịch bản kiểm và báo cáo đang dùng).
  names text[] := ARRAY['Đặng Quốc Huy','Võ Thị Mai Anh','Bùi Gia Bảo','Hoàng Minh Châu','Phan Đức Duy',
    'Ngô Thanh Hằng','Trịnh Văn Hiếu','Đỗ Khánh Linh','Lý Hoàng Nam','Mai Phương Thảo','Tạ Quang Vinh',
    'Dương Ngọc Yến','Châu Tuấn Kiệt','Lâm Bảo Ngọc','Huỳnh Thanh Tùng','Kiều Diễm Quỳnh','Quách Minh Trí',
    'La Thu Hà','Vương Hải Đăng','Tôn Nữ Bích Ngân','Cao Thế Anh','Đinh Hồng Nhung','Lưu Gia Khang',
    'Mạc Thị Thanh Vân','Ông Văn Lộc','Nguyễn Kiểm Thử Giao Diện Rất Dài Để Xem Bảng Có Vỡ Không'];
  -- nv27..nv150: tên ghép cố định theo số thứ tự (không ngẫu nhiên) để lần nào chạy cũng giống nhau.
  ho text[] := ARRAY['Nguyễn','Trần','Lê','Phạm','Hoàng','Huỳnh','Phan','Vũ','Võ','Đặng','Bùi','Đỗ','Hồ','Ngô','Dương'];
  dem text[] := ARRAY['Văn','Thị','Minh','Thanh','Ngọc','Quốc','Hữu','Thu','Gia','Bảo','Đức','Hoài'];
  ten text[] := ARRAY['An','Bình','Chi','Dũng','Giang','Hà','Hải','Hạnh','Hiền','Hoa','Hùng','Khánh','Lan','Long',
    'Mai','My','Nga','Nhân','Oanh','Phong','Phúc','Quân','Sơn','Tâm','Thảo','Thắng','Trang','Trung','Tú','Vy'];
  n_staff int := 150;
  i int; uid uuid; role_code text; st text; dep uuid; jt uuid; main_skill text; mgrs uuid[] := '{}'; mems uuid[] := '{}';
  pids uuid[] := '{}'; pid uuid; total int := 0; big_members uuid[]; heavy uuid[]; skills uuid[]; tech_skills uuid[];
  -- Tên dự án kiểu công ty phần mềm gia công: "Sản phẩm – Khách hàng". Khách hàng là tên hư cấu.
  pnames text[] := ARRAY['Ứng dụng giao hàng nội thành – Vận tải Sao Việt','Cổng tuyển dụng – Tập đoàn Hưng Phát',
    'Hệ thống quản lý kho – Dược phẩm Minh An','Website giới thiệu – Nội thất Gỗ Việt',
    'Ứng dụng chấm công – Xưởng may Bình Minh','Nền tảng học trực tuyến – Anh ngữ Bầu Trời',
    'CRM bán lẻ – Chuỗi cà phê Mộc','Ứng dụng đặt bàn – Nhà hàng Bếp Quê',
    'Chuyển hạ tầng lên đám mây – Bảo hiểm Tâm An','Cổng thanh toán – Ví điện tử PayNhanh',
    'Khảo sát khách hàng – Rạp phim Ngân Hà','Đặt phòng trực tuyến – Khách sạn Biển Xanh',
    'Cổng hỗ trợ khách hàng 24/7 – Viễn thông Nam Sơn','Đặt lịch bảo hành – Điện máy Ánh Dương',
    'Ví điểm thưởng – Siêu thị Mai Vàng','Quản lý hợp đồng – Văn phòng luật Chính Trực',
    'Báo cáo tài chính tự động – Chứng khoán Đại Phong','Quản lý đội xe – Taxi Lam Sơn',
    'Quản lý tài liệu nội bộ – Xây dựng Phú Gia','Chatbot tư vấn sản phẩm – Mỹ phẩm Hoa Mai',
    'Nâng cấp bảo mật hệ thống – Phòng khám Thiện Tâm','Đặt đồ ăn trưa văn phòng – Tòa nhà Sông Hồng'];
  pstat text[] := ARRAY['in_progress','in_progress','in_progress','completed','new','in_progress','paused',
    'new','in_progress','cancelled','completed','paused','in_progress','new','in_progress','completed',
    'in_progress','new','paused','in_progress','in_progress','new'];
BEGIN
  PERFORM setseed(0.42);
  SELECT id, password_hash INTO base_member, pw FROM app_user WHERE lower(email) = 'member@worktrack.local';
  SELECT id INTO base_mgr FROM app_user WHERE lower(email) = 'manager@worktrack.local';
  SELECT id INTO ceo FROM app_user WHERE lower(email) = 'ceo@worktrack.local';
  SELECT id INTO dep_tech FROM department WHERE name = 'Khối Kỹ thuật' AND parent_id IS NULL;
  SELECT id INTO dep_be FROM department WHERE name = 'Nhóm Backend';
  SELECT id INTO dep_fe FROM department WHERE name = 'Nhóm Frontend';
  SELECT id INTO dep_qa FROM department WHERE name = 'Nhóm Kiểm thử';
  SELECT id INTO jt_pm FROM job_title WHERE name = 'Quản lý dự án';
  SELECT id INTO jt_dev FROM job_title WHERE name = 'Lập trình viên';
  SELECT id INTO jt_qa FROM job_title WHERE name = 'Kiểm thử viên';

  -- Danh mục bổ sung cho công ty phần mềm (thêm nếu chưa có; giữ lại giữa các lần chạy).
  INSERT INTO department(name, parent_id)
  SELECT d, dep_tech FROM unnest(ARRAY['Nhóm Mobile','Nhóm DevOps','Nhóm BA - Thiết kế']) d
  WHERE NOT EXISTS (SELECT 1 FROM department x WHERE x.parent_id = dep_tech AND lower(x.name) = lower(d));
  SELECT id INTO dep_mb FROM department WHERE name = 'Nhóm Mobile' AND parent_id = dep_tech;
  SELECT id INTO dep_ops FROM department WHERE name = 'Nhóm DevOps' AND parent_id = dep_tech;
  SELECT id INTO dep_ba FROM department WHERE name = 'Nhóm BA - Thiết kế' AND parent_id = dep_tech;
  INSERT INTO job_title(name) SELECT j FROM unnest(ARRAY['Kỹ sư DevOps','Chuyên viên phân tích nghiệp vụ']) j
  WHERE NOT EXISTS (SELECT 1 FROM job_title x WHERE lower(x.name) = lower(j));
  SELECT id INTO jt_ops FROM job_title WHERE name = 'Kỹ sư DevOps';
  SELECT id INTO jt_ba FROM job_title WHERE name = 'Chuyên viên phân tích nghiệp vụ';
  -- Kỹ năng theo mảng việc trùng tên nhãn → Gợi ý nhân sự khớp được kỹ năng với nhãn của công việc.
  INSERT INTO skill(name) SELECT k FROM unnest(ARRAY['Backend','Frontend','Mobile','DevOps','Kiểm thử','Thiết kế']) k
  WHERE NOT EXISTS (SELECT 1 FROM skill x WHERE lower(x.name) = lower(k));
  INSERT INTO label(name) SELECT l FROM unnest(ARRAY['Mobile','DevOps']) l
  WHERE NOT EXISTS (SELECT 1 FROM label x WHERE x.project_id IS NULL AND lower(x.name) = lower(l));
  SELECT array_agg(id) INTO tech_skills FROM skill
  WHERE name IN ('Go','PostgreSQL','React','TypeScript','Docker','Kiểm thử tự động','Scrum','UI/UX');

  -- 150 nhân sự: 10 Manager, 134 Member đang hoạt động, 4 chờ kích hoạt, 2 đã khóa.
  -- nv01–nv26 như bản cũ (4 Manager, 22 khóa, 23–25 chờ); nv27–nv32 Manager; nv149 khóa; nv150 chờ.
  FOR i IN 1..n_staff LOOP
    role_code := CASE WHEN i <= 4 OR i BETWEEN 27 AND 32 THEN 'manager' ELSE 'member' END;
    st := CASE WHEN i BETWEEN 23 AND 25 OR i = 150 THEN 'pending' WHEN i IN (22, 149) THEN 'disabled' ELSE 'active' END;
    IF role_code = 'manager' THEN dep := dep_tech; jt := jt_pm; main_skill := 'Scrum';
    ELSIF i <= 26 THEN
      dep := CASE WHEN i % 3 = 0 THEN dep_qa WHEN i % 3 = 1 THEN dep_be ELSE dep_fe END;
      jt := CASE WHEN i % 3 = 0 THEN jt_qa ELSE jt_dev END;
      main_skill := CASE WHEN i % 3 = 0 THEN 'Kiểm thử' WHEN i % 3 = 1 THEN 'Backend' ELSE 'Frontend' END;
    ELSE
      -- tỉ lệ kiểu công ty phần mềm: Backend 30%, Frontend 25%, Mobile 15%, Kiểm thử 15%, DevOps 7%, BA 8%
      CASE (i * 37) % 100 / 5
        WHEN 0,1,2,3,4,5 THEN dep := dep_be; jt := jt_dev; main_skill := 'Backend';
        WHEN 6,7,8,9,10 THEN dep := dep_fe; jt := jt_dev; main_skill := 'Frontend';
        WHEN 11,12,13 THEN dep := dep_mb; jt := jt_dev; main_skill := 'Mobile';
        WHEN 14,15,16 THEN dep := dep_qa; jt := jt_qa; main_skill := 'Kiểm thử';
        WHEN 17 THEN dep := dep_ops; jt := jt_ops; main_skill := 'DevOps';
        ELSE dep := dep_ba; jt := jt_ba; main_skill := 'Thiết kế';
      END CASE;
    END IF;
    INSERT INTO app_user(email, full_name, role_id, status, password_hash, department_id, job_title_id, created_by,
                         created_at, last_login_at)
    VALUES ('nv' || lpad(i::text, greatest(2, length(i::text)), '0') || '@demo.worktrack.local',
            CASE WHEN i <= array_length(names, 1) THEN names[i]
                 ELSE ho[1 + i % 15] || ' ' || dem[1 + (i / 15) % 12] || ' ' || ten[1 + (i * 7) % 30] END,
            (SELECT id FROM role WHERE code = role_code), st, CASE WHEN st = 'pending' THEN NULL ELSE pw END,
            dep, jt, ceo,
            now() - make_interval(days => 400 - 2 * i), CASE WHEN st = 'active' THEN now() - make_interval(hours => i) END)
    RETURNING id INTO uid;
    -- kỹ năng chính theo mảng việc + 1–3 công nghệ ngẫu nhiên
    INSERT INTO user_skill(user_id, skill_id, level)
    SELECT uid, id, (ARRAY['intermediate','senior'])[1 + floor(random() * 2)::int] FROM skill WHERE name = main_skill;
    INSERT INTO user_skill(user_id, skill_id, level)
    SELECT uid, s, (ARRAY['beginner','intermediate','senior'])[1 + floor(random() * 3)::int]
    FROM unnest(tech_skills) s WHERE random() < 0.3 ON CONFLICT DO NOTHING;
    IF st = 'active' THEN
      IF role_code = 'manager' THEN mgrs := mgrs || uid; ELSE mems := mems || uid; END IF;
    END IF;
  END LOOP;

  -- Dự án lớn của manager@ (GV10): ~60 thành viên, 180 việc. 8 người "quá tải" được giao nhiều việc
  -- gấp ~9 lần người khác, nhiều người khác gần như rảnh → Gợi ý nhân sự phải tránh người quá tải.
  -- member@ có vài việc đang làm.
  pid := pg_temp.make_project('Hệ thống bán hàng đa kênh – Chuỗi bán lẻ Sao Mai',
    'Website, ứng dụng di động và trang quản trị cho chuỗi bán lẻ 40 cửa hàng.', 'in_progress', base_mgr,
    current_date - 45, current_date + 60, 5);
  big_members := base_member || mems[1:59];
  heavy := mems[20:27];
  INSERT INTO project_member(project_id, user_id) SELECT pid, unnest(big_members) ON CONFLICT DO NOTHING;
  total := total + pg_temp.make_tasks(pid, 180, ARRAY[22,10,15,8,45],
    big_members || heavy || heavy || heavy || heavy || heavy || heavy || heavy || heavy);
  pids := pids || pid;

  -- 22 dự án khác: trạng thái đa dạng, manager khác nhau → danh sách dự án (20/trang) có 2 trang
  FOR i IN 1..array_length(pnames, 1) LOOP
    pid := pg_temp.make_project(pnames[i], 'Dự án mẫu số ' || i || ' để thử danh sách, lọc và báo cáo.',
      pstat[i], CASE WHEN i % 3 = 0 THEN base_mgr ELSE mgrs[1 + (i % array_length(mgrs, 1))] END,
      current_date - (20 + i * 3), CASE WHEN i % 4 = 0 THEN NULL ELSE current_date + (10 + i * 5) END,
      CASE WHEN i % 5 = 0 THEN 3 ELSE 5 END);
    INSERT INTO project_member(project_id, user_id)
    SELECT pid, m FROM unnest(mems) m WHERE random() < 10.0 / array_length(mems, 1) ON CONFLICT DO NOTHING; -- ~10 người/dự án
    IF i <= 6 THEN INSERT INTO project_member(project_id, user_id) VALUES (pid, base_member) ON CONFLICT DO NOTHING; END IF;
    IF pstat[i] <> 'new' THEN
      total := total + pg_temp.make_tasks(pid, 4 + floor(random() * 22)::int,
        CASE pstat[i] WHEN 'completed' THEN ARRAY[0,0,0,0,100] WHEN 'cancelled' THEN ARRAY[40,20,20,0,20]
                      ELSE ARRAY[25,15,20,10,30] END,
        (SELECT coalesce(array_agg(user_id), ARRAY[base_member]) FROM project_member
          WHERE project_id = pid AND user_id <> (SELECT manager_id FROM project WHERE id = pid)));
    END IF;
    pids := pids || pid;
  END LOOP;

  -- member@: giờ tuần này ~26h trên các việc đang làm của mình, và đủ thông báo để thử chuông
  INSERT INTO time_log(task_id, user_id, minutes, note, work_date)
  SELECT t.id, base_member, 90 + floor(random() * 150)::int, 'Làm tiếp phần việc trong tuần',
         date_trunc('week', current_date)::date + d
  FROM (SELECT tk.id, tk.project_id FROM task tk JOIN board_column c ON c.id = tk.column_id
        WHERE tk.assignee_id = base_member AND c.status_group = 'in_progress' AND tk.parent_task_id IS NULL
          AND tk.project_id = ANY(pids) LIMIT 3) t,
       generate_series(0, least(4, (current_date - date_trunc('week', current_date)::date))) d;

  INSERT INTO notification(user_id, type, task_id, actor_id, created_at, read_at)
  SELECT base_member, (ARRAY['task_assigned','task_commented','review_rejected'])[1 + floor(random() * 3)::int],
         tk.id, base_mgr, now() - make_interval(hours => g * 5),
         CASE WHEN g > 8 THEN now() - make_interval(hours => g * 5 - 1) END
  FROM generate_series(1, 30) g
  CROSS JOIN LATERAL (SELECT id, project_id FROM task WHERE project_id = ANY(pids) AND parent_task_id IS NULL
                      ORDER BY random() + g * 0 LIMIT 1) tk;

  -- Giữ tổng giờ mỗi người mỗi ngày ≤ 10 giờ (R03 theo ngày) để dữ liệu demo hợp lý.
  UPDATE time_log tl SET minutes = greatest(15, floor(tl.minutes * 600.0 / d.total)::int)
  FROM (SELECT l.user_id, l.work_date, sum(l.minutes) AS total FROM time_log l JOIN task t ON t.id = l.task_id
        WHERE t.project_id = ANY(pids) GROUP BY l.user_id, l.work_date HAVING sum(l.minutes) > 600) d
  WHERE tl.user_id = d.user_id AND tl.work_date = d.work_date
    AND tl.task_id IN (SELECT id FROM task WHERE project_id = ANY(pids));

  RAISE NOTICE 'Demo: % nhân sự, % dự án, % công việc cha.', n_staff, array_length(pids, 1), total;
END $$;

COMMIT;

-- Tóm tắt để in ra màn hình
SELECT 'Nhân sự demo' AS "Mục", count(*)::text AS "Số lượng" FROM app_user WHERE email LIKE '%@demo.worktrack.local'
UNION ALL SELECT 'Dự án demo', count(*)::text FROM project WHERE description LIKE '[Demo]%'
UNION ALL SELECT 'Công việc cha', count(*)::text FROM task t JOIN project p ON p.id = t.project_id
  WHERE p.description LIKE '[Demo]%' AND t.parent_task_id IS NULL
UNION ALL SELECT 'Việc con', count(*)::text FROM task t JOIN project p ON p.id = t.project_id
  WHERE p.description LIKE '[Demo]%' AND t.parent_task_id IS NOT NULL
UNION ALL SELECT 'Log giờ', count(*)::text FROM time_log l JOIN task t ON t.id = l.task_id JOIN project p ON p.id = t.project_id WHERE p.description LIKE '[Demo]%'
UNION ALL SELECT 'Lần nghiệm thu', count(*)::text FROM task_review r JOIN task t ON t.id = r.task_id JOIN project p ON p.id = t.project_id WHERE p.description LIKE '[Demo]%'
UNION ALL SELECT 'Thông báo của member@', count(*)::text FROM notification n JOIN app_user u ON u.id = n.user_id
  WHERE u.email = 'member@worktrack.local';
