package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

type fakeActivity struct {
	err    error
	gotPID uuid.UUID
	gotPg  domain.PageRequest
}

func (f *fakeActivity) ListProject(_ context.Context, _ authz.Principal, pid uuid.UUID, p domain.PageRequest) (domain.Page[activity.Record], error) {
	f.gotPID, f.gotPg = pid, p
	if f.err != nil {
		return domain.Page[activity.Record]{}, f.err
	}
	items := []activity.Record{{ID: uuid.New(), ActorName: "Lan", Action: activity.ActionMove, EntityType: activity.EntityTask}}
	return domain.Page[activity.Record]{Items: items, Page: p.Page, PageSize: p.PageSize, Total: 7}, nil
}

func newActivityAPI(t *testing.T, f *fakeActivity) testAPI {
	t.Helper()
	return newTestAPI(t, func(d *Deps) { d.Activity = f })
}

func TestProjectActivity_OK_Paging_YCPCN15(t *testing.T) {
	f := &fakeActivity{}
	pid := uuid.New()
	rec := newActivityAPI(t, f).do(t, http.MethodGet,
		"/api/v1/projects/"+pid.String()+"/activity?page=2&pageSize=5", "", withToken("valid-manager"))
	if rec.Code != http.StatusOK {
		t.Fatalf("code = %d body=%s", rec.Code, rec.Body)
	}
	if f.gotPID != pid || f.gotPg.Page != 2 || f.gotPg.PageSize != 5 {
		t.Fatalf("tham số = %v %+v", f.gotPID, f.gotPg)
	}
	var body struct {
		Items []struct {
			ActorName  string `json:"actorName"`
			Action     string `json:"action"`
			EntityType string `json:"entityType"`
		} `json:"items"`
		Page, PageSize, Total int
	}
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.Page != 2 || body.PageSize != 5 || body.Total != 7 || len(body.Items) != 1 ||
		body.Items[0].Action != "move" || body.Items[0].EntityType != "task" || body.Items[0].ActorName != "Lan" {
		t.Fatalf("body = %+v", body)
	}
}

func TestProjectActivity_Errors_YCPCN15(t *testing.T) {
	pid := uuid.NewString()
	cases := []struct {
		name, token, path string
		svcErr            error
		want              int
	}{
		{"chưa đăng nhập", "", "/api/v1/projects/" + pid + "/activity", nil, http.StatusUnauthorized},
		{"projectID sai", "valid-ceo", "/api/v1/projects/abc/activity", nil, http.StatusBadRequest},
		{"page không phải số", "valid-ceo", "/api/v1/projects/" + pid + "/activity?page=x", nil, http.StatusBadRequest},
		{"không có quyền", "valid-member", "/api/v1/projects/" + pid + "/activity", domain.ErrForbidden, http.StatusForbidden},
		{"không có dự án", "valid-ceo", "/api/v1/projects/" + pid + "/activity", domain.ErrProjectNotFound, http.StatusNotFound},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			var opts []reqOpt
			if c.token != "" {
				opts = append(opts, withToken(c.token))
			}
			rec := newActivityAPI(t, &fakeActivity{err: c.svcErr}).do(t, http.MethodGet, c.path, "", opts...)
			if rec.Code != c.want {
				t.Fatalf("code = %d, muốn %d; body=%s", rec.Code, c.want, rec.Body)
			}
		})
	}
}

// Nhật ký chỉ đọc: không có route ghi.
func TestProjectActivity_ReadOnly_YCPCN15(t *testing.T) {
	path := "/api/v1/projects/" + uuid.NewString() + "/activity"
	for _, m := range []string{http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete} {
		rec := newActivityAPI(t, &fakeActivity{}).do(t, m, path, "{}", withToken("valid-ceo"))
		if rec.Code != http.StatusMethodNotAllowed && rec.Code != http.StatusNotFound {
			t.Errorf("%s: code = %d, muốn 405/404", m, rec.Code)
		}
	}
}
