package account_test

import (
	"context"
	"errors"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/account"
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

// Khóa có hiệu lực ngay: sau khi commit, WebSocket của người bị khóa phải bị ngắt.
func TestLockUser_DisconnectsSessionsAfterCommit_CF01(t *testing.T) {
	svc, st, _, ss := newSvcWithSessions()
	target := seedUser(st, domain.RoleMember)

	if err := svc.LockUser(context.Background(), actor(domain.RoleAdmin), target); err != nil {
		t.Fatalf("LockUser: %v", err)
	}
	if len(ss.disconnected) != 1 || ss.disconnected[0] != target {
		t.Errorf("disconnected = %v, muốn đúng %v", ss.disconnected, target)
	}
}

// Khóa thất bại (tài khoản đã bị khóa) → không được ngắt kết nối của ai.
func TestLockUser_FailedLockKeepsSessions_CF01(t *testing.T) {
	svc, st, _, ss := newSvcWithSessions()
	target := seedUser(st, domain.RoleMember)
	u := st.users[target]
	u.Status = domain.UserStatusDisabled
	st.users[target] = u

	if err := svc.LockUser(context.Background(), actor(domain.RoleAdmin), target); err == nil {
		t.Fatal("muốn lỗi khi khóa tài khoản đã khóa")
	}
	if len(ss.disconnected) != 0 {
		t.Errorf("khóa lỗi vẫn ngắt kết nối: %v", ss.disconnected)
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

// Đường vòng "hạ vai trò rồi khóa": Admin không hạ được Admin khác xuống Member, nên cũng
// không khóa được Admin đó sau bước hạ (luật chỉ tác động vai trò thấp hơn mình).
func TestUpdateUser_DemoteThenLockBlocked_CF01(t *testing.T) {
	ctx := context.Background()
	svc, st, _ := newSvc()
	seedUser(st, domain.RoleAdmin) // còn Admin khác để không vướng luật Admin cuối
	peer := seedUser(st, domain.RoleAdmin)
	admin := actor(domain.RoleAdmin)

	_, err := svc.UpdateUser(ctx, admin, peer, account.UpdateUserInput{FullName: "Phạm Văn Hùng", Role: domain.RoleMember})
	if !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("hạ vai trò Admin khác: err = %v, muốn ErrForbidden", err)
	}
	if err := svc.LockUser(ctx, admin, peer); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("khóa sau khi hạ: err = %v, muốn ErrForbidden", err)
	}
	if u := st.users[peer]; u.Role != domain.RoleAdmin || u.Status != domain.UserStatusActive {
		t.Fatalf("Admin bị đụng tới: %+v", u)
	}
	if len(st.updates) != 0 || len(st.revoked) != 0 {
		t.Fatal("không được ghi gì")
	}
}

// Admin cũng không đổi vai trò CEO khác dù đích là vai trò thấp hơn.
func TestUpdateUser_AdminCannotChangeRoleOfCEO_CF01(t *testing.T) {
	svc, st, _ := newSvc()
	ceo := seedUser(st, domain.RoleCEO)
	_, err := svc.UpdateUser(context.Background(), actor(domain.RoleAdmin), ceo,
		account.UpdateUserInput{FullName: "Ngô Thị Lan", Role: domain.RoleMember})
	if !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("err = %v, muốn ErrForbidden", err)
	}
}

// Hạ vai trò Admin active cuối cùng bị chặn; còn Admin khác thì được.
func TestUpdateUser_DemoteLastActiveAdmin_CF01(t *testing.T) {
	ctx := context.Background()
	ceo := actor(domain.RoleCEO)
	in := account.UpdateUserInput{FullName: "Võ Minh Tâm", Role: domain.RoleManager}

	svc, st, _ := newSvc()
	only := seedUser(st, domain.RoleAdmin)
	if _, err := svc.UpdateUser(ctx, ceo, only, in); !errors.Is(err, domain.ErrLastActiveAdmin) {
		t.Fatalf("Admin cuối: err = %v, muốn ErrLastActiveAdmin", err)
	}
	if st.users[only].Role != domain.RoleAdmin || len(st.updates) != 0 {
		t.Fatal("Admin cuối không được bị hạ")
	}

	seedUser(st, domain.RoleAdmin)
	if _, err := svc.UpdateUser(ctx, ceo, only, in); err != nil {
		t.Fatalf("còn Admin khác: %v", err)
	}
	if st.users[only].Role != domain.RoleManager {
		t.Fatalf("role = %q, muốn manager", st.users[only].Role)
	}
}
