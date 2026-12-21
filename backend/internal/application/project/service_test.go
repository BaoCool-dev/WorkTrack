package project_test

import (
	"context"
	"errors"
	"slices"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// fakeStore là Store trong bộ nhớ. InTx chụp trạng thái và khôi phục khi fn lỗi (mô phỏng rollback).
type fakeStore struct {
	projects    map[uuid.UUID]domain.Project
	members     map[uuid.UUID]map[uuid.UUID]bool
	columns     map[uuid.UUID][]domain.BoardColumn
	transitions map[uuid.UUID][]domain.Transition
	users       map[uuid.UUID]domain.MemberCandidate
	locks       int
	lastFilter  project.Filter
	acts        []activity.Entry
	shareLocks  []uuid.UUID // người được đọc bằng GetCandidateForShare
	onLock      func()      // giả lập yêu cầu khác commit ngay trước khi ta lấy được khóa
}

func newFake() *fakeStore {
	return &fakeStore{
		projects:    map[uuid.UUID]domain.Project{},
		members:     map[uuid.UUID]map[uuid.UUID]bool{},
		columns:     map[uuid.UUID][]domain.BoardColumn{},
		transitions: map[uuid.UUID][]domain.Transition{},
		users:       map[uuid.UUID]domain.MemberCandidate{},
	}
}

func (f *fakeStore) snapshot() *fakeStore {
	c := newFake()
	for k, v := range f.projects {
		c.projects[k] = v
	}
	for k, v := range f.members {
		m := map[uuid.UUID]bool{}
		for u := range v {
			m[u] = true
		}
		c.members[k] = m
	}
	for k, v := range f.columns {
		c.columns[k] = append([]domain.BoardColumn(nil), v...)
	}
	for k, v := range f.transitions {
		c.transitions[k] = append([]domain.Transition(nil), v...)
	}
	c.users = f.users
	return c
}

func (f *fakeStore) InTx(_ context.Context, fn func(project.Store) error) error {
	snap, n := f.snapshot(), len(f.acts)
	if err := fn(f); err != nil {
		f.projects, f.members, f.columns, f.transitions = snap.projects, snap.members, snap.columns, snap.transitions
		f.acts = f.acts[:n]
		return err
	}
	return nil
}

func (f *fakeStore) Log(_ context.Context, e activity.Entry) error {
	f.acts = append(f.acts, e)
	return nil
}

func (f *fakeStore) List(_ context.Context, flt project.Filter, p domain.PageRequest) ([]domain.Project, int, error) {
	f.lastFilter = flt
	var out []domain.Project
	for id, pr := range f.projects {
		if flt.VisibleTo != nil && !f.members[id][*flt.VisibleTo] {
			continue
		}
		if flt.Status != nil && pr.Status != *flt.Status {
			continue
		}
		if flt.Archived != nil && (pr.Status == domain.ProjectCompleted || pr.Status == domain.ProjectCancelled) != *flt.Archived {
			continue
		}
		if flt.Search != "" && !strings.Contains(strings.ToLower(pr.Name), strings.ToLower(flt.Search)) {
			continue
		}
		out = append(out, pr)
	}
	return out, len(out), nil
}

func (f *fakeStore) Get(_ context.Context, id uuid.UUID) (domain.Project, error) {
	p, ok := f.projects[id]
	if !ok {
		return domain.Project{}, domain.ErrProjectNotFound
	}
	return p, nil
}

func (f *fakeStore) Lock(_ context.Context, id uuid.UUID) error {
	if _, ok := f.projects[id]; !ok {
		return domain.ErrProjectNotFound
	}
	f.locks++
	if f.onLock != nil {
		f.onLock()
	}
	return nil
}

func (f *fakeStore) Create(_ context.Context, in project.NewProject) (uuid.UUID, error) {
	for _, p := range f.projects {
		if strings.EqualFold(p.Name, in.Name) {
			return uuid.Nil, domain.ErrProjectNameTaken
		}
	}
	id := uuid.New()
	f.projects[id] = domain.Project{ID: id, Name: in.Name, Description: in.Description, Status: in.Status,
		StartDate: in.StartDate, EndDate: in.EndDate, ManagerID: in.ManagerID, WIPLimit: domain.WIPLimitDefault}
	return id, nil
}

func (f *fakeStore) Update(_ context.Context, id uuid.UUID, in project.Fields) error {
	p, ok := f.projects[id]
	if !ok {
		return domain.ErrProjectNotFound
	}
	p.Name, p.Description, p.Status, p.StartDate, p.EndDate = in.Name, in.Description, in.Status, in.StartDate, in.EndDate
	f.projects[id] = p
	return nil
}

func (f *fakeStore) UpdateWIPLimit(_ context.Context, id uuid.UUID, limit int) error {
	p, ok := f.projects[id]
	if !ok {
		return domain.ErrProjectNotFound
	}
	p.WIPLimit = limit
	f.projects[id] = p
	return nil
}

func (f *fakeStore) UpdateManager(_ context.Context, id, managerID uuid.UUID) error {
	p, ok := f.projects[id]
	if !ok {
		return domain.ErrProjectNotFound
	}
	p.ManagerID, p.ManagerName = managerID, f.users[managerID].FullName
	f.projects[id] = p
	return nil
}

func (f *fakeStore) IsMember(_ context.Context, pid, uid uuid.UUID) (bool, error) {
	return f.members[pid][uid], nil
}

func (f *fakeStore) ListMembers(_ context.Context, pid uuid.UUID) ([]domain.ProjectMember, error) {
	var out []domain.ProjectMember
	for u := range f.members[pid] {
		out = append(out, domain.ProjectMember{UserID: u})
	}
	return out, nil
}

func (f *fakeStore) AddMember(_ context.Context, pid, uid uuid.UUID) error {
	if f.members[pid] == nil {
		f.members[pid] = map[uuid.UUID]bool{}
	}
	f.members[pid][uid] = true
	return nil
}

func (f *fakeStore) RemoveMember(_ context.Context, pid, uid uuid.UUID) error {
	if !f.members[pid][uid] {
		return domain.ErrProjectMemberNotFound
	}
	delete(f.members[pid], uid)
	return nil
}

func (f *fakeStore) ListCandidates(_ context.Context, _ uuid.UUID, _ string) ([]domain.MemberCandidate, error) {
	return nil, nil
}

func (f *fakeStore) GetCandidate(_ context.Context, uid uuid.UUID) (domain.MemberCandidate, error) {
	c, ok := f.users[uid]
	if !ok {
		return domain.MemberCandidate{}, domain.ErrUserNotFound
	}
	return c, nil
}

func (f *fakeStore) GetCandidateForShare(ctx context.Context, uid uuid.UUID) (domain.MemberCandidate, error) {
	f.shareLocks = append(f.shareLocks, uid)
	return f.GetCandidate(ctx, uid)
}

func (f *fakeStore) ListColumns(_ context.Context, pid uuid.UUID) ([]domain.BoardColumn, error) {
	cols := append([]domain.BoardColumn(nil), f.columns[pid]...)
	sort.Slice(cols, func(i, j int) bool { return cols[i].Position < cols[j].Position })
	return cols, nil
}

func (f *fakeStore) CreateColumn(_ context.Context, pid uuid.UUID, c domain.ColumnSpec, pos int) (uuid.UUID, error) {
	id := uuid.New()
	f.columns[pid] = append(f.columns[pid], domain.BoardColumn{ID: id, ProjectID: pid, Name: c.Name, StatusGroup: c.StatusGroup, Position: pos})
	return id, nil
}

func (f *fakeStore) col(pid, id uuid.UUID) *domain.BoardColumn {
	for i := range f.columns[pid] {
		if f.columns[pid][i].ID == id {
			return &f.columns[pid][i]
		}
	}
	return nil
}

func (f *fakeStore) UpdateColumn(_ context.Context, pid, id uuid.UUID, c domain.ColumnSpec) error {
	col := f.col(pid, id)
	if col == nil {
		return domain.ErrColumnNotFound
	}
	col.Name, col.StatusGroup = c.Name, c.StatusGroup
	return nil
}

func (f *fakeStore) SetColumnPosition(_ context.Context, pid, id uuid.UUID, pos int) error {
	col := f.col(pid, id)
	if col == nil {
		return domain.ErrColumnNotFound
	}
	col.Position = pos
	return nil
}

func (f *fakeStore) DeleteColumn(_ context.Context, pid, id uuid.UUID) error {
	cols := f.columns[pid]
	for i, c := range cols {
		if c.ID == id {
			f.columns[pid] = append(cols[:i:i], cols[i+1:]...)
			// ON DELETE CASCADE
			var keep []domain.Transition
			for _, t := range f.transitions[pid] {
				if t.FromColumnID != id && t.ToColumnID != id {
					keep = append(keep, t)
				}
			}
			f.transitions[pid] = keep
			return nil
		}
	}
	return domain.ErrColumnNotFound
}

func (f *fakeStore) ListTransitions(_ context.Context, pid uuid.UUID) ([]domain.Transition, error) {
	return append([]domain.Transition(nil), f.transitions[pid]...), nil
}

func (f *fakeStore) ReplaceTransitions(_ context.Context, pid uuid.UUID, ts []domain.Transition) error {
	f.transitions[pid] = append([]domain.Transition(nil), ts...)
	return nil
}

// ---- helpers ----

var (
	mgrA   = authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	mgrB   = authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	member = authz.Principal{UserID: uuid.New(), Role: domain.RoleMember}
	ceo    = authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO}
	admin  = authz.Principal{UserID: uuid.New(), Role: domain.RoleAdmin}
)

func setup(t *testing.T) (*project.Service, *fakeStore, domain.Project) {
	t.Helper()
	st := newFake()
	svc := project.NewService(st, st)
	p, err := svc.Create(context.Background(), mgrA, project.Input{Name: "  Website   bán hàng "})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	return svc, st, p
}

func expectErr(t *testing.T, err, want error) {
	t.Helper()
	if !errors.Is(err, want) {
		t.Fatalf("err = %v, want %v", err, want)
	}
}

func colID(t *testing.T, st *fakeStore, pid uuid.UUID, name string) uuid.UUID {
	t.Helper()
	for _, c := range st.columns[pid] {
		if c.Name == name {
			return c.ID
		}
	}
	t.Fatalf("column %q not found", name)
	return uuid.Nil
}

// ---- tạo dự án ----

func TestCreate_ManagerGetsDefaultsBoard_CF03(t *testing.T) {
	_, st, p := setup(t)
	if p.Name != "Website bán hàng" || p.Status != domain.ProjectNew || p.ManagerID != mgrA.UserID {
		t.Fatalf("project = %+v", p)
	}
	if !st.members[p.ID][mgrA.UserID] {
		t.Fatal("manager phải là thành viên dự án")
	}
	cols, _ := st.ListColumns(context.Background(), p.ID)
	if len(cols) != 5 || cols[0].Name != "Tồn đọng" || cols[4].StatusGroup != domain.GroupDone {
		t.Fatalf("cols = %+v", cols)
	}
	if len(st.transitions[p.ID]) == 0 {
		t.Fatal("phải có luật chuyển mặc định")
	}
	if err := domain.ValidateTransitions(cols, st.transitions[p.ID]); err != nil {
		t.Fatalf("luật mặc định không hợp lệ: %v", err)
	}
}

func TestCreate_OnlyManager_CF03(t *testing.T) {
	st := newFake()
	svc := project.NewService(st, st)
	for _, a := range []authz.Principal{admin, ceo, member} {
		_, err := svc.Create(context.Background(), a, project.Input{Name: "X"})
		expectErr(t, err, domain.ErrForbidden)
	}
	if len(st.projects) != 0 {
		t.Fatal("không được tạo dự án")
	}
}

func TestCreate_Validation_CF03(t *testing.T) {
	st := newFake()
	svc := project.NewService(st, st)
	start := time.Date(2026, 12, 10, 0, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 0, -1)
	cases := []struct {
		name string
		in   project.Input
		want error
	}{
		{"tên rỗng", project.Input{Name: "   "}, domain.ErrInvalidProjectName},
		{"tên quá dài", project.Input{Name: strings.Repeat("a", 151)}, domain.ErrInvalidProjectName},
		{"mô tả quá dài", project.Input{Name: "A", Description: strings.Repeat("a", 2001)}, domain.ErrInvalidProjectDescription},
		{"trạng thái sai", project.Input{Name: "A", Status: "done"}, domain.ErrInvalidProjectStatus},
		{"ngày kết thúc trước ngày bắt đầu", project.Input{Name: "A", StartDate: &start, EndDate: &end}, domain.ErrInvalidProjectDates},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			_, err := svc.Create(context.Background(), mgrA, c.in)
			expectErr(t, err, c.want)
		})
	}
}

func TestCreate_DuplicateNameRollsBack_CF03(t *testing.T) {
	svc, st, _ := setup(t)
	_, err := svc.Create(context.Background(), mgrB, project.Input{Name: "website bán hàng"})
	expectErr(t, err, domain.ErrProjectNameTaken)
	if len(st.projects) != 1 {
		t.Fatalf("projects = %d", len(st.projects))
	}
}

// ---- danh sách / xem ----

func TestList_ByRole_CF03(t *testing.T) {
	svc, st, _ := setup(t)
	ctx := context.Background()
	if _, err := svc.Create(ctx, mgrB, project.Input{Name: "Dự án B"}); err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		name  string
		actor authz.Principal
		want  int
	}{
		{"CEO thấy tất cả", ceo, 2},
		{"Manager A chỉ dự án của mình", mgrA, 1},
		{"Member chưa tham gia dự án nào", member, 0},
	}
	for _, c := range cases {
		pg, err := svc.List(ctx, c.actor, project.ListInput{}, domain.NewPageRequest(1, 20))
		if err != nil {
			t.Fatalf("%s: %v", c.name, err)
		}
		if pg.Total != c.want || pg.Items == nil {
			t.Errorf("%s: total = %d, want %d", c.name, pg.Total, c.want)
		}
	}
	if st.lastFilter.VisibleTo == nil || *st.lastFilter.VisibleTo != member.UserID {
		t.Fatal("Member phải bị lọc theo chính mình")
	}
	_, err := svc.List(ctx, admin, project.ListInput{}, domain.NewPageRequest(1, 20))
	expectErr(t, err, domain.ErrForbidden)
}

func TestList_FilterValidation_CF03(t *testing.T) {
	svc, _, _ := setup(t)
	ctx := context.Background()
	_, err := svc.List(ctx, ceo, project.ListInput{Search: strings.Repeat("x", 101)}, domain.NewPageRequest(1, 20))
	expectErr(t, err, domain.ErrInvalidSearch)
	_, err = svc.List(ctx, ceo, project.ListInput{Status: "xxx"}, domain.NewPageRequest(1, 20))
	expectErr(t, err, domain.ErrInvalidProjectStatus)
	pg, err := svc.List(ctx, ceo, project.ListInput{Status: "new", Search: " website "}, domain.NewPageRequest(1, 20))
	if err != nil || pg.Total != 1 {
		t.Fatalf("pg=%+v err=%v", pg, err)
	}
}

// Danh sách mặc định ẩn dự án hoàn thành/đã hủy; bộ lọc "Đã lưu trữ" chỉ hiện các dự án đó (CF-03).
func TestList_ArchivedFilter_CF03(t *testing.T) {
	svc, st, _ := setup(t)
	ctx := context.Background()
	for _, s := range []string{"completed", "cancelled", "paused"} {
		if _, err := svc.Create(ctx, mgrA, project.Input{Name: "Dự án " + s, Status: s}); err != nil {
			t.Fatal(err)
		}
	}
	yes, no := true, false
	cases := []struct {
		name     string
		archived *bool
		want     int
	}{
		{"không lọc", nil, 4},
		{"chưa lưu trữ", &no, 2},
		{"đã lưu trữ", &yes, 2},
	}
	for _, c := range cases {
		pg, err := svc.List(ctx, ceo, project.ListInput{Archived: c.archived}, domain.NewPageRequest(1, 20))
		if err != nil {
			t.Fatalf("%s: %v", c.name, err)
		}
		if pg.Total != c.want {
			t.Errorf("%s: total = %d, want %d", c.name, pg.Total, c.want)
		}
		if st.lastFilter.Archived != c.archived {
			t.Errorf("%s: Archived không được chuyển xuống store", c.name)
		}
	}
}

func TestGet_Visibility_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	for _, a := range []authz.Principal{mgrA, ceo} {
		if _, err := svc.Get(ctx, a, p.ID); err != nil {
			t.Fatalf("%v: %v", a.Role, err)
		}
	}
	// Không phải thành viên → 404 (không lộ sự tồn tại).
	for _, a := range []authz.Principal{mgrB, member, admin} {
		_, err := svc.Get(ctx, a, p.ID)
		expectErr(t, err, domain.ErrProjectNotFound)
	}
	st.members[p.ID][member.UserID] = true
	if _, err := svc.Get(ctx, member, p.ID); err != nil {
		t.Fatalf("member: %v", err)
	}
	_, err := svc.Get(ctx, ceo, uuid.New())
	expectErr(t, err, domain.ErrProjectNotFound)
}

// ---- sửa ----

func TestUpdate_OnlyProjectManager_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	st.members[p.ID][member.UserID] = true
	_, err := svc.Update(ctx, member, p.ID, project.Input{Name: "X"})
	expectErr(t, err, domain.ErrForbidden)
	_, err = svc.Update(ctx, ceo, p.ID, project.Input{Name: "X"})
	expectErr(t, err, domain.ErrForbidden)
	_, err = svc.Update(ctx, mgrB, p.ID, project.Input{Name: "X"})
	expectErr(t, err, domain.ErrProjectNotFound)

	got, err := svc.Update(ctx, mgrA, p.ID, project.Input{Name: "Mới", Status: "paused"})
	if err != nil || got.Name != "Mới" || got.Status != domain.ProjectPaused {
		t.Fatalf("got=%+v err=%v", got, err)
	}
	// Không gửi trạng thái → giữ trạng thái cũ.
	got, err = svc.Update(ctx, mgrA, p.ID, project.Input{Name: "Mới"})
	if err != nil || got.Status != domain.ProjectPaused {
		t.Fatalf("got=%+v err=%v", got, err)
	}
	if got.ManagerID != mgrA.UserID {
		t.Fatal("không đổi Manager phụ trách")
	}
}

// ---- thành viên ----

func TestMembers_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	disabled := uuid.New()
	adminUser := uuid.New()
	st.users[member.UserID] = domain.MemberCandidate{UserID: member.UserID, Role: domain.RoleMember, Status: domain.UserStatusActive}
	st.users[mgrB.UserID] = domain.MemberCandidate{UserID: mgrB.UserID, Role: domain.RoleManager, Status: domain.UserStatusPending}
	st.users[disabled] = domain.MemberCandidate{UserID: disabled, Role: domain.RoleMember, Status: domain.UserStatusDisabled}
	st.users[adminUser] = domain.MemberCandidate{UserID: adminUser, Role: domain.RoleAdmin, Status: domain.UserStatusActive}

	if err := svc.AddMember(ctx, mgrA, p.ID, member.UserID); err != nil {
		t.Fatal(err)
	}
	if err := svc.AddMember(ctx, mgrA, p.ID, member.UserID); err != nil {
		t.Fatalf("thêm lại phải idempotent: %v", err)
	}
	if err := svc.AddMember(ctx, mgrA, p.ID, mgrB.UserID); err != nil {
		t.Fatalf("manager chưa kích hoạt vẫn thêm được: %v", err)
	}
	for _, u := range []uuid.UUID{disabled, adminUser, uuid.New()} {
		expectErr(t, svc.AddMember(ctx, mgrA, p.ID, u), domain.ErrInvalidProjectMember)
	}
	// Member trong dự án xem được thành viên nhưng không thêm/bớt.
	ms, err := svc.ListMembers(ctx, member, p.ID)
	if err != nil || len(ms) != 3 {
		t.Fatalf("members=%d err=%v", len(ms), err)
	}
	expectErr(t, svc.AddMember(ctx, member, p.ID, member.UserID), domain.ErrForbidden)
	expectErr(t, svc.RemoveMember(ctx, member, p.ID, mgrB.UserID), domain.ErrForbidden)
	_, err = svc.ListCandidates(ctx, member, p.ID, "")
	expectErr(t, err, domain.ErrForbidden)
	_, err = svc.ListCandidates(ctx, mgrA, p.ID, strings.Repeat("x", 101))
	expectErr(t, err, domain.ErrInvalidSearch)

	expectErr(t, svc.RemoveMember(ctx, mgrA, p.ID, mgrA.UserID), domain.ErrCannotRemoveProjectManager)
	if err := svc.RemoveMember(ctx, mgrA, p.ID, member.UserID); err != nil {
		t.Fatal(err)
	}
	expectErr(t, svc.RemoveMember(ctx, mgrA, p.ID, member.UserID), domain.ErrProjectMemberNotFound)
	// Bị bỏ khỏi dự án → không còn thấy dự án.
	_, err = svc.Get(ctx, member, p.ID)
	expectErr(t, err, domain.ErrProjectNotFound)
}

// ---- cột Kanban ----

func TestAddColumn_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	b, err := svc.AddColumn(ctx, mgrA, p.ID, " Kiểm   thử ", "in_progress")
	if err != nil {
		t.Fatal(err)
	}
	if len(b.Columns) != 6 || b.Columns[5].Name != "Kiểm thử" || b.Columns[5].Position != 5 {
		t.Fatalf("cols = %+v", b.Columns)
	}
	if st.locks == 0 {
		t.Fatal("phải khóa dự án khi sửa cột")
	}
	newID := b.Columns[5].ID
	toNew := 0
	for _, tr := range b.Transitions {
		if tr.ToColumnID == newID {
			toNew++
		}
	}
	if toNew == 0 {
		t.Fatal("cột mới phải có luật chuyển mặc định")
	}
	if err := domain.ValidateTransitions(b.Columns, b.Transitions); err != nil {
		t.Fatal(err)
	}

	cases := []struct {
		name, col, group string
		want             error
	}{
		{"tên trùng (khác hoa thường)", "hoàn THÀNH", "done", domain.ErrColumnNameTaken},
		{"nhóm sai", "QA", "review", domain.ErrInvalidStatusGroup},
		{"tên rỗng", "  ", "todo", domain.ErrInvalidColumnName},
	}
	for _, c := range cases {
		_, err := svc.AddColumn(ctx, mgrA, p.ID, c.col, c.group)
		expectErr(t, err, c.want)
	}
	_, err = svc.AddColumn(ctx, mgrA, p.ID, "C7", "todo")
	if err != nil {
		t.Fatal(err)
	}
	_, err = svc.AddColumn(ctx, mgrA, p.ID, "C8", "todo")
	if err != nil {
		t.Fatal(err)
	}
	_, err = svc.AddColumn(ctx, mgrA, p.ID, "C9", "todo")
	expectErr(t, err, domain.ErrColumnCount)
	if len(st.columns[p.ID]) != 8 {
		t.Fatalf("cols = %d", len(st.columns[p.ID]))
	}
	_, err = svc.AddColumn(ctx, ceo, p.ID, "X", "todo")
	expectErr(t, err, domain.ErrForbidden)
}

func TestUpdateColumn_PrunesMemberIntoDone_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	review := colID(t, st, p.ID, "Chờ nghiệm thu")
	b, err := svc.UpdateColumn(ctx, mgrA, p.ID, review, "Đã xong", "done")
	if err != nil {
		t.Fatal(err)
	}
	for _, tr := range b.Transitions {
		if tr.ToColumnID == review && tr.Role == domain.TransitionMember {
			t.Fatal("Member không được có luật vào cột nhóm done")
		}
	}
	_, err = svc.UpdateColumn(ctx, mgrA, p.ID, review, "Tồn đọng", "done")
	expectErr(t, err, domain.ErrColumnNameTaken)
	done := colID(t, st, p.ID, "Hoàn thành")
	// Đổi cột done cuối cùng... vẫn còn "Đã xong" nên hợp lệ; đổi cả hai thì báo lỗi.
	if _, err := svc.UpdateColumn(ctx, mgrA, p.ID, done, "Hoàn thành", "in_progress"); err != nil {
		t.Fatal(err)
	}
	_, err = svc.UpdateColumn(ctx, mgrA, p.ID, review, "Đã xong", "todo")
	expectErr(t, err, domain.ErrBoardNeedsDoneColumn)
	_, err = svc.UpdateColumn(ctx, mgrA, p.ID, uuid.New(), "Z", "todo")
	expectErr(t, err, domain.ErrColumnNotFound)
}

// Đổi tên cột thành tên đã có nhưng khác hoa thường vẫn bị chặn (nhận xét GV mục 3).
func TestUpdateColumn_NameTakenCaseInsensitive_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	review := colID(t, st, p.ID, "Chờ nghiệm thu")
	_, err := svc.UpdateColumn(ctx, mgrA, p.ID, review, "  tỒn ĐọNg ", "in_progress")
	expectErr(t, err, domain.ErrColumnNameTaken)
	// Đổi hoa thường của chính tên cột đó thì không tính là trùng.
	if _, err := svc.UpdateColumn(ctx, mgrA, p.ID, review, "CHỜ NGHIỆM THU", "in_progress"); err != nil {
		t.Fatal(err)
	}
}

func TestUpdateColumn_GroupLockedWhileHasTasks_17(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	review := colID(t, st, p.ID, "Chờ nghiệm thu")
	st.col(p.ID, review).TaskCount = 2
	// Đổi tên, giữ nhóm in_progress: vẫn được.
	if _, err := svc.UpdateColumn(ctx, mgrA, p.ID, review, "Chờ duyệt", "in_progress"); err != nil {
		t.Fatalf("đổi tên cột còn việc phải được: %v", err)
	}
	// Đổi sang done khi còn việc: chặn, để báo cáo không tính nhầm việc chưa nghiệm thu là xong.
	_, err := svc.UpdateColumn(ctx, mgrA, p.ID, review, "Chờ duyệt", "done")
	expectErr(t, err, domain.ErrColumnGroupHasTasks)
	if got := st.col(p.ID, review).StatusGroup; got != domain.GroupInProgress {
		t.Fatalf("nhóm không được đổi, got %q", got)
	}
	// Cột hết việc thì đổi nhóm bình thường.
	st.col(p.ID, review).TaskCount = 0
	if _, err := svc.UpdateColumn(ctx, mgrA, p.ID, review, "Chờ duyệt", "done"); err != nil {
		t.Fatal(err)
	}
}

// R02: đổi nhóm cột todo → in_progress không đưa được việc thiếu Story Point vào nhóm đang làm, vì #17
// chặn mọi cột còn việc (TaskCount đếm cả việc cha lẫn con — câu SQL kiểm ở test tích hợp
// TestColumnGroupChange_R02_BlockedWhileColumnHasTasks_17).
func TestUpdateColumn_R02_TodoColumnWithTasksCannotEnterInProgress_17(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	todo := colID(t, st, p.ID, "Cần làm")
	st.col(p.ID, todo).TaskCount = 1
	_, err := svc.UpdateColumn(ctx, mgrA, p.ID, todo, "Cần làm", "in_progress")
	expectErr(t, err, domain.ErrColumnGroupHasTasks)
	if got := st.col(p.ID, todo).StatusGroup; got != domain.GroupTodo {
		t.Fatalf("nhóm không được đổi, got %q", got)
	}
	st.col(p.ID, todo).TaskCount = 0
	if _, err := svc.UpdateColumn(ctx, mgrA, p.ID, todo, "Cần làm", "in_progress"); err != nil {
		t.Fatalf("cột rỗng phải đổi được nhóm: %v", err)
	}
}

func TestDeleteColumn_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	todo := colID(t, st, p.ID, "Cần làm")
	b, err := svc.DeleteColumn(ctx, mgrA, p.ID, todo)
	if err != nil {
		t.Fatal(err)
	}
	for i, c := range b.Columns {
		if c.Position != i {
			t.Fatalf("vị trí phải liên tục: %+v", b.Columns)
		}
	}
	for _, tr := range b.Transitions {
		if tr.FromColumnID == todo || tr.ToColumnID == todo {
			t.Fatal("luật của cột đã xóa phải mất")
		}
	}
	// Cột còn việc → cảnh báo, không xóa.
	st.col(p.ID, colID(t, st, p.ID, "Tồn đọng")).TaskCount = 2
	_, err = svc.DeleteColumn(ctx, mgrA, p.ID, colID(t, st, p.ID, "Tồn đọng"))
	expectErr(t, err, domain.ErrColumnHasTasks)
	// Cột done cuối cùng.
	_, err = svc.DeleteColumn(ctx, mgrA, p.ID, colID(t, st, p.ID, "Hoàn thành"))
	expectErr(t, err, domain.ErrBoardNeedsDoneColumn)
	// Tối thiểu 2 cột.
	if _, err := svc.DeleteColumn(ctx, mgrA, p.ID, colID(t, st, p.ID, "Đang làm")); err != nil {
		t.Fatal(err)
	}
	st.col(p.ID, colID(t, st, p.ID, "Tồn đọng")).TaskCount = 0
	_, err = svc.DeleteColumn(ctx, mgrA, p.ID, colID(t, st, p.ID, "Chờ nghiệm thu"))
	if err != nil {
		t.Fatal(err)
	}
	_, err = svc.DeleteColumn(ctx, mgrA, p.ID, colID(t, st, p.ID, "Tồn đọng"))
	expectErr(t, err, domain.ErrColumnCount)
	st.members[p.ID][member.UserID] = true
	_, err = svc.DeleteColumn(ctx, member, p.ID, colID(t, st, p.ID, "Tồn đọng"))
	expectErr(t, err, domain.ErrForbidden)
}

func TestReorderColumns_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	cols, _ := st.ListColumns(ctx, p.ID)
	ids := make([]uuid.UUID, 0, len(cols))
	for i := len(cols) - 1; i >= 0; i-- {
		ids = append(ids, cols[i].ID)
	}
	b, err := svc.ReorderColumns(ctx, mgrA, p.ID, ids)
	if err != nil {
		t.Fatal(err)
	}
	if b.Columns[0].Name != "Hoàn thành" || b.Columns[4].Name != "Tồn đọng" {
		t.Fatalf("cols = %+v", b.Columns)
	}
	_, err = svc.ReorderColumns(ctx, mgrA, p.ID, ids[:3])
	expectErr(t, err, domain.ErrInvalidColumnOrder)
	dup := append([]uuid.UUID{ids[0]}, ids[:4]...)
	_, err = svc.ReorderColumns(ctx, mgrA, p.ID, dup)
	expectErr(t, err, domain.ErrInvalidColumnOrder)
}

// ---- luật chuyển ----

func TestReplaceTransitions_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	backlog := colID(t, st, p.ID, "Tồn đọng")
	done := colID(t, st, p.ID, "Hoàn thành")
	ok := []domain.Transition{{FromColumnID: backlog, ToColumnID: done, Role: domain.TransitionManager}}
	b, err := svc.ReplaceTransitions(ctx, mgrA, p.ID, ok)
	if err != nil || len(b.Transitions) != 1 {
		t.Fatalf("b=%+v err=%v", b, err)
	}
	cases := []struct {
		name string
		ts   []domain.Transition
		want error
	}{
		{"Member vào Done", []domain.Transition{{FromColumnID: backlog, ToColumnID: done, Role: domain.TransitionMember}}, domain.ErrMemberTransitionToDone},
		{"cùng cột", []domain.Transition{{FromColumnID: backlog, ToColumnID: backlog, Role: domain.TransitionManager}}, domain.ErrInvalidTransition},
		{"cột lạ", []domain.Transition{{FromColumnID: backlog, ToColumnID: uuid.New(), Role: domain.TransitionManager}}, domain.ErrColumnNotFound},
		{"vai trò sai", []domain.Transition{{FromColumnID: backlog, ToColumnID: done, Role: "ceo"}}, domain.ErrInvalidTransitionRole},
		{"trùng", append(ok, ok...), domain.ErrDuplicateTransition},
	}
	for _, c := range cases {
		_, err := svc.ReplaceTransitions(ctx, mgrA, p.ID, c.ts)
		expectErr(t, err, c.want)
	}
	if len(st.transitions[p.ID]) != 1 {
		t.Fatal("luật không hợp lệ không được ghi")
	}
	_, err = svc.ReplaceTransitions(ctx, ceo, p.ID, ok)
	expectErr(t, err, domain.ErrForbidden)
	// Ai xem được dự án thì đọc được cấu hình.
	if _, err := svc.GetBoard(ctx, ceo, p.ID); err != nil {
		t.Fatal(err)
	}
	_, err = svc.GetBoard(ctx, member, p.ID)
	expectErr(t, err, domain.ErrProjectNotFound)
}

// ---- quyền ghi theo vai trò (CLAUDE.md §5.2: CEO không có thao tác ghi) ----

func TestWriteOps_ForbiddenForNonManager_CF03(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	st.users[member.UserID] = domain.MemberCandidate{UserID: member.UserID, Role: domain.RoleMember, Status: domain.UserStatusActive}
	if err := svc.AddMember(ctx, mgrA, p.ID, member.UserID); err != nil {
		t.Fatal(err)
	}
	backlog := colID(t, st, p.ID, "Tồn đọng")
	todo := colID(t, st, p.ID, "Cần làm")
	ids := make([]uuid.UUID, 0, len(st.columns[p.ID]))
	for _, c := range st.columns[p.ID] {
		ids = append(ids, c.ID)
	}
	ops := map[string]func(authz.Principal) error{
		"Update": func(a authz.Principal) error {
			_, err := svc.Update(ctx, a, p.ID, project.Input{Name: "X"})
			return err
		},
		"ListCandidates": func(a authz.Principal) error { _, err := svc.ListCandidates(ctx, a, p.ID, ""); return err },
		"AddMember":      func(a authz.Principal) error { return svc.AddMember(ctx, a, p.ID, uuid.New()) },
		"RemoveMember":   func(a authz.Principal) error { return svc.RemoveMember(ctx, a, p.ID, member.UserID) },
		"AddColumn": func(a authz.Principal) error {
			_, err := svc.AddColumn(ctx, a, p.ID, "Kiểm thử", "in_progress")
			return err
		},
		"UpdateColumn": func(a authz.Principal) error {
			_, err := svc.UpdateColumn(ctx, a, p.ID, todo, "Việc cần làm", "todo")
			return err
		},
		"DeleteColumn":   func(a authz.Principal) error { _, err := svc.DeleteColumn(ctx, a, p.ID, backlog); return err },
		"ReorderColumns": func(a authz.Principal) error { _, err := svc.ReorderColumns(ctx, a, p.ID, ids); return err },
		"ReplaceTransitions": func(a authz.Principal) error {
			_, err := svc.ReplaceTransitions(ctx, a, p.ID, nil)
			return err
		},
		// CF-05: giới hạn WIP cũng chỉ Manager phụ trách được đổi.
		"SetWIPLimit": func(a authz.Principal) error { _, err := svc.SetWIPLimit(ctx, a, p.ID, 7); return err },
	}
	actors := []struct {
		name  string
		actor authz.Principal
		want  error
	}{
		{"CEO chỉ xem", ceo, domain.ErrForbidden},
		{"Member là thành viên", member, domain.ErrForbidden},
		{"Manager khác không thuộc dự án", mgrB, domain.ErrProjectNotFound},
		{"Admin", admin, domain.ErrProjectNotFound},
	}
	for _, a := range actors {
		for name, op := range ops {
			t.Run(a.name+"/"+name, func(t *testing.T) {
				expectErr(t, op(a.actor), a.want)
			})
		}
	}
	// Không thao tác nào ở trên được làm thay đổi bảng.
	if len(st.columns[p.ID]) != 5 {
		t.Fatalf("bảng bị đổi: %d cột", len(st.columns[p.ID]))
	}
}

// IDOR: dùng mã cột có thật của dự án B trên đường dẫn dự án A → không tìm thấy, dự án B không đổi.
func TestColumnOps_CrossProjectColumn_CF03(t *testing.T) {
	svc, st, pA := setup(t)
	ctx := context.Background()
	pB, err := svc.Create(ctx, mgrA, project.Input{Name: "Dự án B"})
	if err != nil {
		t.Fatal(err)
	}
	colB := colID(t, st, pB.ID, "Cần làm")
	backlogA := colID(t, st, pA.ID, "Tồn đọng")

	_, err = svc.UpdateColumn(ctx, mgrA, pA.ID, colB, "Đổi tên", "todo")
	expectErr(t, err, domain.ErrColumnNotFound)
	_, err = svc.DeleteColumn(ctx, mgrA, pA.ID, colB)
	expectErr(t, err, domain.ErrColumnNotFound)
	_, err = svc.ReplaceTransitions(ctx, mgrA, pA.ID, []domain.Transition{{FromColumnID: backlogA, ToColumnID: colB, Role: domain.TransitionManager}})
	expectErr(t, err, domain.ErrColumnNotFound)
	_, err = svc.ReorderColumns(ctx, mgrA, pA.ID, []uuid.UUID{colB})
	expectErr(t, err, domain.ErrInvalidColumnOrder)

	if len(st.columns[pB.ID]) != 5 || st.col(pB.ID, colB).Name != "Cần làm" {
		t.Fatal("cột của dự án B bị thay đổi")
	}
}

// ---- giới hạn WIP (CF-05) ----

func TestSetWIPLimit_ManagerOnly_CF05(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	if p.WIPLimit != domain.WIPLimitDefault {
		t.Fatalf("default wip = %d, want %d", p.WIPLimit, domain.WIPLimitDefault)
	}
	got, err := svc.SetWIPLimit(ctx, mgrA, p.ID, 3)
	if err != nil || got.WIPLimit != 3 {
		t.Fatalf("set wip: %v, %+v", err, got)
	}
	// Manager khác không phải thành viên → không thấy dự án; CEO/Admin xem được hoặc không, đều không sửa được.
	_, err = svc.SetWIPLimit(ctx, mgrB, p.ID, 4)
	expectErr(t, err, domain.ErrProjectNotFound)
	_, err = svc.SetWIPLimit(ctx, ceo, p.ID, 4)
	expectErr(t, err, domain.ErrForbidden)
	if st.projects[p.ID].WIPLimit != 3 {
		t.Fatalf("wip changed by non-manager")
	}
}

func TestSetWIPLimit_Range_CF05(t *testing.T) {
	svc, _, p := setup(t)
	for _, n := range []int{0, -1, 21} {
		_, err := svc.SetWIPLimit(context.Background(), mgrA, p.ID, n)
		expectErr(t, err, domain.ErrInvalidWIPLimit)
	}
	for _, n := range []int{1, 20} {
		if _, err := svc.SetWIPLimit(context.Background(), mgrA, p.ID, n); err != nil {
			t.Fatalf("wip %d: %v", n, err)
		}
	}
}

// setupTransfer: dự án do mgrA phụ trách, mgrB là Manager đang hoạt động nhưng chưa tham gia.
func setupTransfer(t *testing.T) (*project.Service, *fakeStore, domain.Project) {
	t.Helper()
	svc, st, p := setup(t)
	st.users[mgrA.UserID] = domain.MemberCandidate{UserID: mgrA.UserID, FullName: "An", Role: domain.RoleManager, Status: domain.UserStatusActive}
	st.users[mgrB.UserID] = domain.MemberCandidate{UserID: mgrB.UserID, FullName: "Bình", Role: domain.RoleManager, Status: domain.UserStatusActive}
	p.ManagerName = "An"
	st.projects[p.ID] = p
	st.acts, st.locks = nil, 0
	return svc, st, p
}

func TestTransferManager_Success_CF03(t *testing.T) {
	for _, actor := range []authz.Principal{admin, ceo} {
		t.Run(string(actor.Role), func(t *testing.T) {
			svc, st, p := setupTransfer(t)
			got, err := svc.TransferManager(context.Background(), actor, p.ID, mgrB.UserID)
			if err != nil {
				t.Fatal(err)
			}
			if got.ManagerID != mgrB.UserID || got.ManagerName != "Bình" || st.projects[p.ID].ManagerID != mgrB.UserID {
				t.Fatalf("người phụ trách = %+v", got)
			}
			if !st.members[p.ID][mgrA.UserID] || !st.members[p.ID][mgrB.UserID] {
				t.Fatalf("người cũ và người mới đều phải là thành viên: %v", st.members[p.ID])
			}
			if st.locks != 1 {
				t.Fatalf("phải khóa dự án đúng một lần, nhận %d", st.locks)
			}
			if len(st.shareLocks) != 1 || st.shareLocks[0] != mgrB.UserID {
				t.Fatalf("phải đọc người nhận kèm khóa FOR SHARE, nhận %v", st.shareLocks)
			}
			if len(st.acts) != 1 {
				t.Fatalf("nhật ký = %+v", st.acts)
			}
			e := st.acts[0]
			if e.ActorID != actor.UserID || e.Action != activity.ActionUpdate || e.EntityType != activity.EntityProject ||
				e.EntityID != p.ID || !strings.Contains(e.Detail, "chuyển người phụ trách An → Bình") {
				t.Fatalf("nhật ký = %+v", e)
			}
		})
	}
}

func TestTransferManager_AlreadyMember_CF03(t *testing.T) {
	svc, st, p := setupTransfer(t)
	st.members[p.ID][mgrB.UserID] = true
	if _, err := svc.TransferManager(context.Background(), admin, p.ID, mgrB.UserID); err != nil {
		t.Fatal(err)
	}
	if st.projects[p.ID].ManagerID != mgrB.UserID || len(st.members[p.ID]) != 2 {
		t.Fatalf("dự án %+v, thành viên %v", st.projects[p.ID], st.members[p.ID])
	}
}

func TestTransferManager_InvalidRecipient_CF03(t *testing.T) {
	cases := []struct {
		name string
		user *domain.MemberCandidate // nil: không tồn tại
	}{
		{"không tồn tại", nil},
		{"Member", &domain.MemberCandidate{Role: domain.RoleMember, Status: domain.UserStatusActive}},
		{"Admin", &domain.MemberCandidate{Role: domain.RoleAdmin, Status: domain.UserStatusActive}},
		{"CEO", &domain.MemberCandidate{Role: domain.RoleCEO, Status: domain.UserStatusActive}},
		{"Manager chờ kích hoạt", &domain.MemberCandidate{Role: domain.RoleManager, Status: domain.UserStatusPending}},
		{"Manager đã khóa", &domain.MemberCandidate{Role: domain.RoleManager, Status: domain.UserStatusDisabled}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			svc, st, p := setupTransfer(t)
			id := uuid.New()
			if tc.user != nil {
				tc.user.UserID = id
				st.users[id] = *tc.user
			}
			_, err := svc.TransferManager(context.Background(), admin, p.ID, id)
			expectErr(t, err, domain.ErrInvalidProjectManager)
			if st.projects[p.ID].ManagerID != mgrA.UserID || st.members[p.ID][id] || len(st.acts) != 0 {
				t.Fatal("bị từ chối thì không được đổi gì")
			}
		})
	}
}

func TestTransferManager_SameManager_CF03(t *testing.T) {
	svc, st, p := setupTransfer(t)
	// Người đang phụ trách đã bị khóa: vẫn báo trùng, vì xét trùng trước rồi mới xét hợp lệ.
	locked := st.users[mgrA.UserID]
	locked.Status = domain.UserStatusDisabled
	st.users[mgrA.UserID] = locked
	_, err := svc.TransferManager(context.Background(), admin, p.ID, mgrA.UserID)
	expectErr(t, err, domain.ErrProjectManagerSame)
	if len(st.acts) != 0 {
		t.Fatal("không đổi thì không ghi nhật ký")
	}
}

func TestTransferManager_Forbidden_CF03(t *testing.T) {
	svc, st, p := setupTransfer(t)
	for name, actor := range map[string]authz.Principal{"Manager phụ trách": mgrA, "Manager khác": mgrB, "Member": member} {
		t.Run(name, func(t *testing.T) {
			// Dự án không có cũng trả 403, để không dò được dự án nào tồn tại.
			for _, id := range []uuid.UUID{p.ID, uuid.New()} {
				_, err := svc.TransferManager(context.Background(), actor, id, mgrB.UserID)
				expectErr(t, err, domain.ErrForbidden)
			}
		})
	}
	if st.projects[p.ID].ManagerID != mgrA.UserID || st.locks != 0 {
		t.Fatal("không có quyền thì không được đụng tới dự án")
	}
}

func TestTransferManager_ClosedProject_CF03(t *testing.T) {
	for _, status := range []domain.ProjectStatus{"completed", "cancelled"} {
		t.Run(string(status), func(t *testing.T) {
			svc, st, p := setupTransfer(t)
			p.Status = status
			st.projects[p.ID] = p
			got, err := svc.TransferManager(context.Background(), admin, p.ID, mgrB.UserID)
			if err != nil || got.ManagerID != mgrB.UserID || got.Status != status {
				t.Fatalf("dự án đã đóng vẫn chuyển được và giữ trạng thái: %+v, %v", got, err)
			}
		})
	}
}

func TestTransferManager_NotFound_CF03(t *testing.T) {
	svc, _, _ := setupTransfer(t)
	for _, actor := range []authz.Principal{admin, ceo} {
		_, err := svc.TransferManager(context.Background(), actor, uuid.New(), mgrB.UserID)
		expectErr(t, err, domain.ErrProjectNotFound)
	}
}

// Dự án được chuyển đi ngay khi Manager cũ đang chờ khóa: mọi thao tác cấu hình của người cũ phải nhận 403.
func TestTransferManager_OldManagerLosesRace_CF03(t *testing.T) {
	ops := map[string]func(*project.Service, uuid.UUID) error{
		"sửa dự án": func(s *project.Service, id uuid.UUID) error {
			_, err := s.Update(context.Background(), mgrA, id, project.Input{Name: "Tên mới"})
			return err
		},
		"đặt WIP": func(s *project.Service, id uuid.UUID) error {
			_, err := s.SetWIPLimit(context.Background(), mgrA, id, 3)
			return err
		},
		"thêm cột": func(s *project.Service, id uuid.UUID) error {
			_, err := s.AddColumn(context.Background(), mgrA, id, "QA", "in_progress")
			return err
		},
		"gỡ người vừa nhận dự án": func(s *project.Service, id uuid.UUID) error {
			return s.RemoveMember(context.Background(), mgrA, id, mgrB.UserID)
		},
	}
	for name, op := range ops {
		t.Run(name, func(t *testing.T) {
			svc, st, p := setupTransfer(t)
			st.members[p.ID][mgrB.UserID] = true
			st.onLock = func() {
				if err := st.UpdateManager(context.Background(), p.ID, mgrB.UserID); err != nil {
					t.Fatal(err)
				}
			}
			expectErr(t, op(svc, p.ID), domain.ErrForbidden)
			if !st.members[p.ID][mgrB.UserID] || len(st.acts) != 0 {
				t.Fatal("bị từ chối thì không được đổi gì")
			}
		})
	}
}

type fakeCloser struct{ calls [][2]uuid.UUID }

func (f *fakeCloser) DisconnectMember(pid, uid uuid.UUID) int {
	f.calls = append(f.calls, [2]uuid.UUID{pid, uid})
	return 1
}

// #9: gỡ thành viên thành công thì ngắt kết nối realtime của người đó trong dự án;
// gỡ bị từ chối thì không ngắt gì.
func TestRemoveMember_DisconnectsRealtime_CF04(t *testing.T) {
	svc, st, p := setup(t)
	closer := &fakeCloser{}
	svc.WithSessions(closer)
	ctx := context.Background()
	st.users[member.UserID] = domain.MemberCandidate{UserID: member.UserID, Role: domain.RoleMember, Status: domain.UserStatusActive}
	if err := svc.AddMember(ctx, mgrA, p.ID, member.UserID); err != nil {
		t.Fatal(err)
	}

	expectErr(t, svc.RemoveMember(ctx, mgrA, p.ID, mgrA.UserID), domain.ErrCannotRemoveProjectManager)
	expectErr(t, svc.RemoveMember(ctx, member, p.ID, member.UserID), domain.ErrForbidden)
	if len(closer.calls) != 0 {
		t.Fatalf("gỡ bị từ chối mà vẫn ngắt: %v", closer.calls)
	}
	if err := svc.RemoveMember(ctx, mgrA, p.ID, member.UserID); err != nil {
		t.Fatal(err)
	}
	if len(closer.calls) != 1 || closer.calls[0] != [2]uuid.UUID{p.ID, member.UserID} {
		t.Fatalf("calls = %v, muốn đúng 1 lần (dự án, người bị gỡ)", closer.calls)
	}
}

// ---- H5: dự án đã đóng thì khóa cấu hình, chỉ cho mở lại ----

func TestClosedProject_ConfigLocked_H5(t *testing.T) {
	for _, closed := range []string{"completed", "cancelled"} {
		t.Run(closed, func(t *testing.T) {
			svc, st, p := setup(t)
			ctx := context.Background()
			st.users[member.UserID] = domain.MemberCandidate{UserID: member.UserID, Role: domain.RoleMember, Status: domain.UserStatusActive}
			if err := svc.AddMember(ctx, mgrA, p.ID, member.UserID); err != nil {
				t.Fatal(err)
			}
			if _, err := svc.Update(ctx, mgrA, p.ID, project.Input{Name: p.Name, Status: closed}); err != nil {
				t.Fatalf("đóng dự án: %v", err)
			}
			todo := colID(t, st, p.ID, st.columns[p.ID][0].Name)
			before := st.snapshot()

			_, err := svc.Update(ctx, mgrA, p.ID, project.Input{Name: "Tên mới", Status: closed})
			expectErr(t, err, domain.ErrProjectConfigClosed)
			_, err = svc.SetWIPLimit(ctx, mgrA, p.ID, 7)
			expectErr(t, err, domain.ErrProjectConfigClosed)
			expectErr(t, svc.AddMember(ctx, mgrA, p.ID, uuid.New()), domain.ErrInvalidProjectMember) // ứng viên không hợp lệ báo trước
			st.users[mgrB.UserID] = domain.MemberCandidate{UserID: mgrB.UserID, Role: domain.RoleManager, Status: domain.UserStatusActive}
			expectErr(t, svc.AddMember(ctx, mgrA, p.ID, mgrB.UserID), domain.ErrProjectConfigClosed)
			expectErr(t, svc.RemoveMember(ctx, mgrA, p.ID, member.UserID), domain.ErrProjectConfigClosed)
			_, err = svc.AddColumn(ctx, mgrA, p.ID, "Cột mới", "todo")
			expectErr(t, err, domain.ErrProjectConfigClosed)
			_, err = svc.UpdateColumn(ctx, mgrA, p.ID, todo, "Đổi tên", "todo")
			expectErr(t, err, domain.ErrProjectConfigClosed)
			_, err = svc.DeleteColumn(ctx, mgrA, p.ID, todo)
			expectErr(t, err, domain.ErrProjectConfigClosed)
			ids := make([]uuid.UUID, 0, len(st.columns[p.ID]))
			for _, c := range slices.Backward(st.columns[p.ID]) {
				ids = append(ids, c.ID)
			}
			_, err = svc.ReorderColumns(ctx, mgrA, p.ID, ids)
			expectErr(t, err, domain.ErrProjectConfigClosed)
			_, err = svc.ReplaceTransitions(ctx, mgrA, p.ID, nil)
			expectErr(t, err, domain.ErrProjectConfigClosed)

			// Không thao tác nào lọt: dữ liệu giữ nguyên.
			if st.projects[p.ID].Name != before.projects[p.ID].Name || st.projects[p.ID].WIPLimit != before.projects[p.ID].WIPLimit {
				t.Fatalf("dự án đã đóng bị sửa: %+v", st.projects[p.ID])
			}
			if len(st.columns[p.ID]) != len(before.columns[p.ID]) || len(st.members[p.ID]) != len(before.members[p.ID]) {
				t.Fatalf("cột/thành viên bị đổi khi dự án đã đóng")
			}
		})
	}
}

func TestClosedProject_ReopenKeepsOtherFields_H5(t *testing.T) {
	svc, st, p := setup(t)
	ctx := context.Background()
	if _, err := svc.Update(ctx, mgrA, p.ID, project.Input{Name: p.Name, Description: "Mô tả gốc", Status: "completed"}); err != nil {
		t.Fatal(err)
	}
	// Client gửi kèm tên/mô tả khác lúc mở lại → chỉ trạng thái đổi, trường khác giữ nguyên.
	got, err := svc.Update(ctx, mgrA, p.ID, project.Input{Name: "Lén đổi tên", Description: "Lén đổi mô tả", Status: "in_progress"})
	if err != nil {
		t.Fatalf("mở lại: %v", err)
	}
	if got.Status != domain.ProjectInProgress || got.Name != p.Name || got.Description != "Mô tả gốc" {
		t.Fatalf("mở lại phải giữ nguyên trường khác: %+v", got)
	}
	// Đã mở lại → sửa cấu hình bình thường.
	if _, err := svc.SetWIPLimit(ctx, mgrA, p.ID, 4); err != nil {
		t.Fatalf("sau khi mở lại vẫn bị khóa: %v", err)
	}
	if st.projects[p.ID].WIPLimit != 4 {
		t.Fatalf("wip = %d", st.projects[p.ID].WIPLimit)
	}
}
