-- name: CreateUser :one
INSERT INTO app_user (email, full_name, role_id, activation_token_hash, activation_expires_at, created_by,
                      department_id, job_title_id)
VALUES (
    @email,
    @full_name,
    (SELECT r.id FROM role r WHERE r.code = @role_code),
    @activation_token_hash,
    @activation_expires_at,
    sqlc.narg(created_by),
    sqlc.narg(department_id),
    sqlc.narg(job_title_id)
)
RETURNING id;

-- name: GetUserByID :one
SELECT u.id, u.email, u.full_name, r.code AS role_code, u.status, u.password_hash,
       u.failed_login_count, u.locked_until, u.activation_expires_at, u.last_login_at, u.created_at
FROM app_user u
JOIN role r ON r.id = u.role_id
WHERE u.id = @id;

-- name: GetUserStatus :one
-- Truy vấn nhỏ cho middleware xác thực: mỗi request kiểm lại tài khoản còn active không và
-- vai trò hiện tại, để khóa tài khoản / đổi vai trò có hiệu lực ngay chứ không chờ access token hết hạn.
SELECT u.status, r.code AS role_code
FROM app_user u
JOIN role r ON r.id = u.role_id
WHERE u.id = @id;

-- name: GetUserByIDForUpdate :one
-- Đọc tài khoản đích và khóa hàng tới hết transaction: khóa/mở/đổi vai trò cùng lúc
-- trên một người thì bên sau phải chờ và đọc lại trạng thái mới nhất.
SELECT u.id, u.email, u.full_name, r.code AS role_code, u.status, u.password_hash,
       u.failed_login_count, u.locked_until, u.activation_expires_at, u.last_login_at, u.created_at
FROM app_user u
JOIN role r ON r.id = u.role_id
WHERE u.id = @id
FOR UPDATE OF u;

-- name: GetUserByEmail :one
SELECT u.id, u.email, u.full_name, r.code AS role_code, u.status, u.password_hash,
       u.failed_login_count, u.locked_until, u.activation_expires_at, u.last_login_at, u.created_at
FROM app_user u
JOIN role r ON r.id = u.role_id
WHERE lower(u.email) = lower(@email);

-- name: GetUserByActivationTokenHash :one
SELECT u.id, u.email, u.full_name, r.code AS role_code, u.status, u.password_hash,
       u.failed_login_count, u.locked_until, u.activation_expires_at, u.last_login_at, u.created_at
FROM app_user u
JOIN role r ON r.id = u.role_id
WHERE u.activation_token_hash = @token_hash;

-- name: ActivateUser :execrows
-- Chỉ kích hoạt khi token còn đúng (tránh dùng một token hai lần đồng thời).
UPDATE app_user
SET status = 'active',
    password_hash = @password_hash,
    activation_token_hash = NULL,
    activation_expires_at = NULL,
    failed_login_count = 0,
    locked_until = NULL,
    updated_at = now()
WHERE id = @id AND activation_token_hash = @token_hash AND status = 'pending'
  AND activation_expires_at > @now;

-- name: ResetUserPassword :one
-- Đặt lại mật khẩu bằng link (QUYEN-1): tài khoản active dùng lại cột activation_token_hash.
-- Đổi mật khẩu và thu hồi mọi refresh token trong MỘT câu lệnh nên không thể chỉ xong một nửa.
-- Không có dòng nào = token sai, đã dùng, hết hạn, hoặc tài khoản không active.
WITH target AS (
    UPDATE app_user
    SET password_hash = @password_hash,
        activation_token_hash = NULL,
        activation_expires_at = NULL,
        failed_login_count = 0,
        locked_until = NULL,
        updated_at = now()
    WHERE app_user.id = @id AND activation_token_hash = @token_hash AND status = 'active'
      AND activation_expires_at > @now
    RETURNING app_user.id
), revoked AS (
    UPDATE refresh_token
    SET revoked_at = @now
    WHERE user_id IN (SELECT target.id FROM target) AND revoked_at IS NULL
)
SELECT target.id FROM target;

-- name: SetActivationToken :execrows
UPDATE app_user
SET activation_token_hash = @token_hash,
    activation_expires_at = @expires_at,
    updated_at = now()
WHERE id = @id AND status = 'pending';

-- name: SetPasswordResetToken :execrows
-- QUYEN-1: gắn token đặt lại mật khẩu cho tài khoản active; token cũ bị thay nên link cũ mất hiệu lực.
UPDATE app_user
SET activation_token_hash = @token_hash,
    activation_expires_at = @expires_at,
    updated_at = now()
WHERE id = @id AND status = 'active';

-- name: RegisterLoginFailure :one
-- B8: tăng bộ đếm NGUYÊN TỬ (không đọc–sửa–ghi ở Go) để request song song không vượt được khóa.
-- Lần sai thứ @max_failures khóa tới @lock_until và đặt lại bộ đếm. Vế phải SET đọc giá trị cũ của hàng.
-- Đang khóa tại @now → không cập nhật (0 dòng): lần sai trong lúc khóa không cộng dồn, không gia hạn khóa.
UPDATE app_user
SET failed_login_count = CASE WHEN failed_login_count + 1 >= @max_failures::int THEN 0
                              ELSE failed_login_count + 1 END,
    locked_until = CASE WHEN failed_login_count + 1 >= @max_failures::int THEN @lock_until::timestamptz
                        ELSE locked_until END,
    updated_at = now()
WHERE id = @id AND (locked_until IS NULL OR locked_until <= @now::timestamptz)
RETURNING locked_until;

-- name: RecordLoginSuccess :execrows
-- Không ghi nếu một request song song vừa khóa tài khoản (0 dòng → coi như đang khóa).
UPDATE app_user
SET failed_login_count = 0,
    locked_until = NULL,
    last_login_at = @logged_in_at,
    updated_at = now()
WHERE id = @id AND (locked_until IS NULL OR locked_until <= @logged_in_at);

-- name: UpsertSeedUser :one
-- Chỉ dùng cho make seed (môi trường dev).
INSERT INTO app_user (email, full_name, role_id, status, password_hash)
VALUES (@email, @full_name, (SELECT r.id FROM role r WHERE r.code = @role_code), 'active', @password_hash)
ON CONFLICT (lower(email)) DO UPDATE
SET full_name = EXCLUDED.full_name,
    role_id = EXCLUDED.role_id,
    status = 'active',
    password_hash = EXCLUDED.password_hash,
    failed_login_count = 0,
    locked_until = NULL,
    activation_token_hash = NULL,
    activation_expires_at = NULL,
    updated_at = now()
RETURNING id;

-- name: ListUsers :many
-- B9: phân trang offset; mới tạo trước. CF-02: lọc theo từ khóa (họ tên/email), vai trò, trạng thái,
-- chức danh và phòng ban (gồm cả phòng ban con). @search là mẫu ILIKE đã thoát ký tự ở Go.
WITH RECURSIVE dept_scope AS (
    SELECT d.id FROM department d WHERE d.id = sqlc.narg(department_id)::uuid
    UNION -- UNION (không ALL): tự dừng nếu cây lỡ có vòng
    SELECT c.id FROM department c JOIN dept_scope s ON c.parent_id = s.id
)
SELECT u.id, u.email, u.full_name, r.code AS role_code, u.status, u.last_login_at, u.created_at,
       u.department_id, d.name AS department_name, u.job_title_id, j.name AS job_title_name
FROM app_user u
JOIN role r ON r.id = u.role_id
LEFT JOIN department d ON d.id = u.department_id
LEFT JOIN job_title j ON j.id = u.job_title_id
WHERE (sqlc.narg(search)::text IS NULL
       OR u.full_name ILIKE sqlc.narg(search)::text ESCAPE '\'
       OR u.email ILIKE sqlc.narg(search)::text ESCAPE '\')
  AND (sqlc.narg(role_code)::text IS NULL OR r.code = sqlc.narg(role_code)::text)
  AND (sqlc.narg(status)::text IS NULL OR u.status = sqlc.narg(status)::text)
  AND (sqlc.narg(job_title_id)::uuid IS NULL OR u.job_title_id = sqlc.narg(job_title_id)::uuid)
  AND (sqlc.narg(department_id)::uuid IS NULL OR u.department_id IN (SELECT id FROM dept_scope))
ORDER BY u.created_at DESC, u.id
LIMIT @page_limit OFFSET @page_offset;

-- name: CountUsers :one
WITH RECURSIVE dept_scope AS (
    SELECT d.id FROM department d WHERE d.id = sqlc.narg(department_id)::uuid
    UNION -- UNION (không ALL): tự dừng nếu cây lỡ có vòng
    SELECT c.id FROM department c JOIN dept_scope s ON c.parent_id = s.id
)
SELECT count(*)
FROM app_user u
JOIN role r ON r.id = u.role_id
WHERE (sqlc.narg(search)::text IS NULL
       OR u.full_name ILIKE sqlc.narg(search)::text ESCAPE '\'
       OR u.email ILIKE sqlc.narg(search)::text ESCAPE '\')
  AND (sqlc.narg(role_code)::text IS NULL OR r.code = sqlc.narg(role_code)::text)
  AND (sqlc.narg(status)::text IS NULL OR u.status = sqlc.narg(status)::text)
  AND (sqlc.narg(job_title_id)::uuid IS NULL OR u.job_title_id = sqlc.narg(job_title_id)::uuid)
  AND (sqlc.narg(department_id)::uuid IS NULL OR u.department_id IN (SELECT id FROM dept_scope));

-- name: GetUserDetail :one
-- CF-02: một tài khoản kèm phòng ban/chức danh (cùng tập cột với ListUsers).
SELECT u.id, u.email, u.full_name, r.code AS role_code, u.status, u.last_login_at, u.created_at,
       u.department_id, d.name AS department_name, u.job_title_id, j.name AS job_title_name
FROM app_user u
JOIN role r ON r.id = u.role_id
LEFT JOIN department d ON d.id = u.department_id
LEFT JOIN job_title j ON j.id = u.job_title_id
WHERE u.id = @id;

-- name: ListManagedProjects :many
-- CF-02: mọi dự án người này phụ trách (gồm dự án đã đóng), để cảnh báo trước khi đổi vai trò/khóa
-- và để chuyển người phụ trách (A1).
-- Đặt ở app_user.sql vì trả lời câu hỏi về một tài khoản và do UserRepo dùng.
SELECT p.id, p.name, p.status
FROM project p
WHERE p.manager_id = @user_id
ORDER BY p.name, p.id;

-- name: GetUserWorkload :one
-- CF-02: khối lượng trong các dự án còn hoạt động. Không có dòng nào = không có tài khoản.
-- open_task_count đếm cả công việc cha lẫn con vì con cũng có người nhận riêng.
SELECT
  (SELECT count(*)
   FROM project_member pm
   JOIN project p ON p.id = pm.project_id
   WHERE pm.user_id = u.id
     AND p.status IN ('new', 'in_progress', 'paused')) AS member_project_count,
  (SELECT count(*)
   FROM task t
   JOIN board_column c ON c.id = t.column_id
   JOIN project p ON p.id = t.project_id
   WHERE t.assignee_id = u.id
     AND c.status_group <> 'done'
     AND p.status IN ('new', 'in_progress', 'paused')) AS open_task_count
FROM app_user u
WHERE u.id = @user_id;

-- name: UpdateUserProfile :execrows
-- CF-02: email không sửa được sau khi tạo (mục C).
UPDATE app_user
SET full_name = @full_name,
    role_id = (SELECT r.id FROM role r WHERE r.code = @role_code),
    department_id = sqlc.narg(department_id),
    job_title_id = sqlc.narg(job_title_id),
    updated_at = now()
WHERE app_user.id = @id;

-- name: SetSeedUserOrg :exec
-- Chỉ dùng cho make seed.
UPDATE app_user
SET department_id = sqlc.narg(department_id), job_title_id = sqlc.narg(job_title_id), updated_at = now()
WHERE id = @id;

-- name: SetUserStatus :execrows
-- CF-01 khóa/mở: chỉ chuyển active <-> disabled; 0 dòng = trạng thái hiện tại không khớp @from_status.
-- Xóa luôn link đặt lại mật khẩu đang chờ: khóa rồi mở khóa thì link cũ không dùng lại được (QUYEN-1).
UPDATE app_user
SET status = @to_status::text,
    activation_token_hash = NULL,
    activation_expires_at = NULL,
    updated_at = now()
WHERE id = @id
  AND status = @from_status::text
  AND @from_status::text IN ('active', 'disabled')
  AND @to_status::text IN ('active', 'disabled');

-- name: CountActiveAdminsForUpdate :one
-- Khóa hàng các Admin đang active để hai người khóa/hạ vai trò hai Admin cùng lúc không làm còn 0 Admin.
-- ORDER BY id: mọi transaction khóa theo cùng một thứ tự nên không deadlock.
SELECT count(*)
FROM (
    SELECT u.id
    FROM app_user u
    JOIN role r ON r.id = u.role_id
    WHERE r.code = 'admin' AND u.status = 'active'
    ORDER BY u.id
    FOR UPDATE OF u
) a;
