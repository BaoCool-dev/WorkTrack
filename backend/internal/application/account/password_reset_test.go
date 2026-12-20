package account_test

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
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

// QUYEN-1: ai gửi được link cho ai — cùng luật "vai trò thấp hơn mình" với khóa tài khoản.
func TestSendPasswordReset_RoleMatrix_CF01(t *testing.T) {
	allowed := map[domain.Role][]domain.Role{
		domain.RoleAdmin:   {domain.RoleManager, domain.RoleMember},
		domain.RoleCEO:     {domain.RoleAdmin, domain.RoleManager, domain.RoleMember, domain.RoleCEO},
		domain.RoleManager: nil,
		domain.RoleMember:  nil,
	}
	for from, targets := range allowed {
		for _, to := range domain.Roles {
			t.Run(string(from)+"->"+string(to), func(t *testing.T) {
				svc, st, m := newSvc()
				id := seedUser(st, to)
				want := domain.ErrForbidden
				for _, r := range targets {
					if r == to {
						want = nil
					}
				}
				if err := svc.SendPasswordReset(context.Background(), actor(from), id); !errors.Is(err, want) {
					t.Fatalf("got %v, want %v", err, want)
				}
				if want != nil && (len(m.resets) != 0 || st.hashes[id] != nil || len(st.logs) != 0) {
					t.Fatal("bị từ chối thì không được tạo token, ghi log hay gửi email")
				}
			})
		}
	}
}

// Gửi cho chính mình: Admin bị chặn (ngang vai trò), CEO được.
func TestSendPasswordReset_Self_CF01(t *testing.T) {
	for role, want := range map[domain.Role]error{domain.RoleAdmin: domain.ErrForbidden, domain.RoleCEO: nil} {
		svc, st, _ := newSvc()
		self := authz.Principal{UserID: seedUser(st, role), Role: role}
		if err := svc.SendPasswordReset(context.Background(), self, self.UserID); !errors.Is(err, want) {
			t.Errorf("%s: got %v, want %v", role, err, want)
		}
	}
}

func TestSendPasswordReset_NotActive_CF01(t *testing.T) {
	for _, status := range []domain.UserStatus{domain.UserStatusPending, domain.UserStatusDisabled} {
		svc, st, m := newSvc()
		id := seedUser(st, domain.RoleMember)
		u := st.users[id]
		u.Status = status
		st.users[id] = u
		if err := svc.SendPasswordReset(context.Background(), actor(domain.RoleAdmin), id); !errors.Is(err, domain.ErrUserNotActive) {
			t.Errorf("%s: got %v, want ErrUserNotActive", status, err)
		}
		if len(m.resets) != 0 || st.hashes[id] != nil {
			t.Errorf("%s: không được tạo token hay gửi email", status)
		}
	}
	svc, _, _ := newSvc()
	if err := svc.SendPasswordReset(context.Background(), actor(domain.RoleAdmin), uuid.New()); !errors.Is(err, domain.ErrUserNotFound) {
		t.Errorf("không tồn tại: %v", err)
	}
}

func TestSendPasswordReset_NewLinkInvalidatesOld_CF01(t *testing.T) {
	svc, st, m := newSvc()
	id := seedUser(st, domain.RoleMember)
	for range 2 {
		if err := svc.SendPasswordReset(context.Background(), actor(domain.RoleAdmin), id); err != nil {
			t.Fatal(err)
		}
	}
	if len(m.resets) != 2 || len(m.sent) != 0 {
		t.Fatalf("muốn 2 email đặt lại, 0 email kích hoạt: %d, %d", len(m.resets), len(m.sent))
	}
	first, last := m.resets[0], m.resets[1]
	if !strings.HasPrefix(last.Link, "http://localhost:5173/activate?token=") || last.To != st.users[id].Email {
		t.Fatalf("email sai: %+v", last)
	}
	if want := t0.Add(72 * time.Hour); !last.ExpiresAt.Equal(want) || !st.expires[id].Equal(want) {
		t.Fatalf("hạn 72 giờ: email %v, CSDL %v", last.ExpiresAt, st.expires[id])
	}
	raw := tokenFromLink(t, last.Link)
	if raw == tokenFromLink(t, first.Link) || !bytes.Equal(st.hashes[id], securetoken.Hash(raw)) {
		t.Fatal("chỉ link mới nhất dùng được, CSDL chỉ giữ hash")
	}
	if len(st.revoked) != 0 {
		t.Fatal("gửi link chưa được đăng xuất người dùng")
	}
}

func TestSendPasswordReset_MailFailure_CF01(t *testing.T) {
	svc, st, m := newSvc()
	id := seedUser(st, domain.RoleMember)
	m.err = errBoom
	if err := svc.SendPasswordReset(context.Background(), actor(domain.RoleAdmin), id); !errors.Is(err, domain.ErrEmailDeliveryFailed) {
		t.Fatalf("got %v, want ErrEmailDeliveryFailed", err)
	}
}

// YCPCN-15 + QUYEN-1: có dấu vết ai gửi, nhưng activity_log và log máy chủ không chứa token hay link,
// kể cả khi gửi email lỗi.
func TestSendPasswordReset_LogsActivity_YCPCN15(t *testing.T) {
	for _, mailErr := range []error{nil, errBoom} {
		st, m, logs := newStore(), &fakeMailer{err: mailErr}, &bytes.Buffer{}
		svc := account.NewService(st, fakeTx{st}, m, &fakeSessions{}, "http://localhost:5173", func() time.Time { return t0 },
			slog.New(slog.NewJSONHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug})))
		id, admin := seedUser(st, domain.RoleMember), actor(domain.RoleAdmin)
		_ = svc.SendPasswordReset(context.Background(), admin, id)

		if len(st.logs) != 1 || st.logs[0].Action != activity.ActionUpdate || st.logs[0].EntityID != id || st.logs[0].ActorID != admin.UserID {
			t.Fatalf("logs = %+v, muốn 1 dòng ActionUpdate", st.logs)
		}
		if mailErr != nil && logs.Len() == 0 {
			t.Error("gửi email lỗi phải có dòng log máy chủ")
		}
		raw := tokenFromLink(t, m.last.Link)
		if raw == "" {
			t.Fatal("không bắt được token để kiểm")
		}
		for _, text := range []string{st.logs[0].Detail, logs.String()} {
			if strings.Contains(text, raw) || strings.Contains(text, "/activate") || strings.Contains(text, "token=") {
				t.Errorf("log chứa token hoặc link: %s", text)
			}
		}
	}
}
