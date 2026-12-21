package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/sprint"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// fakeSprints ghi lại lời gọi; quyền thật kiểm ở sprint.Service (test riêng ở application/sprint).
type fakeSprints struct {
	err       error
	calls     int
	method    string
	pid, id   uuid.UUID
	in        sprint.CreateInput
	actorRole domain.Role
}

func (f *fakeSprints) record(m string, a authz.Principal, pid, id uuid.UUID) domain.Sprint {
	f.calls++
	f.method, f.actorRole, f.pid, f.id = m, a.Role, pid, id
	goal := "Xong đăng nhập"
	at := testNow
	return domain.Sprint{
		ID: uuid.New(), ProjectID: pid, Name: "Chu kỳ 1", Goal: &goal,
		StartDate: time.Date(2026, 12, 21, 0, 0, 0, 0, time.UTC), EndDate: time.Date(2027, 1, 3, 0, 0, 0, 0, time.UTC),
		Status: domain.SprintActive, CreatedAt: testNow, UpdatedAt: testNow, ActivatedAt: &at,
	}
}

func (f *fakeSprints) List(_ context.Context, a authz.Principal, pid uuid.UUID) ([]domain.Sprint, error) {
	s := f.record("list", a, pid, uuid.Nil)
	return []domain.Sprint{s}, f.err
}

func (f *fakeSprints) Create(_ context.Context, a authz.Principal, pid uuid.UUID, in sprint.CreateInput) (domain.Sprint, error) {
	f.in = in
	return f.record("create", a, pid, uuid.Nil), f.err
}

func (f *fakeSprints) Activate(_ context.Context, a authz.Principal, pid, id uuid.UUID) (domain.Sprint, error) {
	return f.record("activate", a, pid, id), f.err
}

func (f *fakeSprints) Close(_ context.Context, a authz.Principal, pid, id uuid.UUID) (domain.Sprint, error) {
	return f.record("close", a, pid, id), f.err
}

func newSprintAPI(t *testing.T, f *fakeSprints) testAPI {
	t.Helper()
	return newTestAPI(t, func(d *Deps) { d.Sprints = f })
}

func TestSprintAPI_HappyPaths_CF13(t *testing.T) {
	pid, sid := uuid.New(), uuid.New()
	base := "/api/v1/projects/" + pid.String() + "/sprints"
	cases := []struct {
		name, method, path, body, want string
		status                         int
	}{
		{"danh sách", http.MethodGet, base, "", "list", http.StatusOK},
		{"tạo", http.MethodPost, base, `{"name":"Chu kỳ 1","goal":"Xong đăng nhập","startDate":"2026-12-21","endDate":"2027-01-03"}`, "create", http.StatusCreated},
		{"kích hoạt", http.MethodPost, base + "/" + sid.String() + "/activate", "", "activate", http.StatusOK},
		{"kết thúc", http.MethodPost, base + "/" + sid.String() + "/close", "", "close", http.StatusOK},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			f := &fakeSprints{}
			rec := newSprintAPI(t, f).do(t, tc.method, tc.path, tc.body, withToken("valid-manager"))
			if rec.Code != tc.status {
				t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
			}
			if f.method != tc.want || f.pid != pid {
				t.Fatalf("gọi sai: %s %s", f.method, f.pid)
			}
			if (tc.want == "activate" || tc.want == "close") && f.id != sid {
				t.Fatalf("sprintID = %s, want %s", f.id, sid)
			}
		})
	}
}

func TestSprintAPI_ResponseShape_CF13(t *testing.T) {
	f := &fakeSprints{}
	pid := uuid.New()
	rec := newSprintAPI(t, f).do(t, http.MethodPost, "/api/v1/projects/"+pid.String()+"/sprints",
		`{"name":"Chu kỳ 1","startDate":"2026-12-21","endDate":"2027-01-03"}`, withToken("valid-manager"))
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
	if f.in.Name != "Chu kỳ 1" || f.in.Goal != nil || !f.in.StartDate.Equal(time.Date(2026, 12, 21, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("input = %+v", f.in)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"id", "projectId", "name", "goal", "startDate", "endDate", "status", "activatedAt", "closedAt"} {
		if _, ok := body[k]; !ok {
			t.Errorf("thiếu trường %q: %v", k, body)
		}
	}
	if body["startDate"] != "2026-12-21" || body["status"] != "active" {
		t.Errorf("body = %v", body)
	}
}

func TestSprintAPI_Errors_CF13(t *testing.T) {
	pid, sid := uuid.New().String(), uuid.New().String()
	base := "/api/v1/projects/" + pid + "/sprints"
	valid := `{"name":"Chu kỳ 1","startDate":"2026-12-21","endDate":"2027-01-03"}`
	cases := []struct {
		name, method, path, body, token string
		svcErr                          error
		status                          int
		code                            string
		reachesService                  bool
	}{
		{"chưa đăng nhập", http.MethodGet, base, "", "", nil, http.StatusUnauthorized, "UNAUTHENTICATED", false},
		{"Member tạo → 403", http.MethodPost, base, valid, "valid-member", domain.ErrForbidden, http.StatusForbidden, "FORBIDDEN", true},
		{"CEO kích hoạt → 403", http.MethodPost, base + "/" + sid + "/activate", "", "valid-ceo", domain.ErrForbidden, http.StatusForbidden, "FORBIDDEN", true},
		{"Admin xem → 404", http.MethodGet, base, "", "valid-admin", domain.ErrProjectNotFound, http.StatusNotFound, "PROJECT_NOT_FOUND", true},
		{"chu kỳ không có → 404", http.MethodPost, base + "/" + sid + "/close", "", "valid-manager", domain.ErrSprintNotFound, http.StatusNotFound, "SPRINT_NOT_FOUND", true},
		{"đã có chu kỳ chạy → 409", http.MethodPost, base + "/" + sid + "/activate", "", "valid-manager", domain.ErrSprintAlreadyActive, http.StatusConflict, "SPRINT_ALREADY_ACTIVE", true},
		{"chuyển sai → 409", http.MethodPost, base + "/" + sid + "/close", "", "valid-manager", domain.ErrSprintInvalidTransition, http.StatusConflict, "SPRINT_INVALID_TRANSITION", true},
		{"dự án đã đóng → 409", http.MethodPost, base, valid, "valid-manager", domain.ErrProjectConfigClosed, http.StatusConflict, "PROJECT_CLOSED", true},
		{"tên rỗng → 422", http.MethodPost, base, valid, "valid-manager", domain.ErrSprintNameInvalid, http.StatusUnprocessableEntity, "SPRINT_NAME_INVALID", true},
		{"ngày sai → 422", http.MethodPost, base, valid, "valid-manager", domain.ErrSprintDatesInvalid, http.StatusUnprocessableEntity, "SPRINT_DATES_INVALID", true},
		{"thiếu ngày → 400", http.MethodPost, base, `{"name":"x"}`, "valid-manager", nil, http.StatusBadRequest, "VALIDATION_FAILED", false},
		{"ngày sai định dạng", http.MethodPost, base, `{"name":"x","startDate":"21/12/2026","endDate":"2027-01-03"}`, "valid-manager", nil, 0, "", false},
		{"sprintID sai", http.MethodPost, base + "/abc/activate", "", "valid-manager", nil, http.StatusBadRequest, "SPRINT_ID_INVALID", false},
		{"projectID sai", http.MethodGet, "/api/v1/projects/abc/sprints", "", "valid-manager", nil, http.StatusBadRequest, "PROJECT_ID_INVALID", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			f := &fakeSprints{err: tc.svcErr}
			var opts []reqOpt
			if tc.token != "" {
				opts = append(opts, withToken(tc.token))
			}
			rec := newSprintAPI(t, f).do(t, tc.method, tc.path, tc.body, opts...)
			if tc.status == 0 { // ngày sai định dạng: dùng lại lỗi ngày của dự án, chỉ cần 4xx và không gọi service
				if rec.Code < 400 || rec.Code >= 500 || f.calls != 0 {
					t.Fatalf("status %d, calls %d", rec.Code, f.calls)
				}
				return
			}
			if rec.Code != tc.status || errCode(t, rec) != tc.code {
				t.Fatalf("status %d code %s, want %d %s", rec.Code, errCode(t, rec), tc.status, tc.code)
			}
			if (f.calls == 1) != tc.reachesService {
				t.Fatalf("calls = %d, reachesService = %v", f.calls, tc.reachesService)
			}
		})
	}
}

// CF-13: ?sprint_id= truyền xuống report.Service; sai định dạng hoặc kèm from/to → 400, không gọi service.
func TestReportAPI_SprintID_CF13(t *testing.T) {
	pid, sid := uuid.NewString(), uuid.New()
	base := "/api/v1/projects/" + pid + "/reports"
	t.Run("hợp lệ", func(t *testing.T) {
		f := &fakeReports{}
		rec := newReportAPI(t, f).do(t, http.MethodGet, base+"?sprint_id="+sid.String(), "", withToken("valid-manager"))
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
		}
		if f.period.SprintID == nil || *f.period.SprintID != sid || f.period.From != nil || f.period.To != nil {
			t.Fatalf("period = %+v", f.period)
		}
	})
	t.Run("chu kỳ không thuộc dự án → 404", func(t *testing.T) {
		f := &fakeReports{err: domain.ErrSprintNotFound}
		rec := newReportAPI(t, f).do(t, http.MethodGet, base+"?sprint_id="+sid.String(), "", withToken("valid-manager"))
		if rec.Code != http.StatusNotFound || errCode(t, rec) != "SPRINT_NOT_FOUND" {
			t.Fatalf("status %d code %s", rec.Code, errCode(t, rec))
		}
	})
	for _, tc := range []struct{ name, query, code string }{
		{"sai định dạng", "?sprint_id=abc", "SPRINT_ID_INVALID"},
		{"kèm from", "?sprint_id=" + sid.String() + "&from=2026-12-01", "SPRINT_PERIOD_CONFLICT"},
		{"kèm to", "?sprint_id=" + sid.String() + "&to=2026-12-31", "SPRINT_PERIOD_CONFLICT"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := &fakeReports{}
			rec := newReportAPI(t, f).do(t, http.MethodGet, base+tc.query, "", withToken("valid-manager"))
			if rec.Code != http.StatusBadRequest || errCode(t, rec) != tc.code || f.calls != 0 {
				t.Fatalf("status %d code %s calls %d", rec.Code, errCode(t, rec), f.calls)
			}
		})
	}
	t.Run("báo cáo công ty bỏ qua sprint_id", func(t *testing.T) {
		f := &fakeReports{}
		rec := newReportAPI(t, f).do(t, http.MethodGet, "/api/v1/reports/company?sprint_id="+sid.String(), "", withToken("valid-ceo"))
		if rec.Code != http.StatusOK || f.period.SprintID != nil {
			t.Fatalf("status %d period %+v", rec.Code, f.period)
		}
	})
}
