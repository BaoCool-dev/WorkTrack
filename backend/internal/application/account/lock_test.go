package account_test

import (
	"context"
	"errors"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func TestLockUser_RevokesTokensAndLogs_CF01(t *testing.T) {
	svc, st, _ := newSvc()
	target := seedUser(st, domain.RoleMember)
	admin := actor(domain.RoleAdmin)

	if err := svc.LockUser(context.Background(), admin, target); err != nil {
		t.Fatalf("LockUser: %v", err)
	}
	if st.users[target].Status != domain.UserStatusDisabled {
		t.Errorf("status = %q, muốn disabled", st.users[target].Status)
	}
	if len(st.revoked) != 1 || st.revoked[0] != target {
		t.Errorf("revoked = %v, muốn thu hồi token của %v", st.revoked, target)
	}
	if len(st.logs) != 1 || st.logs[0].Action != activity.ActionLock || st.logs[0].EntityID != target {
		t.Errorf("logs = %+v, muốn 1 dòng ActionLock", st.logs)
	}
}

func TestUnlockUser_ActivatesAndLogs_CF01(t *testing.T) {
	svc, st, _ := newSvc()
	target := seedUser(st, domain.RoleMember)
	u := st.users[target]
	u.Status = domain.UserStatusDisabled
	st.users[target] = u

	if err := svc.UnlockUser(context.Background(), actor(domain.RoleAdmin), target); err != nil {
		t.Fatalf("UnlockUser: %v", err)
	}
	if st.users[target].Status != domain.UserStatusActive {
		t.Errorf("status = %q, muốn active", st.users[target].Status)
	}
	if len(st.revoked) != 0 {
		t.Errorf("mở khóa không được thu hồi token: %v", st.revoked)
	}
	if len(st.logs) != 1 || st.logs[0].Action != activity.ActionUnlock {
		t.Errorf("logs = %+v, muốn 1 dòng ActionUnlock", st.logs)
	}
}

func TestLockUser_Rules_CF01(t *testing.T) {
	t.Run("tự khóa chính mình bị chặn", func(t *testing.T) {
		svc, st, _ := newSvc()
		self := seedUser(st, domain.RoleAdmin)
		seedUser(st, domain.RoleAdmin) // còn Admin khác, chỉ luật tự khóa chặn
		p := authz.Principal{UserID: self, Role: domain.RoleAdmin}
		if err := svc.LockUser(context.Background(), p, self); !errors.Is(err, domain.ErrCannotLockSelf) {
			t.Fatalf("err = %v, muốn ErrCannotLockSelf", err)
		}
	})
	t.Run("khóa Admin active cuối cùng bị chặn", func(t *testing.T) {
		svc, st, _ := newSvc()
		last := seedUser(st, domain.RoleAdmin)
		// Chỉ CEO khóa được Admin; khi chỉ còn 1 Admin active thì vẫn bị chặn.
		if err := svc.LockUser(context.Background(), actor(domain.RoleCEO), last); !errors.Is(err, domain.ErrLastActiveAdmin) {
			t.Fatalf("err = %v, muốn ErrLastActiveAdmin", err)
		}
		if st.users[last].Status != domain.UserStatusActive || len(st.logs) != 0 {
			t.Error("bị chặn thì không được đổi status hay ghi log")
		}
	})
	t.Run("tài khoản pending không khóa/mở được", func(t *testing.T) {
		svc, st, _ := newSvc()
		id := seedUser(st, domain.RoleMember)
		u := st.users[id]
		u.Status = domain.UserStatusPending
		st.users[id] = u
		a := actor(domain.RoleAdmin)
		if err := svc.LockUser(context.Background(), a, id); !errors.Is(err, domain.ErrUserStatusTransition) {
			t.Errorf("lock pending: err = %v", err)
		}
		if err := svc.UnlockUser(context.Background(), a, id); !errors.Is(err, domain.ErrUserStatusTransition) {
			t.Errorf("unlock pending: err = %v", err)
		}
	})
	t.Run("CEO khóa/mở được như Admin (B2)", func(t *testing.T) {
		svc, st, _ := newSvc()
		id := seedUser(st, domain.RoleMember)
		a := actor(domain.RoleCEO)
		if err := svc.LockUser(context.Background(), a, id); err != nil {
			t.Fatalf("lock: err = %v", err)
		}
		if err := svc.UnlockUser(context.Background(), a, id); err != nil {
			t.Fatalf("unlock: err = %v", err)
		}
	})
	for _, r := range []domain.Role{domain.RoleManager, domain.RoleMember} { // CEO được khóa/mở như Admin (B2)
		t.Run("không phải Admin/CEO bị từ chối: "+string(r), func(t *testing.T) {
			svc, st, _ := newSvc()
			id := seedUser(st, domain.RoleMember)
			if err := svc.LockUser(context.Background(), actor(r), id); !errors.Is(err, domain.ErrForbidden) {
				t.Errorf("lock: err = %v, muốn ErrForbidden", err)
			}
			if err := svc.UnlockUser(context.Background(), actor(r), id); !errors.Is(err, domain.ErrForbidden) {
				t.Errorf("unlock: err = %v, muốn ErrForbidden", err)
			}
		})
	}
}

// Chỉ khóa/mở được tài khoản có vai trò thấp hơn mình (quyết định 2026-12-12).
func TestLockUser_TargetRole_CF01(t *testing.T) {
	for _, target := range []domain.Role{domain.RoleCEO, domain.RoleAdmin} {
		t.Run("Admin khóa/mở "+string(target)+" bị 403", func(t *testing.T) {
			svc, st, _ := newSvc()
			seedUser(st, domain.RoleAdmin) // đủ Admin để không dính luật Admin cuối cùng
			id := seedUser(st, target)
			if err := svc.LockUser(context.Background(), actor(domain.RoleAdmin), id); !errors.Is(err, domain.ErrForbidden) {
				t.Errorf("lock: err = %v, muốn ErrForbidden", err)
			}
			if st.users[id].Status != domain.UserStatusActive || len(st.logs) != 0 || len(st.revoked) != 0 {
				t.Error("bị chặn thì không được đổi status, thu hồi token hay ghi log")
			}
			u := st.users[id]
			u.Status = domain.UserStatusDisabled
			st.users[id] = u
			if err := svc.UnlockUser(context.Background(), actor(domain.RoleAdmin), id); !errors.Is(err, domain.ErrForbidden) {
				t.Errorf("unlock: err = %v, muốn ErrForbidden", err)
			}
		})
	}
	t.Run("CEO khóa/mở được Admin", func(t *testing.T) {
		svc, st, _ := newSvc()
		seedUser(st, domain.RoleAdmin)
		id := seedUser(st, domain.RoleAdmin)
		ceo := actor(domain.RoleCEO)
		if err := svc.LockUser(context.Background(), ceo, id); err != nil {
			t.Fatalf("lock: %v", err)
		}
		if err := svc.UnlockUser(context.Background(), ceo, id); err != nil {
			t.Fatalf("unlock: %v", err)
		}
	})
	t.Run("CEO khóa được CEO khác", func(t *testing.T) {
		svc, st, _ := newSvc()
		id := seedUser(st, domain.RoleCEO)
		if err := svc.LockUser(context.Background(), actor(domain.RoleCEO), id); err != nil {
			t.Fatalf("lock: %v", err)
		}
	})
	for _, target := range []domain.Role{domain.RoleManager, domain.RoleMember} {
		t.Run("Admin khóa/mở được "+string(target), func(t *testing.T) {
			svc, st, _ := newSvc()
			id := seedUser(st, target)
			a := actor(domain.RoleAdmin)
			if err := svc.LockUser(context.Background(), a, id); err != nil {
				t.Fatalf("lock: %v", err)
			}
			if err := svc.UnlockUser(context.Background(), a, id); err != nil {
				t.Fatalf("unlock: %v", err)
			}
		})
	}
}
