package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/kanban"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

type fakeKanban struct {
	err      error
	calls    int
	gotID    uuid.UUID
	gotInput kanban.MoveInput
}

func (f *fakeKanban) Board(_ context.Context, _ authz.Principal, pid uuid.UUID) ([]domain.Task, error) {
	f.calls++
	f.gotID = pid
	return []domain.Task{sampleTask(uuid.New())}, f.err
}

func (f *fakeKanban) Move(_ context.Context, _ authz.Principal, id uuid.UUID, in kanban.MoveInput) (domain.Task, error) {
	f.calls++
	f.gotID, f.gotInput = id, in
	t := sampleTask(id)
	t.ColumnID, t.Position, t.Version = in.ColumnID, in.Position, in.Version+1
	return t, f.err
}

// fakeHub ghi lại ai vào phòng nào; test đẩy sự kiện qua kênh ch.
type fakeHub struct {
	joined chan uuid.UUID
	ch     chan []byte
	name   string // họ tên nhận ở lần vào phòng gần nhất; đọc sau khi nhận từ joined
}

func newFakeHub() *fakeHub {
	return &fakeHub{joined: make(chan uuid.UUID, 1), ch: make(chan []byte, 1)}
}

func (h *fakeHub) Join(projectID, _ uuid.UUID, name string) (<-chan []byte, func()) {
	h.name = name
	h.joined <- projectID
	return h.ch, func() {}
}

func newKanbanAPI(t *testing.T, k *fakeKanban, p *fakeProjects) testAPI {
	t.Helper()
	return newTestAPI(t, func(d *Deps) { d.Kanban, d.Projects = k, p })
}

func TestKanbanAPI_Move_PassesInputAndReturnsTask_CF04(t *testing.T) {
	k := &fakeKanban{}
	a := newKanbanAPI(t, k, &fakeProjects{})
	tid, col := uuid.New(), uuid.New()

	rec := a.do(t, http.MethodPost, "/api/v1/tasks/"+tid.String()+"/move",
		`{"columnId":"`+col.String()+`","position":0,"version":3}`, withToken("valid-member"))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d; body=%s", rec.Code, rec.Body)
	}
	// position 0 phải được truyền (con trỏ *int để phân biệt "0" với "thiếu").
	if k.gotID != tid || k.gotInput != (kanban.MoveInput{ColumnID: col, Position: 0, Version: 3}) {
		t.Errorf("input = %+v", k.gotInput)
	}
	var body taskResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Version != 4 || body.Column.ID != col.String() {
		t.Errorf("body = %+v", body)
	}
}

func TestKanbanAPI_Move_BadRequests_CF04(t *testing.T) {
	col := uuid.NewString()
	for name, body := range map[string]string{
		"thiếu cột":      `{"position":0,"version":1}`,
		"thiếu position": `{"columnId":"` + col + `","version":1}`,
		"thiếu version":  `{"columnId":"` + col + `","position":0}`,
		"position âm":    `{"columnId":"` + col + `","position":-1,"version":1}`,
		"version 0":      `{"columnId":"` + col + `","position":0,"version":0}`,
	} {
		t.Run(name, func(t *testing.T) {
			k := &fakeKanban{}
			a := newKanbanAPI(t, k, &fakeProjects{})
			rec := a.do(t, http.MethodPost, "/api/v1/tasks/"+uuid.NewString()+"/move", body, withToken("valid-member"))
			if rec.Code != http.StatusBadRequest {
				t.Errorf("status = %d; body=%s", rec.Code, rec.Body)
			}
			if k.calls != 0 {
				t.Error("service bị gọi với dữ liệu sai")
			}
		})
	}
}

func TestKanbanAPI_Move_ErrorMapping_CF04_CF05(t *testing.T) {
	cases := []struct {
		err    error
		status int
		code   string
	}{
		{domain.ErrTaskVersionConflict, http.StatusConflict, "TASK_VERSION_CONFLICT"},
		{domain.ErrWIPLimitReached, http.StatusConflict, "TASK_WIP_LIMIT"},
		{domain.ErrTransitionNotAllowed, http.StatusUnprocessableEntity, "TRANSITION_NOT_ALLOWED"},
		{domain.ErrMemberTransitionToDone, http.StatusUnprocessableEntity, "TRANSITION_MEMBER_TO_DONE"},
		{domain.ErrTaskStoryPointRequired, http.StatusUnprocessableEntity, "TASK_STORY_POINT_REQUIRED"}, // R02
		{domain.ErrTaskHoursRequired, http.StatusUnprocessableEntity, "TASK_HOURS_REQUIRED"},            // KPI-02
		{domain.ErrTaskNotAssignee, http.StatusForbidden, "TASK_NOT_ASSIGNEE"},
		{domain.ErrForbidden, http.StatusForbidden, "FORBIDDEN"},
	}
	for _, c := range cases {
		t.Run(c.code, func(t *testing.T) {
			a := newKanbanAPI(t, &fakeKanban{err: c.err}, &fakeProjects{})
			rec := a.do(t, http.MethodPost, "/api/v1/tasks/"+uuid.NewString()+"/move",
				`{"columnId":"`+uuid.NewString()+`","position":1,"version":1}`, withToken("valid-member"))
			if rec.Code != c.status || errCode(t, rec) != c.code {
				t.Errorf("got %d %s; want %d %s", rec.Code, errCode(t, rec), c.status, c.code)
			}
		})
	}
}

func TestKanbanAPI_BoardTasks_CF04(t *testing.T) {
	k := &fakeKanban{}
	a := newKanbanAPI(t, k, &fakeProjects{})
	pid := uuid.New()
	rec := a.do(t, http.MethodGet, "/api/v1/projects/"+pid.String()+"/board/tasks", "", withToken("valid-member"))
	if rec.Code != http.StatusOK || k.gotID != pid {
		t.Fatalf("status = %d; body=%s", rec.Code, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), `"items":[`) || !strings.Contains(rec.Body.String(), `"version"`) {
		t.Errorf("body = %s", rec.Body)
	}
}

func TestKanbanAPI_SetWIPLimit_CF05(t *testing.T) {
	p := &fakeProjects{}
	a := newKanbanAPI(t, &fakeKanban{}, p)
	rec := a.do(t, http.MethodPut, "/api/v1/projects/"+uuid.NewString()+"/wip-limit", `{"wipLimit":7}`, withToken("valid-manager"))
	if rec.Code != http.StatusOK || p.gotWIP != 7 || !strings.Contains(rec.Body.String(), `"wipLimit":7`) {
		t.Fatalf("status = %d wip=%d body=%s", rec.Code, p.gotWIP, rec.Body)
	}

	p.err = domain.ErrInvalidWIPLimit
	rec = a.do(t, http.MethodPut, "/api/v1/projects/"+uuid.NewString()+"/wip-limit", `{"wipLimit":99}`, withToken("valid-manager"))
	if rec.Code != http.StatusUnprocessableEntity || errCode(t, rec) != "WIP_LIMIT_INVALID" {
		t.Errorf("status = %d; body=%s", rec.Code, rec.Body)
	}
}

func TestKanbanAPI_RequiresLogin_CF04(t *testing.T) {
	k := &fakeKanban{}
	a := newKanbanAPI(t, k, &fakeProjects{})
	rec := a.do(t, http.MethodPost, "/api/v1/tasks/"+uuid.NewString()+"/move", `{}`)
	if rec.Code != http.StatusUnauthorized || k.calls != 0 {
		t.Errorf("status = %d calls=%d", rec.Code, k.calls)
	}
}

// ---- WebSocket ----

func newWSServer(t *testing.T, p *fakeProjects, h *fakeHub, statuses ...fakeStatuses) *httptest.Server {
	t.Helper()
	st := fakeStatuses{}
	if len(statuses) > 0 {
		st = statuses[0]
	}
	srv := httptest.NewServer(NewRouter(Deps{
		DB: fakePinger{}, Auth: &fakeAuth{}, Accounts: &fakeAccounts{}, Org: &fakeOrg{}, Projects: p,
		Kanban: &fakeKanban{}, Hub: h, Tokens: fakeVerifier{}, UserStatus: st, Now: func() time.Time { return testNow },
	}))
	t.Cleanup(srv.Close)
	return srv
}

func wsURL(srv *httptest.Server, pid uuid.UUID, token string) string {
	return "ws" + strings.TrimPrefix(srv.URL, "http") + "/api/v1/projects/" + pid.String() + "/ws?access_token=" + token
}

func TestWS_RejectsBeforeUpgrade_CF04(t *testing.T) {
	cases := []struct {
		name   string
		token  string
		projEr error
		status int
	}{
		{"không token", "", nil, http.StatusUnauthorized},
		{"token sai", "rác", nil, http.StatusUnauthorized},
		{"không thuộc dự án", "valid-member", domain.ErrProjectNotFound, http.StatusNotFound},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			h := newFakeHub()
			srv := newWSServer(t, &fakeProjects{err: c.projEr}, h)
			conn, resp, err := websocket.Dial(t.Context(), wsURL(srv, uuid.New(), c.token), nil)
			if resp != nil && resp.Body != nil {
				defer func() { _ = resp.Body.Close() }()
			}
			if err == nil {
				_ = conn.CloseNow()
				t.Fatal("kết nối phải bị từ chối")
			}
			if resp == nil || resp.StatusCode != c.status {
				t.Fatalf("resp = %v, want %d", resp, c.status)
			}
			if len(h.joined) != 0 {
				t.Error("không được vào phòng khi bị từ chối")
			}
		})
	}
}

func TestWS_MemberReceivesProjectEvents_CF04(t *testing.T) {
	h := newFakeHub()
	srv := newWSServer(t, &fakeProjects{}, h)
	pid := uuid.New()

	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	conn, resp, err := websocket.Dial(ctx, wsURL(srv, pid, "valid-member"), nil)
	if resp != nil && resp.Body != nil {
		defer func() { _ = resp.Body.Close() }()
	}
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.CloseNow() }()

	if got := <-h.joined; got != pid {
		t.Fatalf("vào phòng %s, want %s", got, pid)
	}
	h.ch <- []byte(`{"type":"task.moved"}`)
	_, msg, err := conn.Read(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if string(msg) != `{"type":"task.moved"}` {
		t.Errorf("msg = %s", msg)
	}
	_ = conn.Close(websocket.StatusNormalClosure, "")
}

type fakeNames struct{ err error }

func (f fakeNames) GetByID(_ context.Context, id uuid.UUID) (domain.User, error) {
	return domain.User{ID: id, FullName: "Phạm Quốc Hùng"}, f.err
}

// L1: tên người mở bảng đi kèm presence; không đọc được tên thì vẫn mở kênh bình thường.
func TestWS_PassesViewerNameToHub_CF04(t *testing.T) {
	for _, c := range []struct {
		name string
		err  error
		want string
	}{
		{"đọc được tên", nil, "Phạm Quốc Hùng"},
		{"lỗi CSDL", errors.New("db"), ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			h := newFakeHub()
			srv := httptest.NewServer(NewRouter(Deps{
				DB: fakePinger{}, Auth: &fakeAuth{}, Accounts: &fakeAccounts{}, Org: &fakeOrg{}, Projects: &fakeProjects{},
				Kanban: &fakeKanban{}, Hub: h, Tokens: fakeVerifier{}, UserStatus: fakeStatuses{}, UserNames: fakeNames{err: c.err},
				Now: func() time.Time { return testNow },
			}))
			defer srv.Close()
			conn, resp, err := websocket.Dial(t.Context(), wsURL(srv, uuid.New(), "valid-ceo"), nil)
			if resp != nil && resp.Body != nil {
				defer func() { _ = resp.Body.Close() }()
			}
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = conn.CloseNow() }()
			<-h.joined
			if h.name != c.want {
				t.Errorf("name = %q, want %q", h.name, c.want)
			}
		})
	}
}

// Mọi endpoint Kanban đều chặn khi thiếu token, trước khi chạm service.
func TestKanbanAPI_AllEndpointsRequireLogin_CF04_CF05(t *testing.T) {
	pid, tid := uuid.NewString(), uuid.NewString()
	for name, req := range map[string][3]string{
		"board":     {http.MethodGet, "/api/v1/projects/" + pid + "/board/tasks", ""},
		"move":      {http.MethodPost, "/api/v1/tasks/" + tid + "/move", `{}`},
		"wip-limit": {http.MethodPut, "/api/v1/projects/" + pid + "/wip-limit", `{"wipLimit":5}`},
	} {
		t.Run(name, func(t *testing.T) {
			k, p := &fakeKanban{}, &fakeProjects{}
			a := newKanbanAPI(t, k, p)
			rec := a.do(t, req[0], req[1], req[2])
			if rec.Code != http.StatusUnauthorized || k.calls != 0 || p.gotWIP != 0 {
				t.Errorf("status = %d calls=%d wip=%d", rec.Code, k.calls, p.gotWIP)
			}
		})
	}
}

// IDOR: người ngoài dự án nhận 404 (không lộ dự án/công việc có tồn tại hay không).
func TestKanbanAPI_OutsiderGetsNotFound_CF04(t *testing.T) {
	a := newKanbanAPI(t, &fakeKanban{err: domain.ErrProjectNotFound}, &fakeProjects{})
	rec := a.do(t, http.MethodGet, "/api/v1/projects/"+uuid.NewString()+"/board/tasks", "", withToken("valid-member"))
	if rec.Code != http.StatusNotFound || errCode(t, rec) != "PROJECT_NOT_FOUND" {
		t.Errorf("board: %d %s", rec.Code, rec.Body)
	}
	a = newKanbanAPI(t, &fakeKanban{err: domain.ErrTaskNotFound}, &fakeProjects{})
	rec = a.do(t, http.MethodPost, "/api/v1/tasks/"+uuid.NewString()+"/move",
		`{"columnId":"`+uuid.NewString()+`","position":0,"version":1}`, withToken("valid-member"))
	if rec.Code != http.StatusNotFound || errCode(t, rec) != "TASK_NOT_FOUND" {
		t.Errorf("move: %d %s", rec.Code, rec.Body)
	}
}

func TestKanbanAPI_BadPathAndBody_CF04_CF05(t *testing.T) {
	col := uuid.NewString()
	cases := map[string][3]string{
		"board id sai":      {http.MethodGet, "/api/v1/projects/khong-phai-uuid/board/tasks", ""},
		"move id sai":       {http.MethodPost, "/api/v1/tasks/123/move", `{"columnId":"` + col + `","position":0,"version":1}`},
		"move JSON hỏng":    {http.MethodPost, "/api/v1/tasks/" + uuid.NewString() + "/move", `{"columnId":`},
		"move cột sai UUID": {http.MethodPost, "/api/v1/tasks/" + uuid.NewString() + "/move", `{"columnId":"abc","position":0,"version":1}`},
		"move position lớn": {http.MethodPost, "/api/v1/tasks/" + uuid.NewString() + "/move", `{"columnId":"` + col + `","position":10001,"version":1}`},
		"wip id sai":        {http.MethodPut, "/api/v1/projects/xyz/wip-limit", `{"wipLimit":5}`},
		"wip sai kiểu":      {http.MethodPut, "/api/v1/projects/" + uuid.NewString() + "/wip-limit", `{"wipLimit":"năm"}`},
	}
	for name, req := range cases {
		t.Run(name, func(t *testing.T) {
			k, p := &fakeKanban{}, &fakeProjects{}
			a := newKanbanAPI(t, k, p)
			tok := "valid-member"
			if req[0] == http.MethodPut {
				tok = "valid-manager"
			}
			rec := a.do(t, req[0], req[1], req[2], withToken(tok))
			if rec.Code != http.StatusBadRequest || k.calls != 0 || p.gotWIP != 0 {
				t.Errorf("status = %d calls=%d body=%s", rec.Code, k.calls, rec.Body)
			}
		})
	}
}

// Quyền đổi WIP do service quyết định; API chỉ ánh xạ đúng mã lỗi.
func TestKanbanAPI_SetWIPLimit_ForbiddenMapping_CF05(t *testing.T) {
	a := newKanbanAPI(t, &fakeKanban{}, &fakeProjects{err: domain.ErrForbidden})
	rec := a.do(t, http.MethodPut, "/api/v1/projects/"+uuid.NewString()+"/wip-limit", `{"wipLimit":5}`, withToken("valid-member"))
	if rec.Code != http.StatusForbidden || errCode(t, rec) != "FORBIDDEN" {
		t.Errorf("status = %d; body=%s", rec.Code, rec.Body)
	}
}

// CF-01: người đã bị khóa không mở lại được WebSocket bằng token cũ (bị từ chối trước khi upgrade).
func TestWS_DisabledAccountRejected_CF01(t *testing.T) {
	h := newFakeHub()
	srv := newWSServer(t, &fakeProjects{}, h, fakeStatuses{disabled: map[uuid.UUID]bool{tokenUserID("valid-member"): true}})
	conn, resp, err := websocket.Dial(t.Context(), wsURL(srv, uuid.New(), "valid-member"), nil)
	if resp != nil && resp.Body != nil {
		defer func() { _ = resp.Body.Close() }()
	}
	if err == nil {
		_ = conn.CloseNow()
		t.Fatal("kết nối của tài khoản bị khóa phải bị từ chối")
	}
	if resp == nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("resp = %v, want 401", resp)
	}
	if len(h.joined) != 0 {
		t.Error("không được vào phòng khi bị từ chối")
	}
}

// expiringVerifier: như fakeVerifier nhưng token hết hạn sau ttl tính từ testNow (h.now() trong test).
type expiringVerifier struct{ ttl time.Duration }

func (v expiringVerifier) Verify(token string, now time.Time) (authz.Principal, error) {
	p, err := fakeVerifier{}.Verify(token, now)
	p.ExpiresAt = testNow.Add(v.ttl)
	return p, err
}

// #9: kênh WebSocket chỉ xác thực lúc bắt tay, nên máy chủ phải tự đóng khi access token hết hạn
// (mã 1008) để client nối lại bằng token mới.
func TestWS_ClosesWhenTokenExpires_CF04(t *testing.T) {
	h := newFakeHub()
	srv := httptest.NewServer(NewRouter(Deps{
		DB: fakePinger{}, Auth: &fakeAuth{}, Accounts: &fakeAccounts{}, Org: &fakeOrg{}, Projects: &fakeProjects{},
		Kanban: &fakeKanban{}, Hub: h, Tokens: expiringVerifier{ttl: 100 * time.Millisecond},
		UserStatus: fakeStatuses{}, Now: func() time.Time { return testNow },
	}))
	t.Cleanup(srv.Close)

	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	conn, resp, err := websocket.Dial(ctx, wsURL(srv, uuid.New(), "valid-member"), nil)
	if resp != nil && resp.Body != nil {
		defer func() { _ = resp.Body.Close() }()
	}
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.CloseNow() }()

	_, _, err = conn.Read(ctx)
	if got := websocket.CloseStatus(err); got != websocket.StatusPolicyViolation {
		t.Fatalf("close status = %v (err %v), muốn 1008 khi token hết hạn", got, err)
	}
}

func TestExpiryTimer_ZeroMeansNoExpiry_CF04(t *testing.T) {
	ch, stop := expiryTimer(time.Time{}, testNow)
	defer stop()
	if ch != nil {
		t.Error("ExpiresAt zero phải trả kênh nil (không bao giờ hết hạn)")
	}
}

// KPI-02: câu báo lỗi là nội dung đã chốt, giao diện hiện nguyên văn.
func TestKanbanAPI_HoursRequiredMessage_KPI02(t *testing.T) {
	a := newKanbanAPI(t, &fakeKanban{err: domain.ErrTaskHoursRequired}, &fakeProjects{})
	rec := a.do(t, http.MethodPost, "/api/v1/tasks/"+uuid.NewString()+"/move",
		`{"columnId":"`+uuid.NewString()+`","position":0,"version":1}`, withToken("valid-manager"))
	if want := "Công việc chưa có giờ nào. Hãy ghi giờ trước khi hoàn thành."; !strings.Contains(rec.Body.String(), want) {
		t.Fatalf("body = %s, want %q", rec.Body, want)
	}
}
