package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// fakeAI ghi lại lời gọi; quyền thật, timeout và ai_usage_log được kiểm ở ai.Service (application/ai).
type fakeAI struct {
	err     error
	calls   int
	gotPID  uuid.UUID
	gotTID  uuid.UUID
	gotReq  string
	actor   authz.Principal
	suggest []ai.Suggestion
}

func (f *fakeAI) Decompose(_ context.Context, a authz.Principal, pid uuid.UUID, req string) ([]domain.AIDraftTask, error) {
	f.calls++
	f.actor, f.gotPID, f.gotReq = a, pid, req
	if f.err != nil {
		return nil, f.err
	}
	return []domain.AIDraftTask{{Title: "Màn hình đăng nhập", Description: "Form email + mật khẩu", StoryPoint: 3,
		StoryPointReason: "Một form, một API, luật nhập đã rõ."}}, nil
}

func (f *fakeAI) SuggestAssignees(_ context.Context, a authz.Principal, tid uuid.UUID) ([]ai.Suggestion, error) {
	f.calls++
	f.actor, f.gotTID = a, tid
	if f.err != nil {
		return nil, f.err
	}
	return f.suggest, nil
}

func newAIAPI(t *testing.T, f *fakeAI) testAPI {
	t.Helper()
	return newTestAPI(t, func(d *Deps) { d.AI = f })
}

func TestAIAPI_Decompose_OK_CF12(t *testing.T) {
	f := &fakeAI{}
	pid := uuid.New()
	rec := newAIAPI(t, f).do(t, http.MethodPost, "/api/v1/projects/"+pid.String()+"/ai/decompose",
		`{"requirement":"Xây dựng chức năng đăng nhập bằng email"}`, withToken("valid-manager"))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
	if f.gotPID != pid || f.gotReq != "Xây dựng chức năng đăng nhập bằng email" {
		t.Fatalf("gọi sai: %s %q", f.gotPID, f.gotReq)
	}
	var body itemsResponse[aiDraftTaskResponse]
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 1 || body.Items[0].Title != "Màn hình đăng nhập" || body.Items[0].StoryPoint != 3 ||
		body.Items[0].StoryPointReason != "Một form, một API, luật nhập đã rõ." {
		t.Errorf("body = %+v", body)
	}
}

func TestAIAPI_Suggest_OK_CF12(t *testing.T) {
	uid := uuid.New()
	f := &fakeAI{suggest: []ai.Suggestion{{UserID: uid, FullName: "Nguyễn An", Reason: "Có kỹ năng Go Senior", ActiveTasks: 1, WeekMinutes: 600}}}
	tid := uuid.New()
	rec := newAIAPI(t, f).do(t, http.MethodPost, "/api/v1/tasks/"+tid.String()+"/ai/suggest-assignees", "", withToken("valid-manager"))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
	if f.gotTID != tid {
		t.Fatalf("taskID = %s", f.gotTID)
	}
	var body itemsResponse[aiSuggestionResponse]
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 1 || body.Items[0].UserID != uid.String() || body.Items[0].FullName != "Nguyễn An" ||
		body.Items[0].ActiveTasks != 1 || body.Items[0].WeekMinutes != 600 || body.Items[0].Reason == "" {
		t.Errorf("body = %+v", body)
	}
}

func TestAIAPI_Errors_CF12(t *testing.T) {
	pid, tid := uuid.NewString(), uuid.NewString()
	dec := "/api/v1/projects/" + pid + "/ai/decompose"
	sug := "/api/v1/tasks/" + tid + "/ai/suggest-assignees"
	okBody := `{"requirement":"Xây dựng chức năng đăng nhập"}`
	cases := []struct {
		name, path, body, token string
		err                     error
		want                    int
		code                    string
	}{
		{"chưa đăng nhập phân rã", dec, okBody, "", nil, 401, ""},
		{"chưa đăng nhập gợi ý", sug, "", "", nil, 401, ""},
		{"JSON sai", dec, `{`, "valid-manager", nil, 400, "INVALID_JSON"},
		{"thiếu requirement", dec, `{}`, "valid-manager", nil, 400, "VALIDATION_FAILED"},
		{"projectID sai", "/api/v1/projects/abc/ai/decompose", okBody, "valid-manager", nil, 400, ""},
		{"taskID sai", "/api/v1/tasks/abc/ai/suggest-assignees", "", "valid-manager", nil, 400, ""},
		{"member phân rã", dec, okBody, "valid-member", domain.ErrForbidden, 403, "FORBIDDEN"},
		{"ngoài dự án", dec, okBody, "valid-manager", domain.ErrProjectNotFound, 404, "PROJECT_NOT_FOUND"},
		{"việc không thấy", sug, "", "valid-manager", domain.ErrTaskNotFound, 404, "TASK_NOT_FOUND"},
		{"yêu cầu quá ngắn", dec, okBody, "valid-manager", domain.ErrInvalidAIRequirement, 422, "AI_REQUIREMENT_INVALID"},
		{"việc con", sug, "", "valid-manager", domain.ErrAISuggestRootOnly, 422, "AI_SUGGEST_ROOT_ONLY"},
		{"không có ứng viên", sug, "", "valid-manager", domain.ErrAINoCandidates, 409, "AI_NO_CANDIDATES"},
		{"AI quá giờ", dec, okBody, "valid-manager", domain.ErrAITimeout, 504, "AI_TIMEOUT"},
		{"AI không sẵn sàng", sug, "", "valid-manager", domain.ErrAIUnavailable, 503, "AI_UNAVAILABLE"},
		{"AI trả sai", dec, okBody, "valid-manager", domain.ErrAIBadOutput, 502, "AI_BAD_OUTPUT"},
		{"AI đang tắt khi phân rã", dec, okBody, "valid-manager", domain.ErrAIDisabled, 409, "AI_DISABLED"},
		{"AI đang tắt khi gợi ý", sug, "", "valid-manager", domain.ErrAIDisabled, 409, "AI_DISABLED"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f := &fakeAI{err: c.err}
			var opts []reqOpt
			if c.token != "" {
				opts = append(opts, withToken(c.token))
			}
			rec := newAIAPI(t, f).do(t, http.MethodPost, c.path, c.body, opts...)
			if rec.Code != c.want {
				t.Fatalf("status = %d, muốn %d; body %s", rec.Code, c.want, rec.Body)
			}
			if c.code != "" && errCode(t, rec) != c.code {
				t.Errorf("code = %s, muốn %s", errCode(t, rec), c.code)
			}
			if (c.want == 401 || c.want == 400) && f.calls != 0 {
				t.Errorf("không được gọi service khi %d", c.want)
			}
		})
	}
}

func TestAIAPI_RateLimited_PerUser_Returns429_CF12(t *testing.T) {
	f := &fakeAI{}
	a := newTestAPI(t, func(d *Deps) {
		d.AI = f
		d.AILimit = RateLimit{Burst: 2, Every: time.Minute}
	})
	dec := "/api/v1/projects/" + uuid.NewString() + "/ai/decompose"
	body := `{"requirement":"Xây dựng chức năng đăng nhập"}`
	for i := range 2 {
		if rec := a.do(t, http.MethodPost, dec, body, withToken("valid-manager")); rec.Code != http.StatusOK {
			t.Fatalf("lần %d: status = %d", i+1, rec.Code)
		}
	}
	// Gợi ý nhân sự dùng chung hạn mức với phân rã.
	rec := a.do(t, http.MethodPost, "/api/v1/tasks/"+uuid.NewString()+"/ai/suggest-assignees", "", withToken("valid-manager"))
	if rec.Code != http.StatusTooManyRequests || errCode(t, rec) != "RATE_LIMITED" {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
	if got := rec.Header().Get("Retry-After"); got != "60" {
		t.Errorf("Retry-After = %q, muốn 60", got)
	}
	if f.calls != 2 {
		t.Errorf("service bị gọi %d lần, muốn 2", f.calls)
	}
	// Người dùng khác không bị ảnh hưởng (giới hạn theo người, không theo IP).
	if rec := a.do(t, http.MethodPost, dec, body, withToken("valid-member")); rec.Code != http.StatusOK {
		t.Errorf("người khác: status = %d", rec.Code)
	}
}

func TestAIAPI_ClientCanceled_Returns499_CF12(t *testing.T) {
	rec := newAIAPI(t, &fakeAI{err: context.Canceled}).do(t, http.MethodPost,
		"/api/v1/projects/"+uuid.NewString()+"/ai/decompose", `{"requirement":"Xây dựng chức năng đăng nhập"}`, withToken("valid-manager"))
	if rec.Code != statusClientClosedRequest || errCode(t, rec) != "REQUEST_CANCELED" {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
}
