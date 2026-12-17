package setting_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

type fakeStore struct {
	vals map[string]int
	by   map[string]uuid.UUID
	at   time.Time
	err  error
	sets int
	// running là số dự án chạy dở; runErr giả lập lỗi khi đếm.
	running int
	runErr  error
}

func newStore() *fakeStore {
	return &fakeStore{vals: map[string]int{domain.SettingStoryPointHours: 4}, by: map[string]uuid.UUID{}, at: time.Unix(1700000000, 0)}
}

func (f *fakeStore) GetInt(_ context.Context, key string) (int, time.Time, error) {
	if f.err != nil {
		return 0, time.Time{}, f.err
	}
	return f.vals[key], f.at, nil
}

func (f *fakeStore) SetInt(_ context.Context, key string, v int, by uuid.UUID) error {
	f.sets++
	f.vals[key] = v
	f.by[key] = by
	return nil
}

func (f *fakeStore) CountRunningProjects(context.Context) (int, error) { return f.running, f.runErr }

var (
	admin  = authz.Principal{UserID: uuid.New(), Role: domain.RoleAdmin}
	ceo    = authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO}
	mgr    = authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	member = authz.Principal{UserID: uuid.New(), Role: domain.RoleMember}
)

func TestGet_AnyRole_B1(t *testing.T) {
	s := setting.NewService(newStore())
	for _, p := range []authz.Principal{admin, ceo, mgr, member} {
		got, err := s.Get(context.Background(), p)
		if err != nil || got.HoursPerStoryPoint != 4 || got.UpdatedAt.IsZero() {
			t.Fatalf("%s: %+v %v", p.Role, got, err)
		}
	}
	if _, err := s.Get(context.Background(), authz.Principal{}); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("principal rỗng: %v", err)
	}
}

func TestUpdate_OnlyAdminCEO_Validates_B1(t *testing.T) {
	ctx := context.Background()
	st := newStore()
	s := setting.NewService(st)
	for _, p := range []authz.Principal{mgr, member} {
		if _, err := s.Update(ctx, p, 8); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("%s: %v", p.Role, err)
		}
	}
	for _, v := range []int{0, -1, 41} {
		if _, err := s.Update(ctx, admin, v); !errors.Is(err, domain.ErrInvalidSetting) {
			t.Fatalf("%d: %v", v, err)
		}
	}
	if st.sets != 0 {
		t.Fatal("không được ghi khi bị từ chối/không hợp lệ")
	}
	got, err := s.Update(ctx, ceo, 8)
	if err != nil || got.HoursPerStoryPoint != 8 || st.by[domain.SettingStoryPointHours] != ceo.UserID {
		t.Fatalf("update: %+v %v", got, err)
	}
	h, err := s.HoursPerStoryPoint(ctx)
	if err != nil || h != 8 {
		t.Fatalf("hours: %d %v", h, err)
	}
}

func TestUpdate_LockedWhileProjectsRunning_B1(t *testing.T) {
	errCount := errors.New("count failed")
	tests := []struct {
		name     string
		running  int
		runErr   error
		hours    int
		wantErr  error
		wantSets int
	}{
		{"còn dự án chạy dở thì chặn", 1, nil, 8, domain.ErrSettingProjectsRunning, 0},
		{"không còn dự án chạy dở thì đổi được", 0, nil, 8, nil, 1},
		{"gửi đúng giá trị cũ khi có dự án chạy dở", 2, nil, 4, nil, 0},
		{"giá trị sai báo lỗi giá trị trước", 1, nil, 41, domain.ErrInvalidSetting, 0},
		{"không đếm được thì không ghi", 0, errCount, 8, errCount, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			st := newStore()
			st.running, st.runErr = tt.running, tt.runErr
			got, err := setting.NewService(st).Update(context.Background(), admin, tt.hours)
			if !errors.Is(err, tt.wantErr) || st.sets != tt.wantSets {
				t.Fatalf("err = %v, ghi %d lần; muốn %v, %d lần", err, st.sets, tt.wantErr, tt.wantSets)
			}
			if err == nil && (got.HoursPerStoryPoint != tt.hours || got.RunningProjectCount != tt.running) {
				t.Fatalf("got = %+v", got)
			}
		})
	}
}

func TestHoursPerStoryPoint_WrapsError_B1(t *testing.T) {
	st := newStore()
	st.err = errors.New("boom")
	if _, err := setting.NewService(st).HoursPerStoryPoint(context.Background()); !errors.Is(err, st.err) {
		t.Fatalf("got %v", err)
	}
}
