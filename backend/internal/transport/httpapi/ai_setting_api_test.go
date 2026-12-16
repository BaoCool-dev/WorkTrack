package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

const aiSettingsPath = "/api/v1/settings/ai"

// memAIStore là kho cấu hình trong bộ nhớ. Test dùng setting.AIService thật để kiểm quyền và validate
// xuyên suốt từ HTTP, không lặp lại luật trong fake.
type memAIStore struct {
	rec  setting.AIRecord
	sets int
}

func (m *memAIStore) GetAI(context.Context) (setting.AIRecord, error) { return m.rec, nil }

func (m *memAIStore) SetAI(_ context.Context, enabled bool, model string, timeoutSeconds int, _ uuid.UUID) error {
	m.sets++
	m.rec.Enabled, m.rec.Model, m.rec.TimeoutSeconds = enabled, model, timeoutSeconds
	return nil
}

func newAISettingAPI(t *testing.T) (testAPI, *memAIStore) {
	t.Helper()
	st := &memAIStore{rec: setting.AIRecord{Enabled: true, UpdatedAt: testNow}}
	defaults := setting.AIDefaults{Model: domain.DefaultAIModel(), TimeoutSeconds: 15, APIKeyConfigured: true}
	return newTestAPI(t, func(d *Deps) { d.AISettings = setting.NewAIService(st, defaults) }), st
}

func TestAISettingAPI_Get_CF12(t *testing.T) {
	for _, token := range []string{"valid-admin", "valid-ceo"} {
		t.Run(token, func(t *testing.T) {
			a, _ := newAISettingAPI(t)
			rec := a.do(t, http.MethodGet, aiSettingsPath, "", withToken(token))
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d; body %s", rec.Code, rec.Body)
			}
			var got map[string]any
			if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
			// So đúng tập trường: thêm trường lạ (vd. API key) là test đỏ.
			keys := make([]string, 0, len(got))
			for k := range got {
				keys = append(keys, k)
			}
			slices.Sort(keys)
			want := []string{"apiKeyConfigured", "enabled", "model", "models", "timeoutSeconds", "updatedAt"}
			if !reflect.DeepEqual(keys, want) {
				t.Errorf("trường = %v, muốn %v", keys, want)
			}
			if got["enabled"] != true || got["model"] != "gemini-3.8-flash" || got["timeoutSeconds"] != float64(15) ||
				got["apiKeyConfigured"] != true || len(got["models"].([]any)) != 3 ||
				got["updatedAt"] != testNow.Format(time.RFC3339Nano) {
				t.Errorf("body = %s", rec.Body)
			}
		})
	}
}

func TestAISettingAPI_Put_SavesAndReturnsEffective_CF12(t *testing.T) {
	a, st := newAISettingAPI(t)
	rec := a.do(t, http.MethodPut, aiSettingsPath,
		`{"enabled":false,"model":"gemini-3.6-flash","timeoutSeconds":29}`, withToken("valid-admin"))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d; body %s", rec.Code, rec.Body)
	}
	var got aiSettingsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Enabled || got.Model != "gemini-3.6-flash" || got.TimeoutSeconds != 29 || st.sets != 1 {
		t.Errorf("got %+v, sets %d", got, st.sets)
	}
}

func TestAISettingAPI_Errors_CF12(t *testing.T) {
	ok := `{"enabled":true,"model":"gemini-3.8-flash","timeoutSeconds":15}`
	cases := []struct {
		name, method, body, token string
		want                      int
		code                      string
	}{
		{"chưa đăng nhập GET", http.MethodGet, "", "", 401, ""},
		{"chưa đăng nhập PUT", http.MethodPut, ok, "", 401, ""},
		{"manager GET", http.MethodGet, "", "valid-manager", 403, "FORBIDDEN"},
		{"member GET", http.MethodGet, "", "valid-member", 403, "FORBIDDEN"},
		{"manager PUT", http.MethodPut, ok, "valid-manager", 403, "FORBIDDEN"},
		{"member PUT", http.MethodPut, ok, "valid-member", 403, "FORBIDDEN"},
		{"thiếu enabled", http.MethodPut, `{"model":"gemini-3.8-flash","timeoutSeconds":15}`, "valid-admin", 400, "VALIDATION_FAILED"},
		{"timeout không nguyên", http.MethodPut, `{"enabled":true,"model":"gemini-3.8-flash","timeoutSeconds":5.5}`, "valid-admin", 400, ""},
		{"model ngoài danh sách", http.MethodPut, `{"enabled":true,"model":"gemini-2.5-flash","timeoutSeconds":15}`, "valid-admin", 422, "AI_MODEL_INVALID"},
		{"timeout 4", http.MethodPut, `{"enabled":true,"model":"gemini-3.8-flash","timeoutSeconds":4}`, "valid-admin", 422, "AI_TIMEOUT_INVALID"},
		{"timeout 30", http.MethodPut, `{"enabled":true,"model":"gemini-3.8-flash","timeoutSeconds":30}`, "valid-ceo", 422, "AI_TIMEOUT_INVALID"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			a, st := newAISettingAPI(t)
			var opts []reqOpt
			if c.token != "" {
				opts = append(opts, withToken(c.token))
			}
			rec := a.do(t, c.method, aiSettingsPath, c.body, opts...)
			if rec.Code != c.want {
				t.Fatalf("status = %d, muốn %d; body %s", rec.Code, c.want, rec.Body)
			}
			if c.code != "" && errCode(t, rec) != c.code {
				t.Errorf("code = %s, muốn %s", errCode(t, rec), c.code)
			}
			if st.sets != 0 {
				t.Error("không được ghi cấu hình khi yêu cầu bị từ chối")
			}
		})
	}
}
