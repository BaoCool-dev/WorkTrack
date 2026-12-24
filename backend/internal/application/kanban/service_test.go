package kanban_test

import (
	"context"
	"errors"
	"sort"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/kanban"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// ---- giả lập ----

type fakeProjects struct {
	projects map[uuid.UUID]domain.Project
	members  map[uuid.UUID]map[uuid.UUID]bool
}

func (f *fakeProjects) Get(_ context.Context, actor authz.Principal, id uuid.UUID) (domain.Project, error) {
	p, ok := f.projects[id]
	if !ok {
		return domain.Project{}, domain.ErrProjectNotFound
	}
	if actor.Role == domain.RoleCEO || f.members[id][actor.UserID] {
		return p, nil
	}
	return domain.Project{}, domain.ErrProjectNotFound
}

type transition struct {
	from, to uuid.UUID
	role     domain.TransitionRole
}

type fakeStore struct {
	tasks       map[uuid.UUID]domain.Task
	groups      map[uuid.UUID]map[uuid.UUID]domain.StatusGroup // project → column → group
	rules       map[transition]bool
	history     []kanban.MoveRecord
	projectLock int
	projects    map[uuid.UUID]domain.Project // dùng chung map với fakeProjects
	logs        []activity.Entry
	names       map[uuid.UUID]string // column → tên, dùng cho nhật ký chuyển cột
}

func (f *fakeStore) InTx(_ context.Context, fn func(kanban.Store) error) error {
	snap := map[uuid.UUID]domain.Task{}
	for k, v := range f.tasks {
		snap[k] = v
	}
	hist, nl := len(f.history), len(f.logs)
	if err := fn(f); err != nil {
		f.tasks, f.history, f.logs = snap, f.history[:hist], f.logs[:nl]
		return err
	}
	return nil
}

func (f *fakeStore) Get(_ context.Context, id uuid.UUID) (domain.Task, error) {
	t, ok := f.tasks[id]
	if !ok {
		return domain.Task{}, domain.ErrTaskNotFound
	}
	return t, nil
}

func (f *fakeStore) ListBoard(_ context.Context, pid uuid.UUID, _ int) ([]domain.Task, error) {
	out := []domain.Task{}
	for _, t := range f.tasks {
		if t.ProjectID == pid && t.ParentID == nil {
			out = append(out, t)
		}
	}
	return out, nil
}

func (f *fakeStore) LockProject(_ context.Context, pid uuid.UUID) (domain.LockedProject, error) {
	f.projectLock++
	p, ok := f.projects[pid]
	if !ok {
		return domain.LockedProject{}, domain.ErrProjectNotFound
	}
	return domain.LockedProject{ManagerID: p.ManagerID, WIPLimit: p.WIPLimit, Status: p.Status}, nil
}

func (f *fakeStore) Lock(_ context.Context, id uuid.UUID) error {
	if _, ok := f.tasks[id]; !ok {
		return domain.ErrTaskNotFound
	}
	return nil
}

func (f *fakeStore) ColumnName(_ context.Context, pid, cid uuid.UUID) (string, error) {
	if _, ok := f.groups[pid][cid]; !ok {
		return "", domain.ErrColumnNotFound
	}
	return f.names[cid], nil
}

func (f *fakeStore) ColumnGroup(_ context.Context, pid, cid uuid.UUID) (domain.StatusGroup, error) {
	g, ok := f.groups[pid][cid]
	if !ok {
		return "", domain.ErrColumnNotFound
	}
	return g, nil
}

func (f *fakeStore) TransitionAllowed(_ context.Context, _ uuid.UUID, from, to uuid.UUID, role domain.TransitionRole) (bool, error) {
	return f.rules[transition{from, to, role}], nil
}

func (f *fakeStore) CountProjectWIP(_ context.Context, pid, uid uuid.UUID) (int, error) {
	n := 0
	for _, t := range f.tasks {
		if t.ProjectID == pid && t.ParentID == nil && t.AssigneeID != nil && *t.AssigneeID == uid &&
			t.StatusGroup == domain.GroupInProgress {
			n++
		}
	}
	return n, nil
}

func (f *fakeStore) MoveColumn(_ context.Context, id, cid uuid.UUID, version int) error {
	t := f.tasks[id]
	if t.Version != version {
		return domain.ErrTaskVersionConflict
	}
	t.ColumnID, t.StatusGroup, t.Version = cid, f.groups[t.ProjectID][cid], t.Version+1
	f.tasks[id] = t
	return nil
}

func (f *fakeStore) ColumnTaskIDs(_ context.Context, pid, cid uuid.UUID) ([]uuid.UUID, error) {
	var ts []domain.Task
	for _, t := range f.tasks {
		if t.ProjectID == pid && t.ColumnID == cid && t.ParentID == nil {
			ts = append(ts, t)
		}
	}
	sort.Slice(ts, func(i, j int) bool { return ts[i].Position < ts[j].Position })
	ids := make([]uuid.UUID, 0, len(ts))
	for _, t := range ts {
		ids = append(ids, t.ID)
	}
	return ids, nil
}

func (f *fakeStore) SetPositions(_ context.Context, pid uuid.UUID, ids []uuid.UUID) error {
	for i, id := range ids {
		t, ok := f.tasks[id]
		if !ok || t.ProjectID != pid { // giống câu SQL: id của dự án khác bị bỏ qua
			continue
		}
		t.Position = i
		f.tasks[id] = t
	}
	return nil
}

func (f *fakeStore) InsertMoveHistory(_ context.Context, r kanban.MoveRecord) error {
	f.history = append(f.history, r)
	return nil
}

func (f *fakeStore) Log(_ context.Context, e activity.Entry) error {
	f.logs = append(f.logs, e)
	return nil
}

type fakePublisher struct{ events []domain.BoardEvent }

func (f *fakePublisher) Publish(_ context.Context, e domain.BoardEvent) {
	f.events = append(f.events, e)
}

// ---- môi trường test ----

// env: dự án có 4 cột Backlog(todo) → Doing(in_progress) → Review(in_progress) → Done(done).
type env struct {
	svc                               *kanban.Service
	st                                *fakeStore
	pub                               *fakePublisher
	project                           domain.Project
	mgr, member, other, ceo, outsider authz.Principal
	backlog, doing, review, done      uuid.UUID
}

func setup(t *testing.T) *env {
	t.Helper()
	e := &env{
		mgr:      authz.Principal{UserID: uuid.New(), Role: domain.RoleManager},
		member:   authz.Principal{UserID: uuid.New(), Role: domain.RoleMember},
		other:    authz.Principal{UserID: uuid.New(), Role: domain.RoleMember},
		ceo:      authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO},
		outsider: authz.Principal{UserID: uuid.New(), Role: domain.RoleMember},
		backlog:  uuid.New(), doing: uuid.New(), review: uuid.New(), done: uuid.New(),
	}
	e.project = domain.Project{ID: uuid.New(), Name: "Dự án A", ManagerID: e.mgr.UserID, WIPLimit: 2}
	pid := e.project.ID
	pr := &fakeProjects{
		projects: map[uuid.UUID]domain.Project{pid: e.project},
		members:  map[uuid.UUID]map[uuid.UUID]bool{pid: {e.mgr.UserID: true, e.member.UserID: true, e.other.UserID: true}},
	}
	m, mb := domain.TransitionManager, domain.TransitionMember
	e.st = &fakeStore{
		tasks: map[uuid.UUID]domain.Task{},
		groups: map[uuid.UUID]map[uuid.UUID]domain.StatusGroup{pid: {
			e.backlog: domain.GroupTodo, e.doing: domain.GroupInProgress,
			e.review: domain.GroupInProgress, e.done: domain.GroupDone,
		}},
		rules: map[transition]bool{
			{e.backlog, e.doing, m}: true, {e.doing, e.review, m}: true, {e.review, e.done, m}: true,
			{e.done, e.doing, m}: true, {e.review, e.backlog, m}: true,
			{e.backlog, e.doing, mb}: true, {e.doing, e.review, mb}: true,
			// luật member vào Done lỡ có trong bảng vẫn bị chặn ở domain (CLAUDE.md §5.5)
			{e.review, e.done, mb}: true,
		},
	}
	e.st.projects = pr.projects
	e.st.names = map[uuid.UUID]string{
		e.backlog: "Tồn đọng", e.doing: "Đang làm", e.review: "Chờ nghiệm thu", e.done: "Hoàn thành",
	}
	e.pub = &fakePublisher{}
	e.svc = kanban.NewService(e.st, e.st, pr, e.pub)
	return e
}

// add thêm công việc cha (đã có Story Point theo R02 và 60 phút theo KPI-02) vào cuối cột.
func (e *env) add(col uuid.UUID, assignee *authz.Principal) domain.Task {
	sp := 3
	t := domain.Task{ID: uuid.New(), ProjectID: e.project.ID, ColumnID: col,
		StatusGroup: e.st.groups[e.project.ID][col], Version: 1, Title: "Việc", StoryPoint: &sp, ActualMinutes: 60}
	for _, x := range e.st.tasks {
		if x.ColumnID == col {
			t.Position++
		}
	}
	if assignee != nil {
		id := assignee.UserID
		t.AssigneeID = &id
	}
	e.st.tasks[t.ID] = t
	return t
}

func (e *env) move(actor authz.Principal, t domain.Task, col uuid.UUID, pos int) (domain.Task, error) {
	return e.svc.Move(context.Background(), actor, t.ID, kanban.MoveInput{ColumnID: col, Position: pos, Version: t.Version})
}

func expectErr(t *testing.T, err, want error) {
	t.Helper()
	if !errors.Is(err, want) {
		t.Fatalf("got %v, want %v", err, want)
	}
}

// ---- chuyển cột ----

func TestMove_ManagerMovesAndRecordsHistory_CF04(t *testing.T) {
	e := setup(t)
	tk := e.add(e.backlog, &e.member)

	got, err := e.move(e.mgr, tk, e.doing, 0)
	if err != nil {
		t.Fatalf("move: %v", err)
	}
	if got.ColumnID != e.doing || got.Version != 2 {
		t.Fatalf("got column %v version %d", got.ColumnID, got.Version)
	}
	if len(e.st.history) != 1 || e.st.history[0] != (kanban.MoveRecord{
		TaskID: tk.ID, ProjectID: e.project.ID, FromColumnID: e.backlog, ToColumnID: e.doing, MovedBy: e.mgr.UserID,
	}) {
		t.Fatalf("history = %+v", e.st.history)
	}
	if e.st.projectLock != 1 {
		t.Fatalf("project not locked")
	}
	if len(e.pub.events) != 1 {
		t.Fatalf("events = %+v", e.pub.events)
	}
	ev := e.pub.events[0]
	if ev.Type != domain.EventTaskMoved || ev.FromColumnID != e.backlog || ev.ToColumnID != e.doing ||
		ev.ActorID != e.mgr.UserID || ev.Version != 2 || ev.ProjectID != e.project.ID {
		t.Fatalf("event = %+v", ev)
	}
}

func TestMove_MemberMovesOwnTaskByMemberRules_CF04(t *testing.T) {
	e := setup(t)
	tk := e.add(e.backlog, &e.member)
	if _, err := e.move(e.member, tk, e.doing, 0); err != nil {
		t.Fatalf("move: %v", err)
	}
	// Không có luật member Doing → Backlog
	tk = e.st.tasks[tk.ID]
	_, err := e.move(e.member, tk, e.backlog, 0)
	expectErr(t, err, domain.ErrTransitionNotAllowed)
}

func TestMove_MemberCannotTouchDoneGroup_CF04(t *testing.T) {
	e := setup(t)
	review := e.add(e.review, &e.member)
	_, err := e.move(e.member, review, e.done, 0)
	expectErr(t, err, domain.ErrMemberTransitionToDone)

	finished := e.add(e.done, &e.member)
	_, err = e.move(e.member, finished, e.doing, 0)
	expectErr(t, err, domain.ErrMemberTransitionToDone)

	if _, err := e.move(e.mgr, review, e.done, 0); err != nil {
		t.Fatalf("manager to done: %v", err)
	}
}

func TestMove_WhoCanDrag_CF04(t *testing.T) {
	e := setup(t)
	tk := e.add(e.backlog, &e.member)
	unassigned := e.add(e.backlog, nil)

	_, err := e.move(e.other, tk, e.doing, 0)
	expectErr(t, err, domain.ErrTaskNotAssignee)
	_, err = e.move(e.other, unassigned, e.doing, 0)
	expectErr(t, err, domain.ErrTaskNotAssignee)
	_, err = e.move(e.ceo, tk, e.doing, 0)
	expectErr(t, err, domain.ErrForbidden)
	_, err = e.move(e.outsider, tk, e.doing, 0)
	expectErr(t, err, domain.ErrTaskNotFound)
	admin := authz.Principal{UserID: uuid.New(), Role: domain.RoleAdmin}
	_, err = e.move(admin, tk, e.doing, 0) // Admin không xem dự án → như việc không tồn tại
	expectErr(t, err, domain.ErrTaskNotFound)
	if e.st.tasks[tk.ID].ColumnID != e.backlog || len(e.pub.events) != 0 {
		t.Fatalf("task changed by forbidden actor")
	}
}

func TestMove_RuleMissingIsRejected_CF04(t *testing.T) {
	e := setup(t)
	tk := e.add(e.backlog, &e.member)
	_, err := e.move(e.mgr, tk, e.done, 0) // không có luật Backlog → Done
	expectErr(t, err, domain.ErrTransitionNotAllowed)
}

func TestMove_ColumnOfAnotherProject_CF04(t *testing.T) {
	e := setup(t)
	tk := e.add(e.backlog, &e.member)
	_, err := e.move(e.mgr, tk, uuid.New(), 0)
	expectErr(t, err, domain.ErrColumnNotFound)
}

func TestMove_SubtaskNotOnBoard_CF04(t *testing.T) {
	e := setup(t)
	parent := e.add(e.backlog, &e.member)
	child := e.add(e.backlog, &e.member)
	child.ParentID = &parent.ID
	e.st.tasks[child.ID] = child
	_, err := e.move(e.mgr, child, e.doing, 0)
	expectErr(t, err, domain.ErrTaskNotFound)
}

func TestMove_StaleVersionConflicts_CF04(t *testing.T) {
	e := setup(t)
	tk := e.add(e.backlog, &e.member)
	if _, err := e.move(e.mgr, tk, e.doing, 0); err != nil { // version 1 → 2
		t.Fatalf("first move: %v", err)
	}
	// Client thứ hai vẫn giữ version 1 → không được ghi đè.
	_, err := e.move(e.member, tk, e.review, 0)
	expectErr(t, err, domain.ErrTaskVersionConflict)
	if got := e.st.tasks[tk.ID]; got.ColumnID != e.doing || len(e.st.history) != 1 {
		t.Fatalf("stale move applied: %+v", got)
	}
}

// ---- thứ tự trong cột ----

func TestMove_ReorderWithinColumn_CF04(t *testing.T) {
	e := setup(t)
	a, b, c := e.add(e.backlog, &e.member), e.add(e.backlog, &e.member), e.add(e.backlog, &e.member)

	// Đổi thứ tự trong cùng cột không cần luật chuyển và không ghi lịch sử.
	if _, err := e.move(e.member, c, e.backlog, 0); err != nil {
		t.Fatalf("reorder: %v", err)
	}
	want := map[uuid.UUID]int{c.ID: 0, a.ID: 1, b.ID: 2}
	for id, pos := range want {
		if e.st.tasks[id].Position != pos {
			t.Fatalf("position %v = %d, want %d", id, e.st.tasks[id].Position, pos)
		}
	}
	if len(e.st.history) != 0 {
		t.Fatalf("reorder wrote history")
	}
	if e.pub.events[0].FromColumnID != e.backlog || e.pub.events[0].Position != 0 {
		t.Fatalf("event = %+v", e.pub.events[0])
	}
}

func TestMove_InsertAtPositionInTargetColumn_CF04(t *testing.T) {
	e := setup(t)
	x, y := e.add(e.doing, &e.other), e.add(e.doing, &e.other)
	tk := e.add(e.backlog, &e.member)
	if _, err := e.move(e.mgr, tk, e.doing, 1); err != nil {
		t.Fatalf("move: %v", err)
	}
	want := map[uuid.UUID]int{x.ID: 0, tk.ID: 1, y.ID: 2}
	for id, pos := range want {
		if e.st.tasks[id].Position != pos {
			t.Fatalf("position %v = %d, want %d", id, e.st.tasks[id].Position, pos)
		}
	}
}

// ---- giới hạn WIP (CF-05) ----

func TestMove_WIPLimitBlocksEnteringInProgress_CF05(t *testing.T) {
	e := setup(t) // WIPLimit = 2
	e.add(e.doing, &e.member)
	e.add(e.review, &e.member) // "Chờ nghiệm thu" cũng thuộc in_progress (§5.5)
	tk := e.add(e.backlog, &e.member)

	_, err := e.move(e.member, tk, e.doing, 0)
	expectErr(t, err, domain.ErrWIPLimitReached)
	_, err = e.move(e.mgr, tk, e.doing, 0) // Manager kéo hộ cũng bị chặn: giới hạn là của người nhận
	expectErr(t, err, domain.ErrWIPLimitReached)
	if e.st.tasks[tk.ID].ColumnID != e.backlog {
		t.Fatalf("task moved despite WIP")
	}
}

func TestMove_WIPCountsOnlyParentTasks_CF05(t *testing.T) {
	e := setup(t)
	parent := e.add(e.doing, &e.member)
	child := e.add(e.doing, &e.member)
	child.ParentID = &parent.ID
	e.st.tasks[child.ID] = child
	tk := e.add(e.backlog, &e.member)
	if _, err := e.move(e.member, tk, e.doing, 0); err != nil {
		t.Fatalf("child counted in WIP: %v", err)
	}
}

func TestMove_WIPNotCheckedInsideInProgressOrUnassigned_CF05(t *testing.T) {
	e := setup(t)
	a := e.add(e.doing, &e.member)
	e.add(e.doing, &e.member) // đã đủ 2/2
	if _, err := e.move(e.member, a, e.review, 0); err != nil {
		t.Fatalf("move inside in_progress: %v", err)
	}
	free := e.add(e.backlog, nil)
	if _, err := e.move(e.mgr, free, e.doing, 0); err != nil {
		t.Fatalf("unassigned task: %v", err)
	}
}

// ---- tải bảng ----

func TestBoard_Visibility_CF04(t *testing.T) {
	e := setup(t)
	e.add(e.backlog, &e.member)
	for _, a := range []authz.Principal{e.mgr, e.member, e.ceo} {
		got, err := e.svc.Board(context.Background(), a, e.project.ID)
		if err != nil || len(got) != 1 {
			t.Fatalf("board for %s: %v, %d", a.Role, err, len(got))
		}
	}
	_, err := e.svc.Board(context.Background(), e.outsider, e.project.ID)
	expectErr(t, err, domain.ErrProjectNotFound)
	// Admin quản trị tài khoản, không tham gia dự án → cũng như người ngoài (404).
	admin := authz.Principal{UserID: uuid.New(), Role: domain.RoleAdmin}
	_, err = e.svc.Board(context.Background(), admin, e.project.ID)
	expectErr(t, err, domain.ErrProjectNotFound)
}

// Giới hạn WIP và Manager phụ trách lấy trên dòng dự án ĐÃ KHÓA, không phải bản đọc trước transaction:
// Manager vừa hạ giới hạn (hoặc dự án vừa đổi người phụ trách) thì lần kéo đang chờ khóa dùng số mới.
func TestMove_UsesProjectStateReadUnderLock_CF04_CF05(t *testing.T) {
	e := setup(t) // bản ngoài transaction: WIPLimit = 2, Manager = e.mgr
	e.add(e.doing, &e.member)
	tk := e.add(e.backlog, &e.member)

	newMgr := authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	e.st.projects = map[uuid.UUID]domain.Project{e.project.ID: {ID: e.project.ID, ManagerID: newMgr.UserID, WIPLimit: 1}}

	_, err := e.move(e.member, tk, e.doing, 0)
	expectErr(t, err, domain.ErrWIPLimitReached) // 1 việc đang làm, giới hạn mới là 1
	_, err = e.move(e.mgr, tk, e.review, 0)      // e.mgr không còn phụ trách khi đã khóa
	expectErr(t, err, domain.ErrTaskNotAssignee)
	if e.st.tasks[tk.ID].ColumnID != e.backlog {
		t.Fatalf("task moved on stale project state")
	}
}

// ---- nhật ký thao tác (YCPCN-15) ----

func TestActivityLog_Move_YCPCN15(t *testing.T) {
	e := setup(t)
	tk := e.add(e.backlog, &e.member)
	if _, err := e.move(e.mgr, tk, e.doing, 0); err != nil {
		t.Fatalf("move: %v", err)
	}
	want := activity.Entry{
		ActorID: e.mgr.UserID, Action: activity.ActionMove, EntityType: activity.EntityTask,
		EntityID: tk.ID, ProjectID: &e.project.ID,
		Detail: "cột Tồn đọng -> Đang làm",
	}
	if len(e.st.logs) != 1 {
		t.Fatalf("logs = %+v", e.st.logs)
	}
	got := e.st.logs[0]
	if got.ActorID != want.ActorID || got.Action != want.Action || got.EntityType != want.EntityType ||
		got.EntityID != want.EntityID || got.ProjectID == nil || *got.ProjectID != *want.ProjectID ||
		got.Detail != want.Detail {
		t.Fatalf("log = %+v, want %+v", got, want)
	}
}

func TestActivityLog_MoveErrorWritesNothing_YCPCN15(t *testing.T) {
	e := setup(t)
	tk := e.add(e.backlog, &e.member)
	if _, err := e.move(e.mgr, tk, e.doing, 0); err != nil {
		t.Fatalf("first move: %v", err)
	}
	// Version cũ → xung đột: không được để lại dòng log nào mới.
	_, err := e.move(e.member, tk, e.review, 0)
	expectErr(t, err, domain.ErrTaskVersionConflict)
	if len(e.st.logs) != 1 {
		t.Fatalf("logs after failed move = %+v", e.st.logs)
	}
}

// #6: dự án đã kết thúc thì không kéo thả được, kể cả Manager.
func TestMove_ClosedProjectRejected_6(t *testing.T) {
	for _, st := range []domain.ProjectStatus{domain.ProjectCompleted, domain.ProjectCancelled} {
		t.Run(string(st), func(t *testing.T) {
			e := setup(t)
			tk := e.add(e.backlog, &e.member)
			p := e.st.projects[e.project.ID]
			p.Status = st
			e.st.projects[e.project.ID] = p
			_, err := e.move(e.mgr, tk, e.doing, 0)
			if !errors.Is(err, domain.ErrProjectClosed) {
				t.Fatalf("got %v, want ErrProjectClosed", err)
			}
			if len(e.st.history) != 0 || len(e.pub.events) != 0 {
				t.Fatal("không được ghi lịch sử hay phát sự kiện")
			}
		})
	}
}

// Nhận xét GV: việc đã Done kéo về cột đang làm được (theo luật), nhưng bắt buộc lý do và log lại.
func TestMove_ReopenDoneRequiresReason_CF04(t *testing.T) {
	e := setup(t)
	tk := e.add(e.done, &e.member)
	for _, reason := range []string{"", "   ", strings.Repeat("x", domain.ReopenReasonMaxLen+1)} {
		_, err := e.svc.Move(context.Background(), e.mgr, tk.ID,
			kanban.MoveInput{ColumnID: e.doing, Version: tk.Version, Reason: reason})
		expectErr(t, err, domain.ErrReopenReasonRequired)
	}
	if len(e.st.logs) != 0 || len(e.st.history) != 0 {
		t.Fatal("thiếu lý do thì không được ghi gì")
	}
	moved, err := e.svc.Move(context.Background(), e.mgr, tk.ID,
		kanban.MoveInput{ColumnID: e.doing, Version: tk.Version, Reason: "  Khách báo lỗi đăng nhập  "})
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	if moved.ColumnID != e.doing {
		t.Fatalf("column = %v", moved.ColumnID)
	}
	want := "cột Hoàn thành -> Đang làm; mở lại, lý do: Khách báo lỗi đăng nhập"
	if len(e.st.logs) != 1 || e.st.logs[0].Detail != want {
		t.Fatalf("logs = %+v, want detail %q", e.st.logs, want)
	}
}

// Luật chuyển cột vẫn áp dụng khi mở lại: Member không kéo ra khỏi Done dù có lý do,
// và lý do gửi kèm một lần kéo thường thì không được ghi vào nhật ký.
func TestMove_ReopenStillFollowsRules_CF04(t *testing.T) {
	e := setup(t)
	tk := e.add(e.done, &e.member)
	_, err := e.svc.Move(context.Background(), e.member, tk.ID,
		kanban.MoveInput{ColumnID: e.doing, Version: tk.Version, Reason: "làm lại"})
	expectErr(t, err, domain.ErrMemberTransitionToDone)
	_, err = e.svc.Move(context.Background(), e.mgr, tk.ID,
		kanban.MoveInput{ColumnID: e.backlog, Version: tk.Version, Reason: "làm lại"})
	expectErr(t, err, domain.ErrTransitionNotAllowed) // không có luật Done → Backlog

	tk2 := e.add(e.backlog, &e.member)
	_, err = e.svc.Move(context.Background(), e.mgr, tk2.ID,
		kanban.MoveInput{ColumnID: e.doing, Version: tk2.Version, Reason: "thừa"})
	if err != nil {
		t.Fatalf("move: %v", err)
	}
	if got := e.st.logs[len(e.st.logs)-1].Detail; got != "cột Tồn đọng -> Đang làm" {
		t.Fatalf("detail = %q", got)
	}
}

// ---- R02: việc cha phải có Story Point trước khi vào nhóm đang làm ----

// addNoSP thêm việc cha chưa ước lượng Story Point.
func (e *env) addNoSP(col uuid.UUID, assignee *authz.Principal) domain.Task {
	t := e.add(col, assignee)
	t.StoryPoint = nil
	e.st.tasks[t.ID] = t
	return t
}

func TestMove_R02_ParentWithoutStoryPointCannotStart(t *testing.T) {
	e := setup(t)
	for _, actor := range []authz.Principal{e.mgr, e.member} {
		task := e.addNoSP(e.backlog, &e.member)
		_, err := e.move(actor, task, e.doing, 0)
		expectErr(t, err, domain.ErrTaskStoryPointRequired)
		if got := e.st.tasks[task.ID]; got.ColumnID != e.backlog || got.Version != task.Version {
			t.Fatalf("thẻ phải ở nguyên cột cũ, không tăng version: %+v", got)
		}
	}
	if len(e.st.history) != 0 || len(e.pub.events) != 0 {
		t.Fatalf("bị chặn thì không ghi lịch sử, không phát sự kiện")
	}
}

// T3: không có đường tắt từ nhóm Chưa làm sang Hoàn thành cho việc cha thiếu SP.
func TestMove_R02_ParentWithoutStoryPointCannotFinish(t *testing.T) {
	e := setup(t)
	e.st.rules[transition{e.backlog, e.done, domain.TransitionManager}] = true
	task := e.addNoSP(e.backlog, nil)
	_, err := e.move(e.mgr, task, e.done, 0)
	expectErr(t, err, domain.ErrTaskStoryPointRequired)
	if got := e.st.tasks[task.ID]; got.ColumnID != e.backlog || got.Version != task.Version ||
		len(e.st.history) != 0 || len(e.pub.events) != 0 {
		t.Fatalf("thẻ phải ở nguyên cột cũ, không ghi gì: %+v", got)
	}
	if _, err := e.move(e.mgr, e.add(e.backlog, nil), e.done, 0); err != nil {
		t.Fatalf("có SP thì Quản lý vẫn chuyển thẳng được: %v", err)
	}
}

func TestMove_R02_ParentWithStoryPointStarts(t *testing.T) {
	e := setup(t)
	task := e.add(e.backlog, &e.member)
	if _, err := e.move(e.member, task, e.doing, 0); err != nil {
		t.Fatalf("có SP phải vào được nhóm đang làm: %v", err)
	}
}

func TestMove_R02_OnlyTodoToInProgressIsChecked(t *testing.T) {
	e := setup(t)
	// Dữ liệu cũ: việc đang làm thiếu SP vẫn đi tiếp trong nhóm in_progress (Đang làm → Chờ nghiệm thu).
	doing := e.addNoSP(e.doing, &e.member)
	if _, err := e.move(e.member, doing, e.review, 0); err != nil {
		t.Fatalf("trong cùng nhóm in_progress không kiểm SP: %v", err)
	}
	// Mở lại việc Done thiếu SP không bị chặn: việc Done không đổi được SP nên chặn sẽ làm nó kẹt.
	done := e.addNoSP(e.done, &e.member)
	in := kanban.MoveInput{ColumnID: e.doing, Version: done.Version, Reason: "Khách báo lỗi"}
	if _, err := e.svc.Move(context.Background(), e.mgr, done.ID, in); err != nil {
		t.Fatalf("mở lại việc Done không kiểm SP: %v", err)
	}
	// Đổi thứ tự trong cột todo không phải bắt đầu việc.
	todo := e.addNoSP(e.backlog, nil)
	if _, err := e.move(e.mgr, todo, e.backlog, 0); err != nil {
		t.Fatalf("đổi thứ tự trong cột không kiểm SP: %v", err)
	}
}

func TestMove_R02_RuleErrorsReportedFirst(t *testing.T) {
	e := setup(t)
	// Member kéo việc thiếu SP mà không có luật: báo lỗi luật trước, như thứ tự trong checkRules.
	task := e.addNoSP(e.review, &e.member)
	_, err := e.move(e.member, task, e.backlog, 0)
	expectErr(t, err, domain.ErrTransitionNotAllowed)
}

// ---- KPI-02: việc gốc phải có giờ trước khi vào nhóm hoàn thành ----

// addNoHours thêm việc gốc chưa có giờ nào (cả ở chính nó lẫn việc con).
func (e *env) addNoHours(col uuid.UUID, assignee *authz.Principal) domain.Task {
	t := e.add(col, assignee)
	t.ActualMinutes = 0
	e.st.tasks[t.ID] = t
	return t
}

func TestMove_KPI02_NoHoursCannotFinish(t *testing.T) {
	e := setup(t)
	e.st.rules[transition{e.backlog, e.done, domain.TransitionManager}] = true
	for name, col := range map[string]uuid.UUID{"từ chờ nghiệm thu": e.review, "thẳng từ tồn đọng": e.backlog} {
		t.Run(name, func(t *testing.T) {
			task := e.addNoHours(col, &e.member)
			_, err := e.move(e.mgr, task, e.done, 0)
			expectErr(t, err, domain.ErrTaskHoursRequired)
			if got := e.st.tasks[task.ID]; got.ColumnID != col || got.Version != task.Version || got.Position != task.Position {
				t.Fatalf("thẻ phải ở nguyên chỗ cũ, không tăng version: %+v", got)
			}
		})
	}
	if len(e.st.history) != 0 || len(e.st.logs) != 0 || len(e.pub.events) != 0 {
		t.Fatal("bị chặn thì không ghi lịch sử, nhật ký, không phát sự kiện")
	}
}

// Member không có quyền vào nhóm done: báo lỗi quyền, không phải lỗi thiếu giờ.
func TestMove_KPI02_RoleErrorReportedFirst(t *testing.T) {
	e := setup(t)
	_, err := e.move(e.member, e.addNoHours(e.review, &e.member), e.done, 0)
	expectErr(t, err, domain.ErrMemberTransitionToDone)
}

// Việc đã hoàn thành từ trước với 0 giờ giữ nguyên: đổi thứ tự, sang cột hoàn thành khác, mở lại đều được.
func TestMove_KPI02_ExistingDoneTaskUntouched(t *testing.T) {
	e := setup(t)
	closed := uuid.New()
	e.st.groups[e.project.ID][closed] = domain.GroupDone
	e.st.names[closed] = "Đã đóng"
	e.st.rules[transition{e.done, closed, domain.TransitionManager}] = true
	if _, err := e.move(e.mgr, e.addNoHours(e.done, nil), e.done, 0); err != nil {
		t.Fatalf("đổi thứ tự: %v", err)
	}
	if _, err := e.move(e.mgr, e.addNoHours(e.done, nil), closed, 0); err != nil {
		t.Fatalf("sang cột hoàn thành khác: %v", err)
	}
	old := e.addNoHours(e.done, nil)
	in := kanban.MoveInput{ColumnID: e.doing, Version: old.Version, Reason: "Bổ sung giờ"}
	if _, err := e.svc.Move(context.Background(), e.mgr, old.ID, in); err != nil {
		t.Fatalf("mở lại: %v", err)
	}
}
