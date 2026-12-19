package account_test

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/securetoken"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

var (
	t0      = time.Date(2026, 11, 19, 8, 0, 0, 0, time.UTC)
	errBoom = errors.New("boom")
)

type fakeStore struct {
	created  []account.NewUser
	users    map[uuid.UUID]domain.User
	hashes   map[uuid.UUID][]byte
	err      error
	listSeen domain.PageRequest
	filter   account.UserFilter
	listOut  []domain.User
	skills   map[uuid.UUID][]domain.UserSkill
	updates  []account.ProfileUpdate
	impact   account.UserImpact
	// skillCalls đếm số lần đọc kỹ năng (kiểm tra không N+1).
	skillCalls int
	logs       []activity.Entry
	// revoked: userID đã bị thu hồi toàn bộ refresh token (khóa tài khoản).
	revoked []uuid.UUID
	expires map[uuid.UUID]time.Time
}

func (f *fakeStore) Log(_ context.Context, e activity.Entry) error {
	f.logs = append(f.logs, e)
	return nil
}

// fakeTx chạy fn trên chính fakeStore (không có rollback thật).
type fakeTx struct{ st *fakeStore }

func (t fakeTx) InTx(_ context.Context, fn func(account.UserStore) error) error { return fn(t.st) }

func newStore() *fakeStore {
	return &fakeStore{
		users: map[uuid.UUID]domain.User{}, hashes: map[uuid.UUID][]byte{},
		skills: map[uuid.UUID][]domain.UserSkill{}, expires: map[uuid.UUID]time.Time{},
	}
}

func (f *fakeStore) Create(_ context.Context, u account.NewUser) (uuid.UUID, error) {
	if f.err != nil {
		return uuid.Nil, f.err
	}
	for _, x := range f.users {
		if strings.EqualFold(x.Email, u.Email) {
			return uuid.Nil, domain.ErrEmailTaken
		}
	}
	id := uuid.New()
	f.created = append(f.created, u)
	f.users[id] = domain.User{ID: id, Email: u.Email, FullName: u.FullName, Role: u.Role, Status: domain.UserStatusPending}
	f.hashes[id] = u.ActivationTokenHash
	return id, nil
}

func (f *fakeStore) List(_ context.Context, fl account.UserFilter, p domain.PageRequest) ([]domain.User, int, error) {
	f.listSeen, f.filter = p, fl
	if f.err != nil {
		return nil, 0, f.err
	}
	return f.listOut, len(f.users), nil
}

func (f *fakeStore) GetProfile(ctx context.Context, id uuid.UUID) (domain.User, error) {
	return f.GetByID(ctx, id)
}

func (f *fakeStore) GetImpact(ctx context.Context, id uuid.UUID) (account.UserImpact, error) {
	if _, err := f.GetByID(ctx, id); err != nil {
		return account.UserImpact{}, err
	}
	return f.impact, nil
}

func (f *fakeStore) UpdateProfile(_ context.Context, u account.ProfileUpdate) error {
	if f.err != nil {
		return f.err
	}
	x, ok := f.users[u.ID]
	if !ok {
		return domain.ErrUserNotFound
	}
	f.updates = append(f.updates, u)
	x.FullName, x.Role, x.DepartmentID, x.JobTitleID = u.FullName, u.Role, u.DepartmentID, u.JobTitleID
	f.users[u.ID] = x
	return nil
}

func (f *fakeStore) ReplaceSkills(_ context.Context, id uuid.UUID, skills []domain.UserSkill) error {
	if f.err != nil {
		return f.err
	}
	f.skills[id] = skills
	return nil
}

func (f *fakeStore) SkillsOf(_ context.Context, ids []uuid.UUID) (map[uuid.UUID][]domain.UserSkill, error) {
	f.skillCalls++
	out := map[uuid.UUID][]domain.UserSkill{}
	for _, id := range ids {
		if s, ok := f.skills[id]; ok {
			out[id] = s
		}
	}
	return out, nil
}

func (f *fakeStore) GetByIDForUpdate(ctx context.Context, id uuid.UUID) (domain.User, error) {
	return f.GetByID(ctx, id)
}

func (f *fakeStore) GetByID(_ context.Context, id uuid.UUID) (domain.User, error) {
	if f.err != nil {
		return domain.User{}, f.err
	}
	u, ok := f.users[id]
	if !ok {
		return domain.User{}, domain.ErrUserNotFound
	}
	return u, nil
}

func (f *fakeStore) SetActivationToken(_ context.Context, id uuid.UUID, h []byte, _ time.Time) error {
	f.hashes[id] = h
	return nil
}

func (f *fakeStore) SetPasswordResetToken(_ context.Context, id uuid.UUID, h []byte, exp time.Time) error {
	f.hashes[id], f.expires[id] = h, exp
	return nil
}

type fakeMailer struct {
	sent   []account.ActivationEmail
	resets []account.PasswordResetEmail
	last   account.PasswordResetEmail // ghi cả khi gửi lỗi
	err    error
}

func (m *fakeMailer) SendPasswordReset(_ context.Context, e account.PasswordResetEmail) error {
	m.last = e
	if m.err != nil {
		return m.err
	}
	m.resets = append(m.resets, e)
	return nil
}

func (m *fakeMailer) SendActivation(_ context.Context, e account.ActivationEmail) error {
	if m.err != nil {
		return m.err
	}
	m.sent = append(m.sent, e)
	return nil
}

// fakeSessions ghi lại người bị ngắt WebSocket.
type fakeSessions struct{ disconnected []uuid.UUID }

func (f *fakeSessions) DisconnectUser(id uuid.UUID) int {
	f.disconnected = append(f.disconnected, id)
	return 1
}

func newSvc() (*account.Service, *fakeStore, *fakeMailer) {
	svc, st, m, _ := newSvcWithSessions()
	return svc, st, m
}

func newSvcWithSessions() (*account.Service, *fakeStore, *fakeMailer, *fakeSessions) {
	st, m, ss := newStore(), &fakeMailer{}, &fakeSessions{}
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	return account.NewService(st, fakeTx{st}, m, ss, "http://localhost:5173/", func() time.Time { return t0 }, log), st, m, ss
}

func actor(r domain.Role) authz.Principal { return authz.Principal{UserID: uuid.New(), Role: r} }

func validInput(r domain.Role) account.CreateUserInput {
	return account.CreateUserInput{Email: "  Chi.Le@WorkTrack.local ", FullName: " Lê Thị Chi ", Role: r}
}

func tokenFromLink(t *testing.T, link string) string {
	t.Helper()
	u, err := url.Parse(link)
	if err != nil {
		t.Fatal(err)
	}
	return u.Query().Get("token")
}

func TestCreateUser_AdminCreatesPendingAndSendsEmail_CF01_B7(t *testing.T) {
	svc, st, m := newSvc()
	res, err := svc.CreateUser(context.Background(), actor(domain.RoleAdmin), validInput(domain.RoleMember))
	if err != nil {
		t.Fatal(err)
	}
	if !res.EmailSent || res.User.Status != domain.UserStatusPending || res.User.Email != "chi.le@worktrack.local" || res.User.FullName != "Lê Thị Chi" {
		t.Fatalf("kết quả sai: %+v", res)
	}
	if len(m.sent) != 1 || !strings.HasPrefix(m.sent[0].Link, "http://localhost:5173/activate?token=") {
		t.Fatalf("email sai: %+v", m.sent)
	}
	if !m.sent[0].ExpiresAt.Equal(t0.Add(72 * time.Hour)) {
		t.Fatal("token kích hoạt hiệu lực 72 giờ (B7)")
	}
	raw := tokenFromLink(t, m.sent[0].Link)
	if string(st.created[0].ActivationTokenHash) != string(securetoken.Hash(raw)) {
		t.Fatal("CSDL chỉ lưu hash của token gửi trong email")
	}
}

func TestCreateUser_Forbidden_CF01_B2(t *testing.T) {
	cases := []struct {
		actor domain.Role
		role  domain.Role
		want  error
	}{
		{domain.RoleManager, domain.RoleMember, domain.ErrForbidden},
		{domain.RoleMember, domain.RoleMember, domain.ErrForbidden},
		{domain.RoleAdmin, domain.RoleCEO, domain.ErrForbidden},
		{domain.RoleCEO, domain.RoleCEO, nil},
		{domain.RoleCEO, domain.RoleAdmin, nil},
		{domain.RoleAdmin, domain.RoleManager, nil},
	}
	for _, c := range cases {
		t.Run(string(c.actor)+"->"+string(c.role), func(t *testing.T) {
			svc, st, _ := newSvc()
			_, err := svc.CreateUser(context.Background(), actor(c.actor), validInput(c.role))
			if !errors.Is(err, c.want) {
				t.Fatalf("got %v want %v", err, c.want)
			}
			if c.want != nil && len(st.created) != 0 {
				t.Fatal("không được ghi khi bị từ chối")
			}
		})
	}
}

func TestCreateUser_Validation_CF01(t *testing.T) {
	svc, _, _ := newSvc()
	ctx, a := context.Background(), actor(domain.RoleAdmin)
	in := validInput("boss")
	if _, err := svc.CreateUser(ctx, a, in); !errors.Is(err, domain.ErrInvalidRole) {
		t.Fatalf("role: %v", err)
	}
	for _, name := range []string{"   ", strings.Repeat("a", 101)} {
		in := validInput(domain.RoleMember)
		in.FullName = name
		if _, err := svc.CreateUser(ctx, a, in); !errors.Is(err, domain.ErrInvalidFullName) {
			t.Fatalf("name %q: %v", name, err)
		}
	}
}

func TestCreateUser_DuplicateEmail_CF01(t *testing.T) {
	svc, _, _ := newSvc()
	ctx, a := context.Background(), actor(domain.RoleAdmin)
	if _, err := svc.CreateUser(ctx, a, validInput(domain.RoleMember)); err != nil {
		t.Fatal(err)
	}
	in := validInput(domain.RoleManager)
	in.Email = "CHI.LE@worktrack.local"
	if _, err := svc.CreateUser(ctx, a, in); !errors.Is(err, domain.ErrEmailTaken) {
		t.Fatalf("got %v", err)
	}
}

func TestCreateUser_MailFailureStillCreates_CF01(t *testing.T) {
	svc, st, m := newSvc()
	m.err = errBoom
	res, err := svc.CreateUser(context.Background(), actor(domain.RoleAdmin), validInput(domain.RoleMember))
	if err != nil || res.EmailSent || len(st.created) != 1 {
		t.Fatalf("res=%+v err=%v", res, err)
	}
}

func TestListUsers_CF01(t *testing.T) {
	svc, st, _ := newSvc()
	p := domain.NewPageRequest(2, 10)
	got, err := svc.ListUsers(context.Background(), actor(domain.RoleCEO), account.UserFilter{}, p)
	if err != nil || got.Items == nil || got.Page != 2 || got.PageSize != 10 || st.listSeen != p {
		t.Fatalf("got %+v err %v", got, err)
	}
	if _, err := svc.ListUsers(context.Background(), actor(domain.RoleManager), account.UserFilter{}, p); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("manager: %v", err)
	}
	st.err = errBoom
	if _, err := svc.ListUsers(context.Background(), actor(domain.RoleAdmin), account.UserFilter{}, p); !errors.Is(err, errBoom) {
		t.Fatalf("store: %v", err)
	}
}

func TestResendActivation_NewTokenInvalidatesOld_CF01_B7(t *testing.T) {
	svc, st, m := newSvc()
	ctx, a := context.Background(), actor(domain.RoleAdmin)
	res, _ := svc.CreateUser(ctx, a, validInput(domain.RoleMember))
	if err := svc.ResendActivation(ctx, a, res.User.ID); err != nil {
		t.Fatal(err)
	}
	if len(m.sent) != 2 {
		t.Fatal("phải gửi lại email")
	}
	newTok := tokenFromLink(t, m.sent[1].Link)
	if newTok == tokenFromLink(t, m.sent[0].Link) || string(st.hashes[res.User.ID]) != string(securetoken.Hash(newTok)) {
		t.Fatal("phải thay token mới")
	}
}

func TestResendActivation_Errors_CF01(t *testing.T) {
	svc, st, m := newSvc()
	ctx, a := context.Background(), actor(domain.RoleAdmin)
	if err := svc.ResendActivation(ctx, actor(domain.RoleMember), uuid.New()); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("member: %v", err)
	}
	if err := svc.ResendActivation(ctx, a, uuid.New()); !errors.Is(err, domain.ErrUserNotFound) {
		t.Fatalf("not found: %v", err)
	}
	ceoID, activeID, pendingID := uuid.New(), uuid.New(), uuid.New()
	st.users[ceoID] = domain.User{ID: ceoID, Role: domain.RoleCEO, Status: domain.UserStatusPending}
	st.users[activeID] = domain.User{ID: activeID, Role: domain.RoleMember, Status: domain.UserStatusActive}
	st.users[pendingID] = domain.User{ID: pendingID, Role: domain.RoleMember, Status: domain.UserStatusPending}
	if err := svc.ResendActivation(ctx, a, ceoID); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("admin gửi lại cho CEO: %v", err)
	}
	if err := svc.ResendActivation(ctx, a, activeID); !errors.Is(err, domain.ErrUserAlreadyActive) {
		t.Fatalf("active: %v", err)
	}
	m.err = errBoom
	if err := svc.ResendActivation(ctx, a, pendingID); !errors.Is(err, domain.ErrEmailDeliveryFailed) {
		t.Fatalf("mail: %v", err)
	}
}

func (f *fakeStore) SetStatus(_ context.Context, id uuid.UUID, from, to domain.UserStatus) error {
	u, ok := f.users[id]
	if !ok || u.Status != from {
		return domain.ErrUserStatusTransition
	}
	u.Status = to
	f.users[id] = u
	return nil
}

func (f *fakeStore) CountActiveAdminsForUpdate(_ context.Context) (int, error) {
	n := 0
	for _, u := range f.users {
		if u.Role == domain.RoleAdmin && u.Status == domain.UserStatusActive {
			n++
		}
	}
	return n, nil
}

func (f *fakeStore) RevokeAllRefreshTokens(_ context.Context, userID uuid.UUID, _ time.Time) error {
	f.revoked = append(f.revoked, userID)
	return nil
}
