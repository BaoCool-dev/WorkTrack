package setting_test

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/setting"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

type fakeAIStore struct {
	rec  setting.AIRecord
	by   uuid.UUID
	sets int
	err  error
}

func (f *fakeAIStore) GetAI(context.Context) (setting.AIRecord, error) { return f.rec, f.err }

func (f *fakeAIStore) SetAI(_ context.Context, enabled bool, model string, timeoutSeconds int, by uuid.UUID) error {
	if f.err != nil {
		return f.err
	}
	f.sets++
	f.by = by
	f.rec.Enabled, f.rec.Model, f.rec.TimeoutSeconds = enabled, model, timeoutSeconds
	return nil
}

func newAISvc() (*setting.AIService, *fakeAIStore) {
	st := &fakeAIStore{rec: setting.AIRecord{Enabled: true, UpdatedAt: time.Unix(1700000000, 0)}}
	return setting.NewAIService(st, setting.AIDefaults{Model: "gemini-3.6-flash", TimeoutSeconds: 12, APIKeyConfigured: true}), st
}

func TestAISetting_Authz_CF12(t *testing.T) {
	tests := []struct {
		name  string
		actor authz.Principal
		want  error
	}{
		{"admin", admin, nil},
		{"ceo", ceo, nil},
		{"manager", mgr, domain.ErrForbidden},
		{"member", member, domain.ErrForbidden},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc, st := newAISvc()
			if _, err := svc.GetAI(context.Background(), tt.actor); !errors.Is(err, tt.want) {
				t.Errorf("GetAI err = %v, want %v", err, tt.want)
			}
			_, err := svc.UpdateAI(context.Background(), tt.actor, false, "gemini-3.8-flash", 20)
			if !errors.Is(err, tt.want) {
				t.Errorf("UpdateAI err = %v, want %v", err, tt.want)
			}
			if tt.want != nil && st.sets != 0 {
				t.Error("không có quyền mà vẫn ghi cấu hình")
			}
			if tt.want == nil && (st.sets != 1 || st.by != tt.actor.UserID) {
				t.Errorf("sets = %d, by = %v", st.sets, st.by)
			}
		})
	}
}

// Giá trị env chỉ dùng khi CSDL chưa có; đã lưu thì giá trị CSDL thắng, cả với màn cấu hình lẫn ai.Service.
func TestAISetting_StoredValueOverridesDefault_CF12(t *testing.T) {
	svc, _ := newAISvc()
	ctx := context.Background()

	got, err := svc.GetAI(ctx, admin)
	if err != nil {
		t.Fatal(err)
	}
	if !got.Enabled || got.Model != "gemini-3.6-flash" || got.TimeoutSeconds != 12 || !got.APIKeyConfigured ||
		!slices.Equal(got.Models, domain.AIModels) {
		t.Errorf("ban đầu = %+v", got)
	}

	got, err = svc.UpdateAI(ctx, admin, false, "gemini-3.5-flash-lite", 29)
	if err != nil {
		t.Fatal(err)
	}
	if got.Enabled || got.Model != "gemini-3.5-flash-lite" || got.TimeoutSeconds != 29 {
		t.Errorf("sau khi lưu = %+v", got)
	}
	cfg, err := svc.AIConfig(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if want := (ai.Config{Enabled: false, Model: "gemini-3.5-flash-lite", Timeout: 29 * time.Second}); cfg != want {
		t.Errorf("AIConfig = %+v, want %+v", cfg, want)
	}
}

func TestAISetting_InvalidNotSaved_CF12(t *testing.T) {
	tests := []struct {
		name, model string
		timeout     int
		want        error
	}{
		{"model ngoài danh sách", "gemini-2.5-flash", 15, domain.ErrInvalidAIModel},
		{"model rỗng", "", 15, domain.ErrInvalidAIModel},
		{"timeout 4", "gemini-3.8-flash", 4, domain.ErrInvalidAITimeout},
		{"timeout 30", "gemini-3.8-flash", 30, domain.ErrInvalidAITimeout},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc, st := newAISvc()
			if _, err := svc.UpdateAI(context.Background(), admin, true, tt.model, tt.timeout); !errors.Is(err, tt.want) {
				t.Errorf("err = %v, want %v", err, tt.want)
			}
			if st.sets != 0 {
				t.Error("giá trị sai mà vẫn ghi")
			}
		})
	}
}

func TestAISetting_StoreError_CF12(t *testing.T) {
	svc, st := newAISvc()
	st.err = errors.New("db down")
	if _, err := svc.AIConfig(context.Background()); !errors.Is(err, st.err) {
		t.Errorf("AIConfig err = %v", err)
	}
	if _, err := svc.GetAI(context.Background(), admin); !errors.Is(err, st.err) {
		t.Errorf("GetAI err = %v", err)
	}
	if _, err := svc.UpdateAI(context.Background(), admin, true, "gemini-3.8-flash", 15); !errors.Is(err, st.err) {
		t.Errorf("UpdateAI err = %v", err)
	}
}
