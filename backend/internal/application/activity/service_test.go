package activity_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

type fakeReader struct {
	managers map[uuid.UUID]uuid.UUID
	items    []activity.Record
	gotPage  domain.PageRequest
	listed   bool
}

func (f *fakeReader) ProjectManagerID(_ context.Context, id uuid.UUID) (uuid.UUID, error) {
	m, ok := f.managers[id]
	if !ok {
		return uuid.Nil, domain.ErrProjectNotFound
	}
	return m, nil
}

func (f *fakeReader) ListByProject(_ context.Context, _ uuid.UUID, p domain.PageRequest) ([]activity.Record, int, error) {
	f.listed, f.gotPage = true, p
	return f.items, 42, nil
}

func TestListProject_Authz_YCPCN15(t *testing.T) {
	pid, mgr := uuid.New(), uuid.New()
	cases := []struct {
		name  string
		actor authz.Principal
		want  error
	}{
		{"Manager phụ trách", authz.Principal{UserID: mgr, Role: domain.RoleManager}, nil},
		{"CEO", authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO}, nil},
		// Manager khác nhận 404 giống dự án không tồn tại, không lộ dự án có thật.
		{"Manager khác", authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}, domain.ErrProjectNotFound},
		{"Admin", authz.Principal{UserID: uuid.New(), Role: domain.RoleAdmin}, domain.ErrForbidden},
		{"Member", authz.Principal{UserID: uuid.New(), Role: domain.RoleMember}, domain.ErrForbidden},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			r := &fakeReader{managers: map[uuid.UUID]uuid.UUID{pid: mgr}, items: []activity.Record{{ID: uuid.New()}}}
			res, err := activity.NewService(r).ListProject(t.Context(), c.actor, pid, domain.NewPageRequest(2, 10))
			if !errors.Is(err, c.want) {
				t.Fatalf("err = %v, muốn %v", err, c.want)
			}
			if c.want != nil {
				if r.listed {
					t.Fatal("bị từ chối nhưng vẫn đọc nhật ký")
				}
				return
			}
			if res.Page != 2 || res.PageSize != 10 || res.Total != 42 || len(res.Items) != 1 {
				t.Fatalf("trang = %+v", res)
			}
			if r.gotPage.Offset() != 10 {
				t.Fatalf("offset = %d, muốn 10", r.gotPage.Offset())
			}
		})
	}
}

func TestListProject_NotFound_YCPCN15(t *testing.T) {
	r := &fakeReader{managers: map[uuid.UUID]uuid.UUID{}}
	ceo := authz.Principal{UserID: uuid.New(), Role: domain.RoleCEO}
	_, err := activity.NewService(r).ListProject(t.Context(), ceo, uuid.New(), domain.NewPageRequest(1, 20))
	if !errors.Is(err, domain.ErrProjectNotFound) {
		t.Fatalf("err = %v, muốn ErrProjectNotFound", err)
	}
}
