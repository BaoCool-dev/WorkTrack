package label_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/label"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

type fakeStore struct {
	items map[uuid.UUID]domain.Label
	inUse map[uuid.UUID]bool
	calls int
	err   error
}

func newStore() *fakeStore {
	return &fakeStore{items: map[uuid.UUID]domain.Label{}, inUse: map[uuid.UUID]bool{}}
}

// taken mô phỏng uq_label_scope_name: tên duy nhất trong cùng phạm vi
// (nhãn chung với nhau, hoặc nhãn riêng của cùng một dự án).
func (f *fakeStore) taken(scope *uuid.UUID, id uuid.UUID, name string) bool {
	for _, l := range f.items {
		if l.ID != id && sameScope(l.ProjectID, scope) && strings.EqualFold(l.Name, name) {
			return true
		}
	}
	return false
}

func (f *fakeStore) List(context.Context) ([]domain.Label, error) {
	f.calls++
	if f.err != nil {
		return nil, f.err
	}
	var out []domain.Label
	for _, l := range f.items {
		out = append(out, l)
	}
	return out, nil
}

func (f *fakeStore) Create(_ context.Context, name string) (uuid.UUID, error) {
	f.calls++
	if f.taken(nil, uuid.Nil, name) {
		return uuid.Nil, domain.ErrLabelNameTaken
	}
	id := uuid.New()
	f.items[id] = domain.Label{ID: id, Name: name}
	return id, nil
}

func (f *fakeStore) Update(_ context.Context, id uuid.UUID, name string) error {
	f.calls++
	l, ok := f.items[id]
	if !ok {
		return domain.ErrLabelNotFound
	}
	if f.taken(nil, id, name) {
		return domain.ErrLabelNameTaken
	}
	l.Name = name
	f.items[id] = l
	return nil
}

func (f *fakeStore) Delete(_ context.Context, id uuid.UUID) error {
	f.calls++
	if _, ok := f.items[id]; !ok {
		return domain.ErrLabelNotFound
	}
	if f.inUse[id] {
		return domain.ErrLabelInUse
	}
	delete(f.items, id)
	return nil
}

func sameScope(a, b *uuid.UUID) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

func (f *fakeStore) ListProject(_ context.Context, projectID uuid.UUID) ([]domain.Label, error) {
	f.calls++
	var out []domain.Label
	for _, l := range f.items {
		if l.ProjectID == nil || *l.ProjectID == projectID {
			out = append(out, l)
		}
	}
	return out, f.err
}

func (f *fakeStore) CreateProject(_ context.Context, projectID uuid.UUID, name string) (uuid.UUID, error) {
	f.calls++
	if f.taken(&projectID, uuid.Nil, name) {
		return uuid.Nil, domain.ErrLabelNameTaken
	}
	id := uuid.New()
	f.items[id] = domain.Label{ID: id, Name: name, ProjectID: &projectID}
	return id, nil
}

// ownedBy: nhãn riêng chỉ sửa/xóa được qua đúng dự án sở hữu (giống WHERE project_id = $1).
func (f *fakeStore) ownedBy(projectID, id uuid.UUID) bool {
	l, ok := f.items[id]
	return ok && l.ProjectID != nil && *l.ProjectID == projectID
}

func (f *fakeStore) UpdateProject(_ context.Context, projectID, id uuid.UUID, name string) error {
	f.calls++
	if !f.ownedBy(projectID, id) {
		return domain.ErrLabelNotFound
	}
	if f.taken(&projectID, id, name) {
		return domain.ErrLabelNameTaken
	}
	l := f.items[id]
	l.Name = name
	f.items[id] = l
	return nil
}

func (f *fakeStore) DeleteProject(_ context.Context, projectID, id uuid.UUID) error {
	f.calls++
	if !f.ownedBy(projectID, id) {
		return domain.ErrLabelNotFound
	}
	if f.inUse[id] {
		return domain.ErrLabelInUse
	}
	delete(f.items, id)
	return nil
}

// fakeProjects mô phỏng project.Service.Get: không thấy dự án → ErrProjectNotFound.
type fakeProjects map[uuid.UUID]domain.Project

func (f fakeProjects) Get(_ context.Context, _ authz.Principal, id uuid.UUID) (domain.Project, error) {
	p, ok := f[id]
	if !ok {
		return domain.Project{}, domain.ErrProjectNotFound
	}
	return p, nil
}

var (
	admin   = authz.Principal{UserID: uuid.New(), Role: domain.RoleAdmin}
	ceo     = authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO}
	manager = authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	member  = authz.Principal{UserID: uuid.New(), Role: domain.RoleMember}
)

func TestList_AnyRole_EmptyNotNil_CF06(t *testing.T) {
	for _, p := range []authz.Principal{admin, ceo, manager, member} {
		xs, err := label.NewService(newStore(), fakeProjects{}).List(context.Background(), p)
		if err != nil || xs == nil {
			t.Fatalf("%s: %v %v", p.Role, xs, err)
		}
	}
	if _, err := label.NewService(newStore(), fakeProjects{}).List(context.Background(), authz.Principal{}); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("principal rỗng: %v", err)
	}
}

func TestList_WrapsStoreError_CF06(t *testing.T) {
	st := newStore()
	st.err = errors.New("boom")
	if _, err := label.NewService(st, fakeProjects{}).List(context.Background(), admin); !errors.Is(err, st.err) {
		t.Fatalf("got %v", err)
	}
}

func TestWrite_OnlyAdminAndCEO_CF06(t *testing.T) {
	ctx := context.Background()
	for _, p := range []authz.Principal{manager, member} {
		st := newStore()
		s := label.NewService(st, fakeProjects{})
		if _, err := s.Create(ctx, p, "Bug"); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("Create %s: %v", p.Role, err)
		}
		if _, err := s.Update(ctx, p, uuid.New(), "Bug"); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("Update %s: %v", p.Role, err)
		}
		if err := s.Delete(ctx, p, uuid.New()); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("Delete %s: %v", p.Role, err)
		}
		if st.calls != 0 {
			t.Fatalf("store bị gọi dù không có quyền")
		}
	}
	for _, p := range []authz.Principal{admin, ceo} {
		if _, err := label.NewService(newStore(), fakeProjects{}).Create(ctx, p, "Bug"); err != nil {
			t.Fatalf("%s: %v", p.Role, err)
		}
	}
}

func TestCreateUpdateDelete_CF06(t *testing.T) {
	ctx := context.Background()
	st := newStore()
	s := label.NewService(st, fakeProjects{})
	l, err := s.Create(ctx, admin, "   Giao   diện ")
	if err != nil || l.Name != "Giao diện" {
		t.Fatalf("chuẩn hóa tên: %+v %v", l, err)
	}
	if _, err := s.Create(ctx, admin, "giao diện"); !errors.Is(err, domain.ErrLabelNameTaken) {
		t.Fatalf("trùng tên không phân biệt hoa thường: %v", err)
	}
	if _, err := s.Create(ctx, admin, "  "); !errors.Is(err, domain.ErrInvalidOrgName) {
		t.Fatalf("tên rỗng: %v", err)
	}
	u, err := s.Update(ctx, admin, l.ID, "UI")
	if err != nil || u.Name != "UI" {
		t.Fatalf("update: %+v %v", u, err)
	}
	if _, err := s.Update(ctx, admin, uuid.New(), "X"); !errors.Is(err, domain.ErrLabelNotFound) {
		t.Fatalf("update không tồn tại: %v", err)
	}
	st.inUse[l.ID] = true
	if err := s.Delete(ctx, admin, l.ID); !errors.Is(err, domain.ErrLabelInUse) {
		t.Fatalf("xóa nhãn đang dùng: %v", err)
	}
	st.inUse[l.ID] = false
	if err := s.Delete(ctx, admin, l.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
}

func projectFixture() (uuid.UUID, fakeProjects) {
	pid := uuid.New()
	return pid, fakeProjects{pid: {ID: pid, ManagerID: manager.UserID}}
}

func TestProjectLabels_OnlyOwningManagerWrites_CF06(t *testing.T) {
	ctx := context.Background()
	pid, projects := projectFixture()
	otherManager := authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	for _, p := range []authz.Principal{otherManager, admin, ceo, member} {
		st := newStore()
		s := label.NewService(st, projects)
		if _, err := s.CreateForProject(ctx, p, pid, "Thanh toán"); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("Create %s: %v", p.Role, err)
		}
		if _, err := s.UpdateForProject(ctx, p, pid, uuid.New(), "X"); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("Update %s: %v", p.Role, err)
		}
		if err := s.DeleteForProject(ctx, p, pid, uuid.New()); !errors.Is(err, domain.ErrForbidden) {
			t.Fatalf("Delete %s: %v", p.Role, err)
		}
		if st.calls != 0 {
			t.Fatalf("%s: store bị gọi dù không có quyền", p.Role)
		}
	}
}

func TestProjectLabels_UnknownProject_CF06(t *testing.T) {
	ctx := context.Background()
	st := newStore()
	s := label.NewService(st, fakeProjects{})
	if _, err := s.ListForProject(ctx, manager, uuid.New()); !errors.Is(err, domain.ErrProjectNotFound) {
		t.Fatalf("list: %v", err)
	}
	if _, err := s.CreateForProject(ctx, manager, uuid.New(), "X"); !errors.Is(err, domain.ErrProjectNotFound) {
		t.Fatalf("create: %v", err)
	}
	if st.calls != 0 {
		t.Fatalf("store bị gọi khi không thấy dự án")
	}
}

func TestProjectLabels_ManagerCRUDAndScope_CF06(t *testing.T) {
	ctx := context.Background()
	pid, projects := projectFixture()
	st := newStore()
	s := label.NewService(st, projects)

	shared, err := s.Create(ctx, admin, "Bug")
	if err != nil {
		t.Fatal(err)
	}
	// Cùng tên với nhãn chung vẫn được, vì khác phạm vi.
	l, err := s.CreateForProject(ctx, manager, pid, "  bug ")
	if err != nil || l.Name != "bug" || l.ProjectID == nil || *l.ProjectID != pid || l.IsShared() {
		t.Fatalf("tạo nhãn riêng: %+v %v", l, err)
	}
	if _, err := s.CreateForProject(ctx, manager, pid, "BUG"); !errors.Is(err, domain.ErrLabelNameTaken) {
		t.Fatalf("trùng tên trong dự án: %v", err)
	}
	xs, err := s.ListForProject(ctx, member, pid)
	if err != nil || len(xs) != 2 {
		t.Fatalf("list chung + riêng: %+v %v", xs, err)
	}
	// Không sửa được nhãn chung qua đường của dự án.
	if _, err := s.UpdateForProject(ctx, manager, pid, shared.ID, "X"); !errors.Is(err, domain.ErrLabelNotFound) {
		t.Fatalf("sửa nhãn chung qua dự án: %v", err)
	}
	if _, err := s.UpdateForProject(ctx, manager, pid, l.ID, "Lỗi"); err != nil {
		t.Fatalf("update: %v", err)
	}
	st.inUse[l.ID] = true
	if err := s.DeleteForProject(ctx, manager, pid, l.ID); !errors.Is(err, domain.ErrLabelInUse) {
		t.Fatalf("xóa nhãn riêng đang dùng: %v", err)
	}
	st.inUse[l.ID] = false
	if err := s.DeleteForProject(ctx, manager, pid, l.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
}
