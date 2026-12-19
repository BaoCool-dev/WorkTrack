package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/auth"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/infrastructure/postgres/sqlcgen"
)

// UserRepo cài đặt auth.UserStore và account.UserStore.
type UserRepo struct{ q sqlcgen.Querier }

var (
	_ auth.UserStore    = (*UserRepo)(nil)
	_ account.UserStore = (*UserRepo)(nil)
)

// NewUserRepo tạo UserRepo từ một DBTX (pool hoặc transaction).
func NewUserRepo(db sqlcgen.DBTX) *UserRepo { return &UserRepo{q: sqlcgen.New(db)} }

// Ba truy vấn Get* trả cùng tập cột; sqlc sinh ba kiểu có cấu trúc giống hệt nên đổi kiểu được.
func toUser(r sqlcgen.GetUserByIDRow) domain.User {
	return domain.User{
		ID: r.ID, Email: r.Email, FullName: r.FullName,
		Role: domain.Role(r.RoleCode), Status: domain.UserStatus(r.Status),
		PasswordHash:        r.PasswordHash.String,
		FailedLoginCount:    int(r.FailedLoginCount),
		LockedUntil:         timePtr(r.LockedUntil),
		ActivationExpiresAt: timePtr(r.ActivationExpiresAt),
		LastLoginAt:         timePtr(r.LastLoginAt),
		CreatedAt:           r.CreatedAt.Time,
	}
}

func notFound(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrUserNotFound
	}
	return fmt.Errorf("postgres.UserRepo: %w", err)
}

func (r *UserRepo) GetByID(ctx context.Context, id uuid.UUID) (domain.User, error) {
	row, err := r.q.GetUserByID(ctx, id)
	if err != nil {
		return domain.User{}, notFound(err)
	}
	return toUser(row), nil
}

// GetAuthState đọc trạng thái và vai trò hiện tại trong một truy vấn (middleware xác thực gọi mỗi request).
func (r *UserRepo) GetAuthState(ctx context.Context, id uuid.UUID) (domain.UserStatus, domain.Role, error) {
	row, err := r.q.GetUserStatus(ctx, id)
	if err != nil {
		return "", "", notFound(err)
	}
	role, err := domain.ParseRole(row.RoleCode)
	if err != nil {
		return "", "", err // mã vai trò lạ trong CSDL → 500, không đoán quyền
	}
	return domain.UserStatus(row.Status), role, nil
}

// GetByIDForUpdate đọc và khóa hàng tài khoản; chỉ có nghĩa khi gọi trong transaction.
func (r *UserRepo) GetByIDForUpdate(ctx context.Context, id uuid.UUID) (domain.User, error) {
	row, err := r.q.GetUserByIDForUpdate(ctx, id)
	if err != nil {
		return domain.User{}, notFound(err)
	}
	return toUser(sqlcgen.GetUserByIDRow(row)), nil
}

func (r *UserRepo) GetByEmail(ctx context.Context, email string) (domain.User, error) {
	row, err := r.q.GetUserByEmail(ctx, email)
	if err != nil {
		return domain.User{}, notFound(err)
	}
	return toUser(sqlcgen.GetUserByIDRow(row)), nil
}

func (r *UserRepo) GetByActivationTokenHash(ctx context.Context, h []byte) (domain.User, error) {
	row, err := r.q.GetUserByActivationTokenHash(ctx, h)
	if err != nil {
		return domain.User{}, notFound(err)
	}
	return toUser(sqlcgen.GetUserByIDRow(row)), nil
}

func (r *UserRepo) Activate(ctx context.Context, id uuid.UUID, h []byte, passwordHash string, now time.Time) error {
	n, err := r.q.ActivateUser(ctx, sqlcgen.ActivateUserParams{
		ID: id, TokenHash: h, PasswordHash: pgtype.Text{String: passwordHash, Valid: true}, Now: ts(now),
	})
	if err != nil {
		return fmt.Errorf("postgres.UserRepo.Activate: %w", err)
	}
	if n == 0 {
		return domain.ErrActivationTokenInvalid
	}
	return nil
}

// ResetPassword đổi mật khẩu và thu hồi mọi refresh token trong một câu lệnh (QUYEN-1).
func (r *UserRepo) ResetPassword(ctx context.Context, id uuid.UUID, h []byte, passwordHash string, now time.Time) error {
	_, err := r.q.ResetUserPassword(ctx, sqlcgen.ResetUserPasswordParams{
		ID: id, TokenHash: h, PasswordHash: pgtype.Text{String: passwordHash, Valid: true}, Now: ts(now),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrActivationTokenInvalid
	}
	if err != nil {
		return fmt.Errorf("postgres.UserRepo.ResetPassword: %w", err)
	}
	return nil
}

// RegisterLoginFailure tăng bộ đếm trong một câu UPDATE nên các request song song không ghi đè nhau (B8).
// Không có dòng nào được cập nhật: user không còn → ErrUserNotFound, ngược lại đang khóa → ErrAccountLocked.
func (r *UserRepo) RegisterLoginFailure(ctx context.Context, id uuid.UUID, now time.Time, maxFailures int, lockFor time.Duration) (*time.Time, error) {
	if maxFailures < 1 || maxFailures > domain.MaxFailedLogins {
		return nil, fmt.Errorf("postgres.UserRepo.RegisterLoginFailure: maxFailures %d ngoài khoảng 1..%d", maxFailures, domain.MaxFailedLogins)
	}
	locked, err := r.q.RegisterLoginFailure(ctx, sqlcgen.RegisterLoginFailureParams{
		ID: id, MaxFailures: int32(maxFailures), //nolint:gosec // đã kiểm 1..MaxFailedLogins ở trên
		LockUntil: ts(now.Add(lockFor)), Now: ts(now),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		if _, getErr := r.q.GetUserByID(ctx, id); errors.Is(getErr, pgx.ErrNoRows) {
			return nil, domain.ErrUserNotFound
		}
		return nil, domain.ErrAccountLocked
	}
	if err != nil {
		return nil, fmt.Errorf("postgres.UserRepo.RegisterLoginFailure: %w", err)
	}
	return timePtr(locked), nil
}

// RecordLoginSuccess không cập nhật nếu một request song song vừa khóa tài khoản.
func (r *UserRepo) RecordLoginSuccess(ctx context.Context, id uuid.UUID, at time.Time) error {
	n, err := r.q.RecordLoginSuccess(ctx, sqlcgen.RecordLoginSuccessParams{ID: id, LoggedInAt: ts(at)})
	if err != nil {
		return fmt.Errorf("postgres.UserRepo.RecordLoginSuccess: %w", err)
	}
	if n == 0 {
		return domain.ErrAccountLocked
	}
	return nil
}

func (r *UserRepo) Create(ctx context.Context, u account.NewUser) (uuid.UUID, error) {
	id, err := r.q.CreateUser(ctx, sqlcgen.CreateUserParams{
		Email: u.Email, FullName: u.FullName, RoleCode: string(u.Role),
		ActivationTokenHash: u.ActivationTokenHash, ActivationExpiresAt: ts(u.ActivationExpiresAt),
		CreatedBy:    uuid.NullUUID{UUID: u.CreatedBy, Valid: u.CreatedBy != uuid.Nil},
		DepartmentID: nullUUID(u.DepartmentID), JobTitleID: nullUUID(u.JobTitleID),
	})
	if isUniqueViolation(err) {
		return uuid.Nil, domain.ErrEmailTaken
	}
	if e := orgRefError(err); e != nil {
		return uuid.Nil, e
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("postgres.UserRepo.Create: %w", err)
	}
	return id, nil
}

func (r *UserRepo) List(ctx context.Context, f account.UserFilter, p domain.PageRequest) ([]domain.User, int, error) {
	var search, role, status pgtype.Text
	if f.Search != "" {
		search = text(likeContains(f.Search))
	}
	if f.Role != nil {
		role = text(string(*f.Role))
	}
	if f.Status != nil {
		status = text(string(*f.Status))
	}
	dep, jt := nullUUID(f.DepartmentID), nullUUID(f.JobTitleID)
	total, err := r.q.CountUsers(ctx, sqlcgen.CountUsersParams{
		Search: search, RoleCode: role, Status: status, JobTitleID: jt, DepartmentID: dep,
	})
	if err != nil {
		return nil, 0, fmt.Errorf("postgres.UserRepo.List: count: %w", err)
	}
	rows, err := r.q.ListUsers(ctx, sqlcgen.ListUsersParams{
		Search: search, RoleCode: role, Status: status, JobTitleID: jt, DepartmentID: dep,
		PageLimit: int32(p.PageSize), PageOffset: int32(p.Offset()), //nolint:gosec // PageSize ≤ MaxPageSize; offset giới hạn bởi NewPageRequest
	})
	if err != nil {
		return nil, 0, fmt.Errorf("postgres.UserRepo.List: %w", err)
	}
	out := make([]domain.User, 0, len(rows))
	for _, x := range rows {
		out = append(out, toProfile(sqlcgen.GetUserDetailRow(x)))
	}
	return out, int(total), nil
}

// ListUsers và GetUserDetail trả cùng tập cột nên đổi kiểu được.
func toProfile(x sqlcgen.GetUserDetailRow) domain.User {
	return domain.User{
		ID: x.ID, Email: x.Email, FullName: x.FullName,
		Role: domain.Role(x.RoleCode), Status: domain.UserStatus(x.Status),
		LastLoginAt: timePtr(x.LastLoginAt), CreatedAt: x.CreatedAt.Time,
		DepartmentID: uuidPtr(x.DepartmentID), DepartmentName: x.DepartmentName.String,
		JobTitleID: uuidPtr(x.JobTitleID), JobTitleName: x.JobTitleName.String,
	}
}

func (r *UserRepo) GetProfile(ctx context.Context, id uuid.UUID) (domain.User, error) {
	row, err := r.q.GetUserDetail(ctx, id)
	if err != nil {
		return domain.User{}, notFound(err)
	}
	return toProfile(row), nil
}

// GetImpact đọc khối lượng trước: không có dòng nào nghĩa là không có tài khoản.
func (r *UserRepo) GetImpact(ctx context.Context, id uuid.UUID) (account.UserImpact, error) {
	w, err := r.q.GetUserWorkload(ctx, id)
	if err != nil {
		return account.UserImpact{}, notFound(err)
	}
	rows, err := r.q.ListManagedProjects(ctx, id)
	if err != nil {
		return account.UserImpact{}, fmt.Errorf("postgres.UserRepo.GetImpact: %w", err)
	}
	managed := make([]account.ProjectRef, len(rows))
	for i, p := range rows {
		managed[i] = account.ProjectRef{ID: p.ID, Name: p.Name, Status: domain.ProjectStatus(p.Status)}
	}
	return account.UserImpact{
		ManagedProjects:    managed,
		MemberProjectCount: int(w.MemberProjectCount),
		OpenTaskCount:      int(w.OpenTaskCount),
	}, nil
}

func (r *UserRepo) UpdateProfile(ctx context.Context, u account.ProfileUpdate) error {
	n, err := r.q.UpdateUserProfile(ctx, sqlcgen.UpdateUserProfileParams{
		FullName: u.FullName, RoleCode: string(u.Role),
		DepartmentID: nullUUID(u.DepartmentID), JobTitleID: nullUUID(u.JobTitleID), ID: u.ID,
	})
	if e := orgRefError(err); e != nil {
		return e
	}
	if err != nil {
		return fmt.Errorf("postgres.UserRepo.UpdateProfile: %w", err)
	}
	if n == 0 {
		return domain.ErrUserNotFound
	}
	return nil
}

// orgRefError ánh xạ vi phạm khóa ngoại phòng ban/chức danh khi tạo hoặc sửa tài khoản.
func orgRefError(err error) error {
	switch fkViolation(err) {
	case "fk_app_user_department":
		return domain.ErrDepartmentNotFound
	case "fk_app_user_job_title":
		return domain.ErrJobTitleNotFound
	}
	return nil
}

func (r *UserRepo) ReplaceSkills(ctx context.Context, userID uuid.UUID, skills []domain.UserSkill) error {
	ids := make([]uuid.UUID, len(skills))
	levels := make([]string, len(skills))
	for i, s := range skills {
		ids[i], levels[i] = s.SkillID, string(s.Level)
	}
	err := r.q.ReplaceUserSkills(ctx, sqlcgen.ReplaceUserSkillsParams{UserID: userID, SkillIds: ids, Levels: levels})
	switch fkViolation(err) {
	case "fk_user_skill_skill":
		return domain.ErrSkillNotFound
	case "fk_user_skill_user":
		return domain.ErrUserNotFound
	}
	if err != nil {
		return fmt.Errorf("postgres.UserRepo.ReplaceSkills: %w", err)
	}
	return nil
}

func (r *UserRepo) SkillsOf(ctx context.Context, userIDs []uuid.UUID) (map[uuid.UUID][]domain.UserSkill, error) {
	rows, err := r.q.ListUserSkillsByUserIDs(ctx, userIDs)
	if err != nil {
		return nil, fmt.Errorf("postgres.UserRepo.SkillsOf: %w", err)
	}
	out := make(map[uuid.UUID][]domain.UserSkill, len(userIDs))
	for _, x := range rows {
		out[x.UserID] = append(out[x.UserID], domain.UserSkill{SkillID: x.SkillID, Name: x.Name, Level: domain.SkillLevel(x.Level)})
	}
	return out, nil
}

// Log ghi activity_log bằng cùng DBTX (trong transaction khi repo tạo từ UserTx).
func (r *UserRepo) Log(ctx context.Context, e activity.Entry) error {
	return (&ActivityLogRepo{q: r.q}).Log(ctx, e)
}

// UserTx cài đặt account.Transactor.
type UserTx struct{ db txBeginner }

// NewUserTx tạo UserTx từ pool.
func NewUserTx(db txBeginner) *UserTx { return &UserTx{db: db} }

func (t *UserTx) InTx(ctx context.Context, fn func(account.UserStore) error) error {
	if err := pgx.BeginFunc(ctx, t.db, func(tx pgx.Tx) error { return fn(NewUserRepo(tx)) }); err != nil {
		return fmt.Errorf("user tx: %w", err)
	}
	return nil
}

func (r *UserRepo) SetActivationToken(ctx context.Context, id uuid.UUID, h []byte, exp time.Time) error {
	n, err := r.q.SetActivationToken(ctx, sqlcgen.SetActivationTokenParams{ID: id, TokenHash: h, ExpiresAt: ts(exp)})
	if err != nil {
		return fmt.Errorf("postgres.UserRepo.SetActivationToken: %w", err)
	}
	if n == 0 {
		return domain.ErrUserAlreadyActive
	}
	return nil
}

// SetPasswordResetToken chỉ ghi khi tài khoản đang active (điều kiện nằm trong câu SQL).
func (r *UserRepo) SetPasswordResetToken(ctx context.Context, id uuid.UUID, h []byte, exp time.Time) error {
	n, err := r.q.SetPasswordResetToken(ctx, sqlcgen.SetPasswordResetTokenParams{ID: id, TokenHash: h, ExpiresAt: ts(exp)})
	if err != nil {
		return fmt.Errorf("postgres.UserRepo.SetPasswordResetToken: %w", err)
	}
	if n == 0 {
		return domain.ErrUserNotActive
	}
	return nil
}

func (r *UserRepo) SetStatus(ctx context.Context, id uuid.UUID, from, to domain.UserStatus) error {
	n, err := r.q.SetUserStatus(ctx, sqlcgen.SetUserStatusParams{ID: id, FromStatus: string(from), ToStatus: string(to)})
	if err != nil {
		return fmt.Errorf("postgres.UserRepo.SetStatus: %w", err)
	}
	if n == 0 {
		return domain.ErrUserStatusTransition
	}
	return nil
}

func (r *UserRepo) CountActiveAdminsForUpdate(ctx context.Context) (int, error) {
	n, err := r.q.CountActiveAdminsForUpdate(ctx)
	if err != nil {
		return 0, fmt.Errorf("postgres.UserRepo.CountActiveAdminsForUpdate: %w", err)
	}
	return int(n), nil
}

func (r *UserRepo) RevokeAllRefreshTokens(ctx context.Context, userID uuid.UUID, at time.Time) error {
	if err := r.q.RevokeUserRefreshTokens(ctx, sqlcgen.RevokeUserRefreshTokensParams{UserID: userID, RevokedAt: ts(at)}); err != nil {
		return fmt.Errorf("postgres.UserRepo.RevokeAllRefreshTokens: %w", err)
	}
	return nil
}
