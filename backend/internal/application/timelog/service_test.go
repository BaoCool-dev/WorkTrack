package timelog_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

var now = time.Date(2026, 11, 27, 3, 0, 0, 0, time.UTC) // 10:00 giờ Việt Nam

type fakeProjects struct {
	pid     uuid.UUID
	manager uuid.UUID
	members map[uuid.UUID]bool
}

func (f *fakeProjects) Get(_ context.Context, actor authz.Principal, id uuid.UUID) (domain.Project, error) {
	if id != f.pid || (actor.Role != domain.RoleCEO && !f.members[actor.UserID]) {
		return domain.Project{}, domain.ErrProjectNotFound
	}
	return domain.Project{ID: id, ManagerID: f.manager}, nil
}

type fakeStore struct {
	tasks  map[uuid.UUID]domain.Task
	doneAt map[uuid.UUID]time.Time
	logs   []domain.TimeLog
	locks  []string
	// lockedIDs: id các công việc đã khóa, theo thứ tự (KPI-02).
	lockedIDs []uuid.UUID
	failNew   bool
	// onLock chạy khi khóa công việc: giả lập thay đổi đồng thời (giao lại việc, kéo sang Done)
	// xảy ra giữa lần kiểm tra trước giao dịch và lần kiểm lại trong giao dịch.
	onLock func()
	// acts là nhật ký thao tác đã ghi (YCPCN-15); rollback cùng logs.
	acts []activity.Entry
	// projectStatus là trạng thái dự án trả về khi khóa (H6); rỗng = dự án đang mở.
	projectStatus domain.ProjectStatus
	// dayLocks đếm số lần khóa (người, ngày) — H1.
	dayLocks int
}

// LockUserDay cộng phút đã log của người đó trong ngày (H1), như truy vấn thật.
func (f *fakeStore) LockUserDay(_ context.Context, userID uuid.UUID, workDate time.Time) (int, error) {
	f.dayLocks++
	total := 0
	for _, l := range f.logs {
		if l.UserID == userID && l.WorkDate.Equal(workDate) {
			total += l.Minutes
		}
	}
	return total, nil
}

func (f *fakeStore) InTx(_ context.Context, fn func(timelog.Store) error) error {
	saved := append([]domain.TimeLog(nil), f.logs...)
	savedActs := append([]activity.Entry(nil), f.acts...)
	if err := fn(f); err != nil {
		f.logs = saved
		f.acts = savedActs
		return err
	}
	return nil
}

func (f *fakeStore) Get(_ context.Context, id uuid.UUID) (domain.Task, error) {
	t, ok := f.tasks[id]
	if !ok {
		return domain.Task{}, domain.ErrTaskNotFound
	}
	// Như task_view.actual_minutes: giờ của chính việc cộng giờ các việc con.
	for _, l := range f.logs {
		if l.TaskID == id || (l.ParentID != nil && *l.ParentID == id) {
			t.ActualMinutes += l.Minutes
		}
	}
	return t, nil
}

func (f *fakeStore) LockProject(_ context.Context, _ uuid.UUID) (domain.LockedProject, error) {
	f.locks = append(f.locks, "project")
	return domain.LockedProject{Status: f.projectStatus}, nil
}

func (f *fakeStore) Lock(_ context.Context, id uuid.UUID) error {
	f.locks = append(f.locks, "task")
	f.lockedIDs = append(f.lockedIDs, id)
	if f.onLock != nil {
		f.onLock()
	}
	if _, ok := f.tasks[id]; !ok {
		return domain.ErrTaskNotFound
	}
	return nil
}

func (f *fakeStore) LastDoneAt(_ context.Context, id uuid.UUID) (*time.Time, error) {
	if t, ok := f.doneAt[id]; ok {
		return &t, nil
	}
	return nil, nil
}

func (f *fakeStore) Create(_ context.Context, l timelog.NewLog) (uuid.UUID, error) {
	if f.failNew {
		return uuid.Nil, errors.New("db down")
	}
	t := f.tasks[l.TaskID]
	f.logs = append(f.logs, domain.TimeLog{
		ID: uuid.New(), TaskID: l.TaskID, ParentID: t.ParentID, ProjectID: l.ProjectID,
		UserID: l.UserID, Minutes: l.Minutes, Note: l.Note, WorkDate: l.WorkDate, CreatedAt: now,
	})
	return f.logs[len(f.logs)-1].ID, nil
}

func (f *fakeStore) GetLog(_ context.Context, id uuid.UUID) (domain.TimeLog, error) {
	for _, l := range f.logs {
		if l.ID == id {
			return l, nil
		}
	}
	return domain.TimeLog{}, domain.ErrTimeLogNotFound
}

func (f *fakeStore) ListLogs(_ context.Context, id uuid.UUID, _ domain.PageRequest) ([]domain.TimeLog, int, error) {
	var out []domain.TimeLog
	for _, l := range f.logs {
		if l.TaskID == id || (l.ParentID != nil && *l.ParentID == id) {
			out = append(out, l)
		}
	}
	return out, len(out), nil
}

func (f *fakeStore) DeleteLog(_ context.Context, id uuid.UUID) error {
	for i, l := range f.logs {
		if l.ID == id {
			f.logs = append(f.logs[:i], f.logs[i+1:]...)
			return nil
		}
	}
	return domain.ErrTimeLogNotFound
}

func (f *fakeStore) Log(_ context.Context, e activity.Entry) error {
	f.acts = append(f.acts, e)
	return nil
}

type fakePub struct{ events []domain.BoardEvent }

func (p *fakePub) Publish(_ context.Context, e domain.BoardEvent) { p.events = append(p.events, e) }

type fixture struct {
	svc                             *timelog.Service
	st                              *fakeStore
	pub                             *fakePub
	pm, assignee, other, outsider   authz.Principal
	ceo                             authz.Principal
	parentID, childID, otherChildID uuid.UUID
}

func setup() fixture {
	pid := uuid.New()
	f := fixture{
		pm:       authz.Principal{UserID: uuid.New(), Role: domain.RoleManager},
		assignee: authz.Principal{UserID: uuid.New(), Role: domain.RoleMember},
		other:    authz.Principal{UserID: uuid.New(), Role: domain.RoleMember},
		outsider: authz.Principal{UserID: uuid.New(), Role: domain.RoleMember},
		ceo:      authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO},
		parentID: uuid.New(), childID: uuid.New(), otherChildID: uuid.New(),
	}
	created := now.Add(-72 * time.Hour)
	a := f.assignee.UserID
	parent := domain.Task{ID: f.parentID, ProjectID: pid, StatusGroup: domain.GroupInProgress, AssigneeID: &a, CreatedAt: created, Version: 3}
	// Con có bản sao người nhận khác (cha vừa được giao lại): quyền phải theo người nhận của cha.
	o := f.other.UserID
	child := domain.Task{ID: f.childID, ProjectID: pid, ParentID: &f.parentID, StatusGroup: domain.GroupTodo, AssigneeID: &o, CreatedAt: created}
	f.st = &fakeStore{
		tasks:  map[uuid.UUID]domain.Task{f.parentID: parent, f.childID: child},
		doneAt: map[uuid.UUID]time.Time{},
	}
	f.pub = &fakePub{}
	projects := &fakeProjects{pid: pid, manager: f.pm.UserID, members: map[uuid.UUID]bool{
		f.pm.UserID: true, f.assignee.UserID: true, f.other.UserID: true,
	}}
	f.svc = timelog.NewService(f.st, f.st, projects, f.pub, func() time.Time { return now })
	return f
}

func (f fixture) setGroup(id uuid.UUID, g domain.StatusGroup, doneAt time.Time) {
	t := f.st.tasks[id]
	t.StatusGroup = g
	f.st.tasks[id] = t
	f.st.doneAt[id] = doneAt
}

func TestCreatePermissions_CF08(t *testing.T) {
	cases := []struct {
		name string
		who  func(fixture) authz.Principal
		task func(fixture) uuid.UUID
		want error
	}{
		{"người nhận ghi việc cha", func(f fixture) authz.Principal { return f.assignee }, func(f fixture) uuid.UUID { return f.parentID }, nil},
		{"người nhận cha ghi việc con", func(f fixture) authz.Principal { return f.assignee }, func(f fixture) uuid.UUID { return f.childID }, nil},
		{"Manager phụ trách", func(f fixture) authz.Principal { return f.pm }, func(f fixture) uuid.UUID { return f.parentID }, nil},
		{"thành viên khác (kể cả bản sao người nhận trên con)", func(f fixture) authz.Principal { return f.other }, func(f fixture) uuid.UUID { return f.childID }, domain.ErrTimeLogNotAllowed},
		{"CEO chỉ xem", func(f fixture) authz.Principal { return f.ceo }, func(f fixture) uuid.UUID { return f.parentID }, domain.ErrForbidden},
		{"ngoài dự án → 404", func(f fixture) authz.Principal { return f.outsider }, func(f fixture) uuid.UUID { return f.parentID }, domain.ErrTaskNotFound},
		{"không tồn tại", func(f fixture) authz.Principal { return f.assignee }, func(fixture) uuid.UUID { return uuid.New() }, domain.ErrTaskNotFound},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := setup()
			l, err := f.svc.Create(context.Background(), c.who(f), c.task(f), timelog.Input{Minutes: 90, Note: "  Viết API  "})
			if !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
			if c.want != nil {
				if len(f.st.logs) != 0 || len(f.pub.events) != 0 {
					t.Fatalf("không được ghi/phát sự kiện khi lỗi")
				}
				return
			}
			if l.Minutes != 90 || l.Note != "Viết API" || l.UserID != c.who(f).UserID {
				t.Fatalf("log = %+v", l)
			}
			if want := time.Date(2026, 11, 27, 0, 0, 0, 0, time.UTC); !l.WorkDate.Equal(want) {
				t.Fatalf("workDate = %v, want hôm nay giờ VN", l.WorkDate)
			}
		})
	}
}

func TestCreatePublishesRootTask_CF08(t *testing.T) {
	f := setup()
	if _, err := f.svc.Create(context.Background(), f.assignee, f.childID, timelog.Input{Minutes: 30, Note: "x"}); err != nil {
		t.Fatal(err)
	}
	if len(f.pub.events) != 1 {
		t.Fatalf("events = %d", len(f.pub.events))
	}
	e := f.pub.events[0]
	if e.Type != domain.EventTaskUpdated || e.TaskID != f.parentID || e.ActorID != f.assignee.UserID || e.Version != 3 {
		t.Fatalf("event = %+v, muốn task.updated cho việc CHA", e)
	}
	if len(f.st.locks) < 2 || f.st.locks[0] != "project" {
		t.Fatalf("phải khóa dự án trước công việc: %v", f.st.locks)
	}
}

func TestCreateValidation_CF08(t *testing.T) {
	future := now.Add(48 * time.Hour)
	beforeCreate := now.Add(-10 * 24 * time.Hour)
	cases := []struct {
		name string
		in   timelog.Input
		want error
	}{
		{"0 phút", timelog.Input{Minutes: 0, Note: "x"}, domain.ErrInvalidLogMinutes},
		{"âm", timelog.Input{Minutes: -5, Note: "x"}, domain.ErrInvalidLogMinutes},
		{"quá 1440", timelog.Input{Minutes: 1441, Note: "x"}, domain.ErrInvalidLogMinutes},
		{"mô tả trống", timelog.Input{Minutes: 10, Note: "   "}, domain.ErrInvalidLogNote},
		{"ngày tương lai", timelog.Input{Minutes: 10, Note: "x", WorkDate: &future}, domain.ErrInvalidLogDate},
		{"trước ngày tạo việc", timelog.Input{Minutes: 10, Note: "x", WorkDate: &beforeCreate}, domain.ErrInvalidLogDate},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := setup()
			if _, err := f.svc.Create(context.Background(), f.assignee, f.parentID, c.in); !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
		})
	}
}

func TestCreateDoneWindow_CF08(t *testing.T) {
	cases := []struct {
		name       string
		task       string // "parent" | "child"
		closeWho   string // việc nào đã Done
		doneBefore time.Duration
		want       error
	}{
		{"cha Done 23 giờ → được", "parent", "parent", 23 * time.Hour, nil},
		{"cha Done đúng 24 giờ → được", "parent", "parent", 24 * time.Hour, nil},
		{"cha Done 25 giờ → chặn", "parent", "parent", 25 * time.Hour, domain.ErrTimeLogClosed},
		{"con Done 25 giờ → chặn", "child", "child", 25 * time.Hour, domain.ErrTimeLogClosed},
		{"log vào con khi cha Done 25 giờ → chặn", "child", "parent", 25 * time.Hour, domain.ErrTimeLogClosed},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := setup()
			ids := map[string]uuid.UUID{"parent": f.parentID, "child": f.childID}
			f.setGroup(ids[c.closeWho], domain.GroupDone, now.Add(-c.doneBefore))
			_, err := f.svc.Create(context.Background(), f.assignee, ids[c.task], timelog.Input{Minutes: 10, Note: "x"})
			if !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
		})
	}
}

// WindowClosed dùng đúng luật 24 giờ như Create để giao diện báo trước (audit r3 dòng 65).
func TestWindowClosed_CF08(t *testing.T) {
	cases := []struct {
		name       string
		task       string
		closeWho   string // "" = không việc nào Done
		doneBefore time.Duration
		want       bool
	}{
		{"chưa Done → mở", "parent", "", 0, false},
		{"cha Done đúng 24 giờ → còn mở", "parent", "parent", 24 * time.Hour, false},
		{"cha Done 25 giờ → khóa", "parent", "parent", 25 * time.Hour, true},
		{"con Done 25 giờ → khóa", "child", "child", 25 * time.Hour, true},
		{"con khi cha Done 25 giờ → khóa", "child", "parent", 25 * time.Hour, true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := setup()
			ids := map[string]uuid.UUID{"parent": f.parentID, "child": f.childID}
			if c.closeWho != "" {
				f.setGroup(ids[c.closeWho], domain.GroupDone, now.Add(-c.doneBefore))
			}
			got, err := f.svc.WindowClosed(context.Background(), f.assignee, ids[c.task])
			if err != nil || got != c.want {
				t.Fatalf("got %v, %v; want %v", got, err, c.want)
			}
		})
	}
}

// Người không xem được dự án không dò được trạng thái việc: 404 như các route khác.
func TestWindowClosed_OutsiderNotFound_CF08(t *testing.T) {
	f := setup()
	if _, err := f.svc.WindowClosed(context.Background(), f.outsider, f.parentID); !errors.Is(err, domain.ErrTaskNotFound) {
		t.Fatalf("err = %v, want ErrTaskNotFound", err)
	}
}

func TestCreateDoneWithoutHistoryUsesUpdatedAt_CF08(t *testing.T) {
	f := setup()
	p := f.st.tasks[f.parentID]
	p.StatusGroup = domain.GroupDone
	p.UpdatedAt = now.Add(-30 * time.Hour)
	f.st.tasks[f.parentID] = p
	if _, err := f.svc.Create(context.Background(), f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"}); !errors.Is(err, domain.ErrTimeLogClosed) {
		t.Fatalf("err = %v, want ErrTimeLogClosed", err)
	}
}

func TestCreateRollbackOnStoreError_CF08(t *testing.T) {
	f := setup()
	f.st.failNew = true
	if _, err := f.svc.Create(context.Background(), f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"}); err == nil {
		t.Fatal("muốn lỗi")
	}
	if len(f.pub.events) != 0 {
		t.Fatal("không phát sự kiện khi giao dịch lỗi")
	}
}

func TestListIncludesChildren_CF08(t *testing.T) {
	f := setup()
	ctx := context.Background()
	for _, id := range []uuid.UUID{f.parentID, f.childID} {
		if _, err := f.svc.Create(ctx, f.assignee, id, timelog.Input{Minutes: 15, Note: "x"}); err != nil {
			t.Fatal(err)
		}
	}
	page, err := f.svc.List(ctx, f.ceo, f.parentID, domain.PageRequest{Page: 1, PageSize: 20})
	if err != nil {
		t.Fatal(err)
	}
	if page.Total != 2 || len(page.Items) != 2 {
		t.Fatalf("page = %+v", page)
	}
	if _, err := f.svc.List(ctx, f.outsider, f.parentID, domain.PageRequest{Page: 1, PageSize: 20}); !errors.Is(err, domain.ErrTaskNotFound) {
		t.Fatalf("outsider err = %v", err)
	}
	empty, err := f.svc.List(ctx, f.other, f.childID, domain.PageRequest{Page: 1, PageSize: 20})
	if err != nil || empty.Items == nil {
		t.Fatalf("items phải là slice rỗng không nil: %v %v", empty.Items, err)
	}
}

func TestDelete_CF08(t *testing.T) {
	ctx := context.Background()
	t.Run("tác giả xóa được, phát sự kiện cho cha", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.childID, timelog.Input{Minutes: 10, Note: "x"})
		f.pub.events = nil
		if err := f.svc.Delete(ctx, f.assignee, l.ID); err != nil {
			t.Fatal(err)
		}
		if len(f.st.logs) != 0 || len(f.pub.events) != 1 || f.pub.events[0].TaskID != f.parentID {
			t.Fatalf("logs=%d events=%+v", len(f.st.logs), f.pub.events)
		}
	})
	t.Run("người khác (kể cả Manager) không xóa", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"})
		if err := f.svc.Delete(ctx, f.pm, l.ID); !errors.Is(err, domain.ErrTimeLogNotAllowed) {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("ngoài dự án → 404", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"})
		if err := f.svc.Delete(ctx, f.outsider, l.ID); !errors.Is(err, domain.ErrTimeLogNotFound) {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("đã Done quá 24 giờ → khóa", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"})
		f.setGroup(f.parentID, domain.GroupDone, now.Add(-25*time.Hour))
		if err := f.svc.Delete(ctx, f.assignee, l.ID); !errors.Is(err, domain.ErrTimeLogClosed) {
			t.Fatalf("err = %v", err)
		}
		if len(f.st.logs) != 1 {
			t.Fatal("không được xóa")
		}
	})
	t.Run("không tồn tại", func(t *testing.T) {
		f := setup()
		if err := f.svc.Delete(ctx, f.assignee, uuid.New()); !errors.Is(err, domain.ErrTimeLogNotFound) {
			t.Fatalf("err = %v", err)
		}
	})
}

// QA bổ sung — biên giá trị đi qua service: dữ liệu biên hợp lệ được lưu đúng nguyên văn [CF-08].
func TestCreateBoundaryValuesStored_CF08(t *testing.T) {
	today := time.Date(2026, 11, 27, 0, 0, 0, 0, time.UTC)
	createdDay := time.Date(2026, 11, 24, 0, 0, 0, 0, time.UTC) // setup: tạo việc lúc now − 72h
	cases := []struct {
		name     string
		in       timelog.Input
		wantNote string
		wantDate time.Time
	}{
		{"1 phút", timelog.Input{Minutes: 1, Note: "x"}, "x", today},
		{"1440 phút", timelog.Input{Minutes: 1440, Note: "x"}, "x", today},
		{"mô tả 500 emoji", timelog.Input{Minutes: 10, Note: strings.Repeat("😀", 500)}, strings.Repeat("😀", 500), today},
		{"HTML giữ nguyên", timelog.Input{Minutes: 10, Note: "<b>đậm</b>"}, "<b>đậm</b>", today},
		{"ngày = hôm nay (biên trên)", timelog.Input{Minutes: 10, Note: "x", WorkDate: &today}, "x", today},
		{"ngày = ngày tạo việc (biên dưới)", timelog.Input{Minutes: 10, Note: "x", WorkDate: &createdDay}, "x", createdDay},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := setup()
			l, err := f.svc.Create(context.Background(), f.assignee, f.parentID, c.in)
			if err != nil {
				t.Fatal(err)
			}
			if l.Minutes != c.in.Minutes || l.Note != c.wantNote || !l.WorkDate.Equal(c.wantDate) {
				t.Fatalf("log = %+v", l)
			}
		})
	}
}

// QA bổ sung — biên ngoài: 501 ký tự, ngày mai (đúng 1 ngày sau hôm nay giờ VN) [CF-08].
func TestCreateValidation_JustOutside_CF08(t *testing.T) {
	tomorrow := time.Date(2026, 11, 28, 0, 0, 0, 0, time.UTC)
	dayBeforeCreated := time.Date(2026, 11, 23, 0, 0, 0, 0, time.UTC)
	cases := []struct {
		name string
		in   timelog.Input
		want error
	}{
		{"mô tả 501 ký tự", timelog.Input{Minutes: 10, Note: strings.Repeat("ệ", 501)}, domain.ErrInvalidLogNote},
		{"mô tả chuỗi rỗng", timelog.Input{Minutes: 10, Note: ""}, domain.ErrInvalidLogNote},
		{"ngày mai", timelog.Input{Minutes: 10, Note: "x", WorkDate: &tomorrow}, domain.ErrInvalidLogDate},
		{"một ngày trước ngày tạo việc", timelog.Input{Minutes: 10, Note: "x", WorkDate: &dayBeforeCreated}, domain.ErrInvalidLogDate},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := setup()
			if _, err := f.svc.Create(context.Background(), f.assignee, f.parentID, c.in); !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
			if len(f.st.logs) != 0 || len(f.pub.events) != 0 {
				t.Fatal("dữ liệu sai không được ghi")
			}
		})
	}
}

// QA bổ sung — quyền được kiểm TRƯỚC dữ liệu: người không có quyền gửi dữ liệu sai vẫn nhận 403/404,
// không lộ luật kiểm tra cho người ngoài [CF-08].
func TestCreate_PermissionCheckedBeforeValidation_CF08(t *testing.T) {
	bad := timelog.Input{Minutes: -1, Note: ""}
	cases := []struct {
		name string
		who  func(fixture) authz.Principal
		want error
	}{
		{"CEO", func(f fixture) authz.Principal { return f.ceo }, domain.ErrForbidden},
		{"Member khác trong dự án", func(f fixture) authz.Principal { return f.other }, domain.ErrTimeLogNotAllowed},
		{"ngoài dự án", func(f fixture) authz.Principal { return f.outsider }, domain.ErrTaskNotFound},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := setup()
			if _, err := f.svc.Create(context.Background(), c.who(f), f.parentID, bad); !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
		})
	}
}

// QA bổ sung — Admin (kể cả nếu bằng cách nào đó xem được dự án) không ghi giờ [CF-08].
func TestCreate_AdminForbidden_CF08(t *testing.T) {
	f := setup()
	admin := authz.Principal{UserID: uuid.New(), Role: domain.RoleAdmin}
	// Cho Admin "xem được" dự án để chắc chắn chặn ở luật vai trò chứ không chỉ ở 404.
	f.svc = timelog.NewService(f.st, f.st, &fakeProjects{
		pid: f.st.tasks[f.parentID].ProjectID, manager: f.pm.UserID,
		members: map[uuid.UUID]bool{admin.UserID: true},
	}, f.pub, func() time.Time { return now })
	if _, err := f.svc.Create(context.Background(), admin, f.parentID, timelog.Input{Minutes: 10, Note: "x"}); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("err = %v, want ErrForbidden", err)
	}
}

// QA bổ sung — kiểm lại trong giao dịch: Manager giao lại việc ngay lúc Member bấm lưu → chặn, không ghi [CF-08].
func TestCreate_ReassignedDuringTx_CF08(t *testing.T) {
	f := setup()
	f.st.onLock = func() {
		p := f.st.tasks[f.parentID]
		o := f.other.UserID
		p.AssigneeID = &o
		f.st.tasks[f.parentID] = p
	}
	if _, err := f.svc.Create(context.Background(), f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"}); !errors.Is(err, domain.ErrTimeLogNotAllowed) {
		t.Fatalf("err = %v, want ErrTimeLogNotAllowed", err)
	}
	if len(f.st.logs) != 0 || len(f.pub.events) != 0 {
		t.Fatal("không được ghi khi người nhận đã đổi")
	}
}

// QA bổ sung — kiểm lại trong giao dịch: việc vừa được kéo sang Done 25 giờ trước (dữ liệu khóa) → 409 [CF-08].
func TestCreate_DoneDuringTx_CF08(t *testing.T) {
	f := setup()
	f.st.onLock = func() { f.setGroup(f.parentID, domain.GroupDone, now.Add(-25*time.Hour)) }
	if _, err := f.svc.Create(context.Background(), f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"}); !errors.Is(err, domain.ErrTimeLogClosed) {
		t.Fatalf("err = %v, want ErrTimeLogClosed", err)
	}
}

// QA bổ sung — chuyển trạng thái: Done > 24h rồi bị từ chối nghiệm thu (về in_progress) → được log lại [CF-08].
func TestCreate_ReopenedAfterDone_CF08(t *testing.T) {
	f := setup()
	f.setGroup(f.parentID, domain.GroupInProgress, now.Add(-72*time.Hour))
	if _, err := f.svc.Create(context.Background(), f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "Làm lại"}); err != nil {
		t.Fatalf("việc đã mở lại phải log được: %v", err)
	}
}

// QA bổ sung — giao dịch lỗi thì không còn dòng log nào [CF-08].
func TestCreateRollback_NoLogLeft_CF08(t *testing.T) {
	f := setup()
	f.st.failNew = true
	_, _ = f.svc.Create(context.Background(), f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"})
	if len(f.st.logs) != 0 {
		t.Fatalf("logs = %d, muốn 0", len(f.st.logs))
	}
}

// QA bổ sung — xóa: CEO không xóa; xóa log của việc con khi cha đã Done > 24h bị khóa;
// Done đúng 24 giờ vẫn xóa được [CF-08].
func TestDelete_MoreCases_CF08(t *testing.T) {
	ctx := context.Background()
	t.Run("CEO không xóa log của người khác", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"})
		if err := f.svc.Delete(ctx, f.ceo, l.ID); !errors.Is(err, domain.ErrTimeLogNotAllowed) {
			t.Fatalf("err = %v", err)
		}
		if len(f.st.logs) != 1 {
			t.Fatal("không được xóa")
		}
	})
	t.Run("log việc con, cha Done 25 giờ → khóa", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.childID, timelog.Input{Minutes: 10, Note: "x"})
		f.setGroup(f.parentID, domain.GroupDone, now.Add(-25*time.Hour))
		if err := f.svc.Delete(ctx, f.assignee, l.ID); !errors.Is(err, domain.ErrTimeLogClosed) {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("Done đúng 24 giờ → vẫn xóa được", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"})
		// KPI-02: còn một dòng giờ khác để việc đã hoàn thành không về 0 giờ.
		if _, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 20, Note: "y"}); err != nil {
			t.Fatal(err)
		}
		f.setGroup(f.parentID, domain.GroupDone, now.Add(-24*time.Hour))
		if err := f.svc.Delete(ctx, f.assignee, l.ID); err != nil {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("xóa hai lần → lần hai 404", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"})
		if err := f.svc.Delete(ctx, f.assignee, l.ID); err != nil {
			t.Fatal(err)
		}
		if err := f.svc.Delete(ctx, f.assignee, l.ID); !errors.Is(err, domain.ErrTimeLogNotFound) {
			t.Fatalf("err = %v", err)
		}
	})
}

// QA bổ sung — Manager ghi bù vào việc con, lịch sử của việc con chỉ gồm log của chính nó [CF-08].
func TestListChildOnlyOwnLogs_CF08(t *testing.T) {
	f := setup()
	ctx := context.Background()
	if _, err := f.svc.Create(ctx, f.pm, f.parentID, timelog.Input{Minutes: 20, Note: "Cha"}); err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.Create(ctx, f.pm, f.childID, timelog.Input{Minutes: 25, Note: "Con"}); err != nil {
		t.Fatal(err)
	}
	page, err := f.svc.List(ctx, f.assignee, f.childID, domain.PageRequest{Page: 1, PageSize: 20})
	if err != nil {
		t.Fatal(err)
	}
	if page.Total != 1 || page.Items[0].Note != "Con" {
		t.Fatalf("lịch sử con = %+v", page)
	}
}

// ---- H1: tổng phút một người trong một ngày tối đa 1440 ----

func TestCreate_DailyLimit_H1(t *testing.T) {
	ctx := context.Background()
	day := time.Date(2026, 11, 26, 0, 0, 0, 0, time.UTC)
	otherDay := day.AddDate(0, 0, -1)
	f := setup()
	// 1000 phút trên việc cha + 440 phút trên việc con = đúng 1440 (biên trên) → được.
	if _, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 1000, Note: "a", WorkDate: &day}); err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.Create(ctx, f.assignee, f.childID, timelog.Input{Minutes: 440, Note: "b", WorkDate: &day}); err != nil {
		t.Fatalf("đúng 1440 phải được: %v", err)
	}
	// Thêm 1 phút cùng ngày → vượt (1441) → chặn, không ghi.
	_, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 1, Note: "c", WorkDate: &day})
	if !errors.Is(err, domain.ErrDailyLogLimit) {
		t.Fatalf("1441 phút trong ngày: err = %v", err)
	}
	if len(f.st.logs) != 2 {
		t.Fatalf("lần vượt giới hạn vẫn bị ghi: %d log", len(f.st.logs))
	}
	// Ngày khác của cùng người → được; cùng ngày nhưng người khác (Manager ghi bù) → được.
	if _, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 1440, Note: "d", WorkDate: &otherDay}); err != nil {
		t.Fatalf("ngày khác: %v", err)
	}
	if _, err := f.svc.Create(ctx, f.pm, f.parentID, timelog.Input{Minutes: 60, Note: "e", WorkDate: &day}); err != nil {
		t.Fatalf("người khác cùng ngày: %v", err)
	}
	// Kiểm diễn ra trong transaction, sau khi khóa (người, ngày): mỗi lần ghi khóa đúng một lần.
	if f.st.dayLocks != 5 {
		t.Fatalf("dayLocks = %d, muốn 5", f.st.dayLocks)
	}
}

// Xóa bớt log trong ngày thì lại log thêm được (tổng tính lại từ dữ liệu, không cộng dồn mãi).
func TestCreate_DailyLimitAfterDelete_H1(t *testing.T) {
	ctx := context.Background()
	day := time.Date(2026, 11, 26, 0, 0, 0, 0, time.UTC)
	f := setup()
	l, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 1440, Note: "a", WorkDate: &day})
	if err != nil {
		t.Fatal(err)
	}
	if err := f.svc.Delete(ctx, f.assignee, l.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 30, Note: "b", WorkDate: &day}); err != nil {
		t.Fatalf("sau khi xóa phải log lại được: %v", err)
	}
}

// ---- H6: dự án đã đóng thì khóa ghi/xóa log giờ ----

func TestClosedProject_TimeLogLocked_H6(t *testing.T) {
	ctx := context.Background()
	for _, status := range []domain.ProjectStatus{domain.ProjectCompleted, domain.ProjectCancelled} {
		t.Run(string(status), func(t *testing.T) {
			f := setup()
			l, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 30, Note: "trước khi đóng"})
			if err != nil {
				t.Fatal(err)
			}
			f.st.projectStatus = status // Manager vừa đóng dự án
			if _, err := f.svc.Create(ctx, f.assignee, f.childID, timelog.Input{Minutes: 10, Note: "x"}); !errors.Is(err, domain.ErrProjectClosed) {
				t.Fatalf("ghi log: err = %v", err)
			}
			if err := f.svc.Delete(ctx, f.assignee, l.ID); !errors.Is(err, domain.ErrProjectClosed) {
				t.Fatalf("xóa log: err = %v", err)
			}
			if len(f.st.logs) != 1 {
				t.Fatalf("log bị đổi khi dự án đã đóng: %d", len(f.st.logs))
			}
			// Xem lịch sử vẫn được.
			if _, err := f.svc.List(ctx, f.assignee, f.parentID, domain.PageRequest{Page: 1, PageSize: 20}); err != nil {
				t.Fatalf("xem log: %v", err)
			}
		})
	}
}

// KPI-02: việc gốc đã hoàn thành phải còn giờ; tính theo tổng của việc gốc và mọi việc con.
func TestDelete_KPI02_LastLogOfDoneTask(t *testing.T) {
	ctx := context.Background()
	for _, c := range []struct {
		name       string
		logOnChild bool
		done       string // "parent" | "child" | ""
		keepOther  bool
		want       error
	}{
		{"dòng cuối ở việc gốc", false, "parent", false, domain.ErrLastTimeLogOnDone},
		{"dòng cuối nằm ở việc con", true, "parent", false, domain.ErrLastTimeLogOnDone},
		{"còn dòng khác ở việc gốc", true, "parent", true, nil},
		{"việc gốc chưa hoàn thành", false, "", false, nil},
		{"chỉ việc con hoàn thành, việc gốc chưa", true, "child", false, nil},
	} {
		t.Run(c.name, func(t *testing.T) {
			f := setup()
			target := f.parentID
			if c.logOnChild {
				target = f.childID
			}
			l, err := f.svc.Create(ctx, f.assignee, target, timelog.Input{Minutes: 10, Note: "x"})
			if err != nil {
				t.Fatal(err)
			}
			if c.keepOther {
				if _, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 1, Note: "y"}); err != nil {
					t.Fatal(err)
				}
			}
			switch c.done {
			case "parent":
				f.setGroup(f.parentID, domain.GroupDone, now.Add(-time.Hour))
			case "child":
				f.setGroup(f.childID, domain.GroupDone, now.Add(-time.Hour))
			}
			logs, acts := len(f.st.logs), len(f.st.acts)
			f.pub.events = nil
			err = f.svc.Delete(ctx, f.assignee, l.ID)
			if !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
			if c.want != nil && (len(f.st.logs) != logs || len(f.st.acts) != acts || len(f.pub.events) != 0) {
				t.Fatal("bị chặn thì không xóa, không ghi nhật ký, không phát sự kiện")
			}
		})
	}
}

// KPI-02: xóa giờ khóa dự án → việc gốc → việc con, cùng thứ tự với kanban.Service.Move.
func TestDelete_KPI02_LocksRootBeforeChild(t *testing.T) {
	f := setup()
	ctx := context.Background()
	l, err := f.svc.Create(ctx, f.assignee, f.childID, timelog.Input{Minutes: 10, Note: "x"})
	if err != nil {
		t.Fatal(err)
	}
	f.st.locks, f.st.lockedIDs = nil, nil
	if err := f.svc.Delete(ctx, f.assignee, l.ID); err != nil {
		t.Fatal(err)
	}
	if len(f.st.locks) == 0 || f.st.locks[0] != "project" ||
		len(f.st.lockedIDs) != 2 || f.st.lockedIDs[0] != f.parentID || f.st.lockedIDs[1] != f.childID {
		t.Fatalf("thứ tự khóa = %v %v", f.st.locks, f.st.lockedIDs)
	}
}
