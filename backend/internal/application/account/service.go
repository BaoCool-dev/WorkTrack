package account

import (
	"context"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/securetoken"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// FullNameMaxRunes giới hạn độ dài họ tên.
const FullNameMaxRunes = 100

// Service cài đặt các use case quản lý tài khoản.
type Service struct {
	users    UserStore
	tx       Transactor
	mailer   Mailer
	sessions SessionCloser
	baseURL  string
	now      func() time.Time
	log      *slog.Logger
}

// SessionCloser ngắt các phiên realtime đang mở của một người (cài đặt: realtime.Hub).
type SessionCloser interface {
	DisconnectUser(userID uuid.UUID) int
}

// NewService tạo Service. baseURL là địa chỉ frontend (vd. http://localhost:5173).
// tx bọc các thao tác ghi cùng activity log trong một transaction (YCPCN-15).
// sessions ngắt WebSocket của người vừa bị khóa.
func NewService(users UserStore, tx Transactor, mailer Mailer, sessions SessionCloser, baseURL string, now func() time.Time, log *slog.Logger) *Service {
	return &Service{users: users, tx: tx, mailer: mailer, sessions: sessions, baseURL: strings.TrimRight(baseURL, "/"), now: now, log: log}
}

// CreateUserInput là dữ liệu Admin nhập.
type CreateUserInput struct {
	Email    string
	FullName string
	Role     domain.Role
	// DepartmentID, JobTitleID tùy chọn (CF-02).
	DepartmentID *uuid.UUID
	JobTitleID   *uuid.UUID
}

// SearchMaxRunes giới hạn độ dài từ khóa tìm kiếm.
const SearchMaxRunes = 100

// CreateUserResult cho biết tài khoản đã tạo và email kích hoạt có gửi được không.
type CreateUserResult struct {
	User      domain.User
	EmailSent bool
}

// CreateUser tạo tài khoản pending và gửi email kích hoạt (B7).
// Lỗi gửi email không làm hỏng việc tạo; Admin có thể gửi lại.
func (s *Service) CreateUser(ctx context.Context, actor authz.Principal, in CreateUserInput) (CreateUserResult, error) {
	if err := authz.Require(actor, authz.ManageUsers); err != nil {
		return CreateUserResult{}, err
	}
	role, err := domain.ParseRole(string(in.Role))
	if err != nil {
		return CreateUserResult{}, err
	}
	if role == domain.RoleCEO {
		if err := authz.Require(actor, authz.AssignCEORole); err != nil {
			return CreateUserResult{}, err
		}
	}
	name, err := normalizeFullName(in.FullName)
	if err != nil {
		return CreateUserResult{}, err
	}
	email := domain.NormalizeEmail(in.Email)

	raw, hash, err := securetoken.New()
	if err != nil {
		return CreateUserResult{}, fmt.Errorf("generate activation token: %w", err)
	}
	now := s.now()
	exp := now.Add(domain.ActivationTokenTTL)
	var id uuid.UUID
	err = s.tx.InTx(ctx, func(st UserStore) error {
		var err error
		id, err = st.Create(ctx, NewUser{
			Email: email, FullName: name, Role: role,
			ActivationTokenHash: hash, ActivationExpiresAt: exp, CreatedBy: actor.UserID,
			DepartmentID: in.DepartmentID, JobTitleID: in.JobTitleID,
		})
		if err != nil {
			return err
		}
		return logUser(ctx, st, actor, activity.ActionCreate, id, email+" ("+string(role)+")")
	})
	if err != nil {
		return CreateUserResult{}, fmt.Errorf("create user: %w", err)
	}
	u := domain.User{
		ID: id, Email: email, FullName: name, Role: role,
		Status: domain.UserStatusPending, ActivationExpiresAt: &exp, CreatedAt: now,
		DepartmentID: in.DepartmentID, JobTitleID: in.JobTitleID, Skills: []domain.UserSkill{},
	}
	sent := true
	if err := s.send(ctx, u, raw, exp); err != nil {
		s.log.WarnContext(ctx, "send activation email failed", "user_id", id, "err", err)
		sent = false
	}
	return CreateUserResult{User: u, EmailSent: sent}, nil
}

// ListUsers trả danh sách tài khoản có lọc và phân trang; kỹ năng của cả trang
// được đọc bằng một truy vấn (không N+1).
func (s *Service) ListUsers(ctx context.Context, actor authz.Principal, f UserFilter, p domain.PageRequest) (domain.Page[domain.User], error) {
	if err := authz.Require(actor, authz.ManageUsers); err != nil {
		return domain.Page[domain.User]{}, err
	}
	f.Search = strings.TrimSpace(f.Search)
	if utf8.RuneCountInString(f.Search) > SearchMaxRunes {
		return domain.Page[domain.User]{}, domain.ErrInvalidSearch
	}
	items, total, err := s.users.List(ctx, f, p)
	if err != nil {
		return domain.Page[domain.User]{}, fmt.Errorf("list users: %w", err)
	}
	if items == nil {
		items = []domain.User{}
	}
	if err := s.attachSkills(ctx, items); err != nil {
		return domain.Page[domain.User]{}, err
	}
	return domain.Page[domain.User]{Items: items, Page: p.Page, PageSize: p.PageSize, Total: total}, nil
}

// GetUser trả hồ sơ một tài khoản kèm phòng ban, chức danh và kỹ năng.
func (s *Service) GetUser(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.User, error) {
	if err := authz.Require(actor, authz.ManageUsers); err != nil {
		return domain.User{}, err
	}
	u, err := s.users.GetProfile(ctx, id)
	if err != nil {
		return domain.User{}, fmt.Errorf("get user: %w", err)
	}
	one := []domain.User{u}
	if err := s.attachSkills(ctx, one); err != nil {
		return domain.User{}, err
	}
	return one[0], nil
}

// GetUserImpact cho biết người này đang giữ bao nhiêu việc, để giao diện cảnh báo trước khi
// đổi vai trò hoặc khóa. Chỉ cung cấp số liệu: UpdateUser và LockUser không chặn theo kết quả này.
func (s *Service) GetUserImpact(ctx context.Context, actor authz.Principal, id uuid.UUID) (UserImpact, error) {
	if err := authz.Require(actor, authz.ManageUsers); err != nil {
		return UserImpact{}, err
	}
	impact, err := s.users.GetImpact(ctx, id)
	if err != nil {
		return UserImpact{}, fmt.Errorf("get user impact: %w", err)
	}
	return impact, nil
}

// UpdateUserInput là phần hồ sơ Admin được sửa. Email không đổi được.
type UpdateUserInput struct {
	FullName     string
	Role         domain.Role
	DepartmentID *uuid.UUID
	JobTitleID   *uuid.UUID
}

// UpdateUser sửa họ tên, vai trò, phòng ban, chức danh.
// Chỉ CEO được đụng tới tài khoản CEO hoặc gán vai trò CEO; không ai tự đổi vai trò của mình.
// Đổi vai trò theo luật "chỉ tác động được người có vai trò thấp hơn mình" (requireLockableRole):
// Admin không đổi được vai trò của Admin hay CEO khác. Hạ vai trò một Admin đang active thì
// phải còn ít nhất một Admin active khác — kiểm trong cùng transaction với khóa hàng.
func (s *Service) UpdateUser(ctx context.Context, actor authz.Principal, id uuid.UUID, in UpdateUserInput) (domain.User, error) {
	if err := authz.Require(actor, authz.ManageUsers); err != nil {
		return domain.User{}, err
	}
	role, err := domain.ParseRole(string(in.Role))
	if err != nil {
		return domain.User{}, err
	}
	name, err := normalizeFullName(in.FullName)
	if err != nil {
		return domain.User{}, err
	}
	if role == domain.RoleCEO {
		if err := authz.Require(actor, authz.AssignCEORole); err != nil {
			return domain.User{}, err
		}
	}
	err = s.tx.InTx(ctx, func(st UserStore) error {
		// Đọc có khóa hàng: vai trò/trạng thái không đổi dưới chân ta cho tới khi commit,
		// nên không lọt trường hợp "hạ vai trò rồi khóa" chen giữa hai bước.
		cur, activeAdmins, err := lockTarget(ctx, st, id)
		if err != nil {
			return err
		}
		if err := requireEditable(actor, cur.Role); err != nil {
			return err
		}
		if role != cur.Role {
			if err := checkRoleChange(actor, cur, role, activeAdmins); err != nil {
				return err
			}
		}
		if err := st.UpdateProfile(ctx, ProfileUpdate{
			ID: id, FullName: name, Role: role, DepartmentID: in.DepartmentID, JobTitleID: in.JobTitleID,
		}); err != nil {
			return err
		}
		detail := "sửa hồ sơ"
		if role != cur.Role {
			detail = "đổi vai trò " + string(cur.Role) + " → " + string(role)
		}
		return logUser(ctx, st, actor, activity.ActionUpdate, id, detail)
	})
	if err != nil {
		return domain.User{}, fmt.Errorf("update user: %w", err)
	}
	return s.GetUser(ctx, actor, id)
}

// checkRoleChange kiểm việc đổi vai trò cur.Role → role (đã biết hai vai trò khác nhau).
// activeAdmins là số Admin active đếm có khóa hàng trong cùng transaction (lockTarget).
func checkRoleChange(actor authz.Principal, cur domain.User, role domain.Role, activeAdmins int) error {
	if cur.ID == actor.UserID {
		return domain.ErrCannotChangeOwnRole
	}
	// Admin chỉ đổi vai trò người thấp hơn mình: không đụng Admin/CEO khác.
	if err := requireLockableRole(actor, cur.Role); err != nil {
		return err
	}
	if cur.Role == domain.RoleAdmin && cur.Status == domain.UserStatusActive {
		// Hạ Admin active cuối cùng thì không còn ai quản trị tài khoản thường ngày.
		if activeAdmins <= 1 {
			return domain.ErrLastActiveAdmin
		}
	}
	return nil
}

// SetUserSkills thay toàn bộ hồ sơ kỹ năng của một người (Beginner/Intermediate/Senior).
func (s *Service) SetUserSkills(ctx context.Context, actor authz.Principal, id uuid.UUID, in []domain.UserSkillInput) ([]domain.UserSkill, error) {
	if err := authz.Require(actor, authz.ManageUsers); err != nil {
		return nil, err
	}
	skills, err := domain.ValidateUserSkills(in)
	if err != nil {
		return nil, err
	}
	if _, err := s.targetUser(ctx, actor, id); err != nil {
		return nil, err
	}
	if err := s.users.ReplaceSkills(ctx, id, skills); err != nil {
		return nil, fmt.Errorf("replace skills: %w", err)
	}
	u, err := s.GetUser(ctx, actor, id)
	if err != nil {
		return nil, err
	}
	return u.Skills, nil
}

// targetUser đọc tài khoản sắp bị sửa; tài khoản CEO chỉ CEO được sửa.
func (s *Service) targetUser(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.User, error) {
	u, err := s.users.GetByID(ctx, id)
	if err != nil {
		return domain.User{}, fmt.Errorf("get user: %w", err)
	}
	if err := requireEditable(actor, u.Role); err != nil {
		return domain.User{}, err
	}
	return u, nil
}

// requireEditable: tài khoản CEO chỉ CEO được sửa.
func requireEditable(actor authz.Principal, target domain.Role) error {
	if target == domain.RoleCEO {
		return authz.Require(actor, authz.AssignCEORole)
	}
	return nil
}

func (s *Service) attachSkills(ctx context.Context, users []domain.User) error {
	if len(users) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, len(users))
	for i, u := range users {
		ids[i] = u.ID
	}
	byUser, err := s.users.SkillsOf(ctx, ids)
	if err != nil {
		return fmt.Errorf("load skills: %w", err)
	}
	for i := range users {
		if sk := byUser[users[i].ID]; sk != nil {
			users[i].Skills = sk
		} else {
			users[i].Skills = []domain.UserSkill{}
		}
	}
	return nil
}

// normalizeFullName đưa về Unicode NFC rồi gộp khoảng trắng, cùng cách với domain.NormalizeOrgName.
func normalizeFullName(raw string) (string, error) {
	name := strings.Join(strings.Fields(norm.NFC.String(raw)), " ")
	if name == "" || utf8.RuneCountInString(name) > FullNameMaxRunes {
		return "", domain.ErrInvalidFullName
	}
	return name, nil
}

// ResendActivation cấp token mới (token cũ mất hiệu lực) và gửi lại email.
func (s *Service) ResendActivation(ctx context.Context, actor authz.Principal, id uuid.UUID) error {
	if err := authz.Require(actor, authz.ManageUsers); err != nil {
		return err
	}
	u, err := s.users.GetByID(ctx, id)
	if err != nil {
		return fmt.Errorf("get user: %w", err)
	}
	if u.Role == domain.RoleCEO {
		if err := authz.Require(actor, authz.AssignCEORole); err != nil {
			return err
		}
	}
	if u.Status != domain.UserStatusPending {
		return domain.ErrUserAlreadyActive
	}
	raw, hash, err := securetoken.New()
	if err != nil {
		return fmt.Errorf("generate activation token: %w", err)
	}
	exp := s.now().Add(domain.ActivationTokenTTL)
	if err := s.users.SetActivationToken(ctx, id, hash, exp); err != nil {
		return fmt.Errorf("set activation token: %w", err)
	}
	if err := s.send(ctx, u, raw, exp); err != nil {
		s.log.WarnContext(ctx, "resend activation email failed", "user_id", id, "err", err)
		return domain.ErrEmailDeliveryFailed
	}
	return nil
}

// SendPasswordReset gửi link đặt lại mật khẩu cho một tài khoản đang active (QUYEN-1). Chỉ gửi được cho
// vai trò thấp hơn mình (requireLockableRole). Mật khẩu và phiên cũ giữ nguyên tới khi người dùng đặt
// xong mật khẩu mới (auth.Activate). Không ghi token hay link vào log.
func (s *Service) SendPasswordReset(ctx context.Context, actor authz.Principal, id uuid.UUID) error {
	if err := authz.Require(actor, authz.ManageUsers); err != nil {
		return err
	}
	raw, hash, err := securetoken.New()
	if err != nil {
		return fmt.Errorf("generate password reset token: %w", err)
	}
	exp := s.now().Add(domain.ActivationTokenTTL)
	var u domain.User
	err = s.tx.InTx(ctx, func(st UserStore) error {
		var err error
		if u, err = st.GetByIDForUpdate(ctx, id); err != nil {
			return err
		}
		if err := requireLockableRole(actor, u.Role); err != nil {
			return err
		}
		if u.Status != domain.UserStatusActive {
			return domain.ErrUserNotActive
		}
		if err := st.SetPasswordResetToken(ctx, id, hash, exp); err != nil {
			return err
		}
		return logUser(ctx, st, actor, activity.ActionUpdate, id, "yêu cầu đặt lại mật khẩu")
	})
	if err != nil {
		return fmt.Errorf("send password reset: %w", err)
	}
	// Gửi SAU khi commit: không giữ khóa hàng trong lúc chờ máy chủ thư.
	if err := s.mailer.SendPasswordReset(ctx, PasswordResetEmail{
		To: u.Email, FullName: u.FullName, ExpiresAt: exp, Link: s.passwordLink(raw),
	}); err != nil {
		s.log.WarnContext(ctx, "send password reset email failed", "user_id", id, "err", err)
		return domain.ErrEmailDeliveryFailed
	}
	return nil
}

func (s *Service) send(ctx context.Context, u domain.User, raw string, exp time.Time) error {
	return s.mailer.SendActivation(ctx, ActivationEmail{
		To: u.Email, FullName: u.FullName, ExpiresAt: exp, Link: s.passwordLink(raw),
	})
}

// passwordLink là trang đặt mật khẩu, dùng chung cho kích hoạt và đặt lại mật khẩu.
func (s *Service) passwordLink(raw string) string {
	return s.baseURL + "/activate?token=" + url.QueryEscape(raw)
}

// logUser ghi nhật ký quản lý tài khoản (YCPCN-15); không thuộc dự án nên ProjectID nil.
// Gọi BÊN TRONG InTx nên rollback thì không còn dòng log.
func logUser(ctx context.Context, st UserStore, actor authz.Principal, action activity.Action, userID uuid.UUID, detail string) error {
	return st.Log(ctx, activity.Entry{
		ActorID: actor.UserID, Action: action, EntityType: activity.EntityUser,
		EntityID: userID, Detail: detail,
	})
}

// LockUser khóa tài khoản đang active (CF-01). Admin/CEO, chỉ khóa vai trò thấp hơn mình
// (requireLockableRole); không tự khóa mình; luôn giữ ít nhất
// một Admin active (CEO vẫn mở khóa được, nhưng việc quản trị tài khoản thường ngày
// thuộc Admin nên không để hệ thống rơi về 0 Admin). Khóa xong thu hồi mọi refresh token để
// người bị khóa bị đăng xuất ngay — đăng nhập mới đã bị chặn ở auth vì status = disabled.
func (s *Service) LockUser(ctx context.Context, actor authz.Principal, id uuid.UUID) error {
	if err := authz.Require(actor, authz.LockUsers); err != nil {
		return err
	}
	if id == actor.UserID {
		return domain.ErrCannotLockSelf
	}
	err := s.tx.InTx(ctx, func(st UserStore) error {
		u, activeAdmins, err := lockTarget(ctx, st, id)
		if err != nil {
			return err
		}
		if err := requireLockableRole(actor, u.Role); err != nil {
			return err
		}
		if u.Status != domain.UserStatusActive {
			return domain.ErrUserStatusTransition
		}
		if u.Role == domain.RoleAdmin && activeAdmins <= 1 {
			return domain.ErrLastActiveAdmin
		}
		if err := st.SetStatus(ctx, id, domain.UserStatusActive, domain.UserStatusDisabled); err != nil {
			return err
		}
		if err := st.RevokeAllRefreshTokens(ctx, id, s.now()); err != nil {
			return err
		}
		return logUser(ctx, st, actor, activity.ActionLock, id, "khóa tài khoản")
	})
	if err != nil {
		return err
	}
	// Chỉ ngắt SAU khi commit: nếu transaction lỗi thì tài khoản chưa bị khóa, không được đá người ta ra.
	// Ngắt xong, client kết nối lại sẽ bị ws handler chặn vì status đã là disabled.
	s.sessions.DisconnectUser(id)
	return nil
}

// lockTarget khóa tập Admin active rồi mới khóa hàng tài khoản đích, trả kèm số Admin active.
//
// Vì sao thứ tự này: nếu khóa hàng đích trước rồi mới đếm FOR UPDATE, hai người khóa hai
// Admin cùng lúc sẽ mỗi bên giữ một hàng và chờ hàng của bên kia → Postgres báo deadlock
// (test tích hợp TestAccountLock_ConcurrentLastAdmins_CF01 đã bắt được). Khóa tập Admin
// trước (theo id, cùng thứ tự ở mọi transaction) thì bên sau chỉ phải chờ, rồi đếm lại
// thấy còn 1 Admin và bị chặn đúng luật.
func lockTarget(ctx context.Context, st UserStore, id uuid.UUID) (domain.User, int, error) {
	n, err := st.CountActiveAdminsForUpdate(ctx)
	if err != nil {
		return domain.User{}, 0, err
	}
	u, err := st.GetByIDForUpdate(ctx, id)
	if err != nil {
		return domain.User{}, 0, err
	}
	return u, n, nil
}

// requireLockableRole (dùng cho khóa/mở, đổi vai trò, gửi link đặt lại mật khẩu): chỉ khóa/mở được tài khoản có vai trò thấp hơn mình
// (quyết định người dùng 2026-12-12). CEO khóa/mở được mọi vai trò, kể cả CEO
// khác; Admin chỉ khóa/mở được Manager và Member. Vì sao: khóa thì thu hồi
// token ngay, nếu Admin khóa được CEO hay Admin khác thì một Admin có thể
// đẩy người ngang hoặc cao hơn ra khỏi hệ thống.
func requireLockableRole(actor authz.Principal, target domain.Role) error {
	if actor.Role == domain.RoleCEO {
		return nil
	}
	if target == domain.RoleCEO || target == domain.RoleAdmin {
		return domain.ErrForbidden
	}
	return nil
}

// UnlockUser mở khóa tài khoản đang disabled về active (CF-01). Admin và CEO,
// theo luật vai trò ở requireLockableRole.
func (s *Service) UnlockUser(ctx context.Context, actor authz.Principal, id uuid.UUID) error {
	if err := authz.Require(actor, authz.LockUsers); err != nil {
		return err
	}
	return s.tx.InTx(ctx, func(st UserStore) error {
		// SetStatus chỉ đổi khi đang disabled; pending/active -> ErrUserStatusTransition.
		u, err := st.GetByIDForUpdate(ctx, id)
		if err != nil {
			return err
		}
		if err := requireLockableRole(actor, u.Role); err != nil {
			return err
		}
		if err := st.SetStatus(ctx, id, domain.UserStatusDisabled, domain.UserStatusActive); err != nil {
			return err
		}
		return logUser(ctx, st, actor, activity.ActionUnlock, id, "mở khóa tài khoản")
	})
}
