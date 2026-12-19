// Package account: Admin/CEO quản lý tài khoản người dùng (CF-01).
package account

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// NewUser là dữ liệu để tạo một tài khoản chờ kích hoạt.
type NewUser struct {
	Email               string
	FullName            string
	Role                domain.Role
	ActivationTokenHash []byte
	ActivationExpiresAt time.Time
	CreatedBy           uuid.UUID
	DepartmentID        *uuid.UUID
	JobTitleID          *uuid.UUID
}

// UserFilter lọc danh sách tài khoản (CF-02). Trường nil/rỗng = không lọc.
type UserFilter struct {
	// Search khớp một phần họ tên hoặc email, không phân biệt hoa thường.
	Search string
	Role   *domain.Role
	Status *domain.UserStatus
	// DepartmentID gồm cả phòng ban con.
	DepartmentID *uuid.UUID
	JobTitleID   *uuid.UUID
}

// ProfileUpdate là dữ liệu hồ sơ được phép sửa (email chỉ đọc).
type ProfileUpdate struct {
	ID           uuid.UUID
	FullName     string
	Role         domain.Role
	DepartmentID *uuid.UUID
	JobTitleID   *uuid.UUID
}

// ProjectRef là dự án rút gọn để hiển thị tên và trạng thái.
type ProjectRef struct {
	ID     uuid.UUID
	Name   string
	Status domain.ProjectStatus
}

// UserImpact là những gì bị ảnh hưởng nếu đổi vai trò hoặc khóa một người.
// Hai số đếm chỉ tính dự án còn hoạt động (new, in_progress, paused).
type UserImpact struct {
	// ManagedProjects gồm cả dự án đã đóng, vì dự án đã đóng vẫn chuyển người phụ trách được (A1).
	ManagedProjects []ProjectRef
	// MemberProjectCount tính cả dự án người này phụ trách.
	MemberProjectCount int
	OpenTaskCount      int
}

// Transactor chạy fn trong một transaction; ghi tài khoản và activity log cùng commit/rollback.
type Transactor interface {
	InTx(ctx context.Context, fn func(UserStore) error) error
}

// UserStore là port lưu tài khoản.
type UserStore interface {
	// Logger ghi activity_log trong cùng transaction với thao tác ghi.
	activity.Logger
	// Create trả domain.ErrEmailTaken khi email đã tồn tại (không phân biệt hoa thường),
	// domain.ErrDepartmentNotFound / domain.ErrJobTitleNotFound khi tham chiếu không tồn tại.
	Create(ctx context.Context, u NewUser) (uuid.UUID, error)
	List(ctx context.Context, f UserFilter, p domain.PageRequest) ([]domain.User, int, error)
	// GetProfile như GetByID nhưng kèm tên phòng ban, chức danh (không kèm kỹ năng).
	GetProfile(ctx context.Context, id uuid.UUID) (domain.User, error)
	// GetImpact trả domain.ErrUserNotFound khi không có tài khoản.
	GetImpact(ctx context.Context, id uuid.UUID) (UserImpact, error)
	// UpdateProfile trả domain.ErrUserNotFound, ErrDepartmentNotFound, ErrJobTitleNotFound.
	UpdateProfile(ctx context.Context, u ProfileUpdate) error
	// ReplaceSkills thay toàn bộ hồ sơ kỹ năng; trả domain.ErrSkillNotFound khi kỹ năng không tồn tại.
	ReplaceSkills(ctx context.Context, userID uuid.UUID, skills []domain.UserSkill) error
	// SkillsOf đọc kỹ năng của nhiều người trong một truy vấn.
	SkillsOf(ctx context.Context, userIDs []uuid.UUID) (map[uuid.UUID][]domain.UserSkill, error)
	// GetByID trả domain.ErrUserNotFound khi không có.
	GetByID(ctx context.Context, id uuid.UUID) (domain.User, error)
	// GetByIDForUpdate đọc tài khoản đích và khóa hàng tới hết transaction.
	GetByIDForUpdate(ctx context.Context, id uuid.UUID) (domain.User, error)
	// SetActivationToken trả domain.ErrUserAlreadyActive khi tài khoản không còn ở trạng thái pending.
	SetActivationToken(ctx context.Context, id uuid.UUID, hash []byte, expiresAt time.Time) error
	// SetPasswordResetToken thay token đặt lại mật khẩu của tài khoản active (link cũ mất hiệu lực);
	// trả domain.ErrUserNotActive khi tài khoản không active.
	SetPasswordResetToken(ctx context.Context, id uuid.UUID, hash []byte, expiresAt time.Time) error
	// SetStatus chuyển from -> to (chỉ active <-> disabled); trả domain.ErrUserStatusTransition
	// khi trạng thái hiện tại không phải from.
	SetStatus(ctx context.Context, id uuid.UUID, from, to domain.UserStatus) error
	// CountActiveAdminsForUpdate đếm Admin đang active và khóa các hàng đó tới hết transaction.
	CountActiveAdminsForUpdate(ctx context.Context) (int, error)
	// RevokeAllRefreshTokens thu hồi mọi refresh token còn hiệu lực của người dùng.
	RevokeAllRefreshTokens(ctx context.Context, userID uuid.UUID, at time.Time) error
}

// ActivationEmail là nội dung email kích hoạt.
type ActivationEmail struct {
	To        string
	FullName  string
	Link      string
	ExpiresAt time.Time
}

// PasswordResetEmail là nội dung email đặt lại mật khẩu. Không có trường mật khẩu: người dùng tự đặt qua link.
type PasswordResetEmail struct {
	To        string
	FullName  string
	Link      string
	ExpiresAt time.Time
}

// Mailer là port gửi email.
type Mailer interface {
	SendActivation(ctx context.Context, m ActivationEmail) error
	SendPasswordReset(ctx context.Context, m PasswordResetEmail) error
}
