package sprint_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/sprint"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

var fixedNow = time.Date(2026, 12, 21, 3, 0, 0, 0, time.UTC)

// fakeStore mô phỏng repo + transaction: lỗi trong fn → bỏ thay đổi và log (rollback).
type fakeStore struct {
	items         map[uuid.UUID]domain.Sprint
	logs, pending []activity.Entry
	// raceActive: mô phỏng người khác vừa kích hoạt chu kỳ khác — HasActive còn thấy false
	// nhưng chỉ mục duy nhất chặn lúc ghi.
	raceActive bool
}

func newStore() *fakeStore { return &fakeStore{items: map[uuid.UUID]domain.Sprint{}} }

func (f *fakeStore) InTx(_ context.Context, fn func(sprint.Store) error) error {
	snapshot := make(map[uuid.UUID]domain.Sprint, len(f.items))
	for k, v := range f.items {
		snapshot[k] = v
	}
	f.pending = nil
	if err := fn(f); err != nil {
		f.items, f.pending = snapshot, nil
		return err
	}
	f.logs = append(f.logs, f.pending...)
	f.pending = nil
	return nil
}

func (f *fakeStore) Log(_ context.Context, e activity.Entry) error {
	f.pending = append(f.pending, e)
	return nil
}

func (f *fakeStore) Create(_ context.Context, s domain.Sprint) (domain.Sprint, error) {
	s.ID = uuid.New()
	f.items[s.ID] = s
	return s, nil
}

func (f *fakeStore) ListByProject(_ context.Context, pid uuid.UUID) ([]domain.Sprint, error) {
	var out []domain.Sprint
	for _, s := range f.items {
		if s.ProjectID == pid {
			out = append(out, s)
		}
	}
	return out, nil
}

func (f *fakeStore) Get(_ context.Context, pid, id uuid.UUID) (domain.Sprint, error) {
	s, ok := f.items[id]
	if !ok || s.ProjectID != pid {
		return domain.Sprint{}, domain.ErrSprintNotFound
	}
	return s, nil
}

func (f *fakeStore) GetForUpdate(ctx context.Context, pid, id uuid.UUID) (domain.Sprint, error) {
	return f.Get(ctx, pid, id)
}

func (f *fakeStore) HasActive(_ context.Context, pid uuid.UUID) (bool, error) {
	for _, s := range f.items {
		if s.ProjectID == pid && s.Status == domain.SprintActive {
			return true, nil
		}
	}
	return false, nil
}

func (f *fakeStore) SaveStatus(_ context.Context, s domain.Sprint) (domain.Sprint, error) {
	if f.raceActive && s.Status == domain.SprintActive {
		return domain.Sprint{}, domain.ErrSprintAlreadyActive
	}
	f.items[s.ID] = s
	return s, nil
}

// fakeProjects mô phỏng project.Service.Get: chỉ người trong viewers (hoặc CEO) xem được dự án.
type fakeProjects struct {
	p       domain.Project
	viewers map[uuid.UUID]bool
}

func (f fakeProjects) Get(_ context.Context, a authz.Principal, id uuid.UUID) (domain.Project, error) {
	if id != f.p.ID || (a.Role != domain.RoleCEO && !f.viewers[a.UserID]) {
		return domain.Project{}, domain.ErrProjectNotFound
	}
	return f.p, nil
}

var (
	owner        = authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	otherManager = authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	memberIn     = authz.Principal{UserID: uuid.New(), Role: domain.RoleMember}
	memberOut    = authz.Principal{UserID: uuid.New(), Role: domain.RoleMember}
	ceo          = authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO}
	admin        = authz.Principal{UserID: uuid.New(), Role: domain.RoleAdmin}
)

func setup(status domain.ProjectStatus) (*sprint.Service, *fakeStore, uuid.UUID) {
	pid := uuid.New()
	st := newStore()
	pr := fakeProjects{
		p:       domain.Project{ID: pid, ManagerID: owner.UserID, Status: status},
		viewers: map[uuid.UUID]bool{owner.UserID: true, memberIn.UserID: true},
	}
	return sprint.NewService(st, st, pr, func() time.Time { return fixedNow }), st, pid
}

func input(name string) sprint.CreateInput {
	return sprint.CreateInput{Name: name, StartDate: time.Date(2026, 12, 21, 0, 0, 0, 0, time.UTC),
		EndDate: time.Date(2027, 1, 3, 0, 0, 0, 0, time.UTC)}
}

// seed tạo chu kỳ có sẵn với trạng thái cho trước (bỏ qua service).
func seed(st *fakeStore, pid uuid.UUID, status domain.SprintStatus) uuid.UUID {
	id := uuid.New()
	st.items[id] = domain.Sprint{ID: id, ProjectID: pid, Name: "Có sẵn", Status: status}
	return id
}

func TestSprintService_Permissions_CF13(t *testing.T) {
	ctx := context.Background()
	cases := []struct {
		name        string
		actor       authz.Principal
		list, write error
	}{
		{"Manager phụ trách", owner, nil, nil},
		{"Member thuộc dự án: xem được, ghi 403", memberIn, nil, domain.ErrForbidden},
		{"CEO: xem được, ghi 403", ceo, nil, domain.ErrForbidden},
		{"Manager khác: 404", otherManager, domain.ErrProjectNotFound, domain.ErrProjectNotFound},
		{"Member ngoài dự án: 404", memberOut, domain.ErrProjectNotFound, domain.ErrProjectNotFound},
		{"Admin: 404", admin, domain.ErrProjectNotFound, domain.ErrProjectNotFound},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			svc, st, pid := setup(domain.ProjectInProgress)
			planned := seed(st, pid, domain.SprintPlanned)
			if _, err := svc.List(ctx, tc.actor, pid); !errors.Is(err, tc.list) {
				t.Fatalf("List err = %v, want %v", err, tc.list)
			}
			if _, err := svc.Create(ctx, tc.actor, pid, input("Chu kỳ 1")); !errors.Is(err, tc.write) {
				t.Fatalf("Create err = %v, want %v", err, tc.write)
			}
			if _, err := svc.Activate(ctx, tc.actor, pid, planned); !errors.Is(err, tc.write) {
				t.Fatalf("Activate err = %v, want %v", err, tc.write)
			}
			if _, err := svc.Close(ctx, tc.actor, pid, planned); !errors.Is(err, tc.write) {
				t.Fatalf("Close err = %v, want %v", err, tc.write)
			}
			if tc.write != nil && (len(st.logs) != 0 || st.items[planned].Status != domain.SprintPlanned) {
				t.Fatalf("bị từ chối nhưng vẫn ghi: logs=%v status=%s", st.logs, st.items[planned].Status)
			}
		})
	}
}

func TestSprintService_Lifecycle_CF13(t *testing.T) {
	ctx := context.Background()
	svc, st, pid := setup(domain.ProjectInProgress)
	s, err := svc.Create(ctx, owner, pid, input("  Chu kỳ   1 "))
	if err != nil || s.Name != "Chu kỳ 1" || s.Status != domain.SprintPlanned {
		t.Fatalf("Create = %+v, %v", s, err)
	}
	if s, err = svc.Activate(ctx, owner, pid, s.ID); err != nil || s.Status != domain.SprintActive || !s.ActivatedAt.Equal(fixedNow) {
		t.Fatalf("Activate = %+v, %v", s, err)
	}
	if s, err = svc.Close(ctx, owner, pid, s.ID); err != nil || s.Status != domain.SprintClosed || s.ClosedAt == nil {
		t.Fatalf("Close = %+v, %v", s, err)
	}
	if _, err = svc.Activate(ctx, owner, pid, s.ID); !errors.Is(err, domain.ErrSprintInvalidTransition) {
		t.Fatalf("kích hoạt lại chu kỳ đã đóng: err = %v", err)
	}
	if len(st.logs) != 3 {
		t.Fatalf("logs = %d, want 3 (tạo, kích hoạt, kết thúc)", len(st.logs))
	}
	for _, l := range st.logs {
		if l.EntityType != activity.EntitySprint || l.ProjectID == nil || *l.ProjectID != pid || l.EntityID != s.ID {
			t.Fatalf("log sai: %+v", l)
		}
	}
	xs, err := svc.List(ctx, memberIn, pid)
	if err != nil || len(xs) != 1 {
		t.Fatalf("List = %v, %v", xs, err)
	}
}

func TestSprintService_ActivateAlreadyActive_CF13(t *testing.T) {
	ctx := context.Background()
	t.Run("đã có chu kỳ active", func(t *testing.T) {
		svc, st, pid := setup(domain.ProjectInProgress)
		seed(st, pid, domain.SprintActive)
		second := seed(st, pid, domain.SprintPlanned)
		if _, err := svc.Activate(ctx, owner, pid, second); !errors.Is(err, domain.ErrSprintAlreadyActive) {
			t.Fatalf("err = %v, want ErrSprintAlreadyActive", err)
		}
		if st.items[second].Status != domain.SprintPlanned || len(st.logs) != 0 {
			t.Fatal("bị chặn nhưng vẫn ghi")
		}
	})
	t.Run("chu kỳ active ở dự án khác không ảnh hưởng", func(t *testing.T) {
		svc, st, pid := setup(domain.ProjectInProgress)
		seed(st, uuid.New(), domain.SprintActive)
		id := seed(st, pid, domain.SprintPlanned)
		if _, err := svc.Activate(ctx, owner, pid, id); err != nil {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("hai người cùng bấm: chỉ mục chặn lúc ghi", func(t *testing.T) {
		svc, st, pid := setup(domain.ProjectInProgress)
		st.raceActive = true
		id := seed(st, pid, domain.SprintPlanned)
		if _, err := svc.Activate(ctx, owner, pid, id); !errors.Is(err, domain.ErrSprintAlreadyActive) {
			t.Fatalf("err = %v, want ErrSprintAlreadyActive", err)
		}
		if len(st.logs) != 0 {
			t.Fatal("rollback phải bỏ dòng log")
		}
	})
	t.Run("chu kỳ thuộc dự án khác: 404", func(t *testing.T) {
		svc, st, pid := setup(domain.ProjectInProgress)
		id := seed(st, uuid.New(), domain.SprintPlanned)
		if _, err := svc.Activate(ctx, owner, pid, id); !errors.Is(err, domain.ErrSprintNotFound) {
			t.Fatalf("err = %v, want ErrSprintNotFound", err)
		}
	})
}

func TestSprintService_ProjectClosed_CF13(t *testing.T) {
	ctx := context.Background()
	for _, status := range []domain.ProjectStatus{domain.ProjectCompleted, domain.ProjectCancelled} {
		t.Run(string(status), func(t *testing.T) {
			svc, st, pid := setup(status)
			planned := seed(st, pid, domain.SprintPlanned)
			active := seed(st, pid, domain.SprintActive)
			if _, err := svc.Create(ctx, owner, pid, input("Chu kỳ 1")); !errors.Is(err, domain.ErrProjectClosed) {
				t.Fatalf("Create err = %v, want PROJECT_CLOSED", err)
			}
			if _, err := svc.Activate(ctx, owner, pid, planned); !errors.Is(err, domain.ErrProjectClosed) {
				t.Fatalf("Activate err = %v, want PROJECT_CLOSED", err)
			}
			// Kết thúc chu kỳ dở vẫn được, để dự án đóng không còn chu kỳ "đang chạy".
			if _, err := svc.Close(ctx, owner, pid, active); err != nil {
				t.Fatalf("Close err = %v", err)
			}
			if _, err := svc.List(ctx, memberIn, pid); err != nil {
				t.Fatalf("List err = %v", err)
			}
		})
	}
}

func TestSprintService_CreateValidation_CF13(t *testing.T) {
	ctx := context.Background()
	svc, st, pid := setup(domain.ProjectNew)
	in := input("Chu kỳ 1")
	in.EndDate = in.StartDate.AddDate(0, 0, -1)
	if _, err := svc.Create(ctx, owner, pid, in); !errors.Is(err, domain.ErrSprintDatesInvalid) {
		t.Fatalf("err = %v, want ErrSprintDatesInvalid", err)
	}
	if _, err := svc.Create(ctx, owner, pid, input("   ")); !errors.Is(err, domain.ErrSprintNameInvalid) {
		t.Fatalf("err = %v, want ErrSprintNameInvalid", err)
	}
	if len(st.items) != 0 {
		t.Fatal("dữ liệu sai nhưng vẫn lưu")
	}
}
