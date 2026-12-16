package ai_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Khi AI tắt: kiểm quyền dự án vẫn chạy trước, không gọi AI và không ghi ai_usage_log.
func TestAIDisabled_CF12(t *testing.T) {
	tests := []struct {
		name     string
		actor    authz.Principal
		wantDec  error
		wantSugg error
	}{
		{"manager phụ trách", pr(managerID, domain.RoleManager), domain.ErrAIDisabled, domain.ErrAIDisabled},
		{"member vẫn 403", pr(memberID, domain.RoleMember), domain.ErrForbidden, domain.ErrForbidden},
		{"manager khác vẫn 404", pr(uuid.New(), domain.RoleManager), domain.ErrProjectNotFound, domain.ErrTaskNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &fakeAssistant{
				drafts:      [][]domain.AIDraftTask{goodDrafts},
				suggestions: [][]domain.AIRawSuggestion{{{Ref: "U1", Reason: "Giỏi Go"}}},
			}
			st := &fakeStore{candidates: candidates()}
			svc := newSvcWithConfig(a, st, &fakeConfig{cfg: ai.Config{Enabled: false, Timeout: time.Second}})

			if _, err := svc.Decompose(context.Background(), tt.actor, pid, requirement); !errors.Is(err, tt.wantDec) {
				t.Errorf("Decompose err = %v, want %v", err, tt.wantDec)
			}
			if _, err := svc.SuggestAssignees(context.Background(), tt.actor, rootTask); !errors.Is(err, tt.wantSugg) {
				t.Errorf("SuggestAssignees err = %v, want %v", err, tt.wantSugg)
			}
			if a.calls != 0 || len(st.logs) != 0 {
				t.Errorf("calls = %d, logs = %d, muốn 0", a.calls, len(st.logs))
			}
		})
	}
}

// Đổi cấu hình giữa hai lần gọi có hiệu lực ngay, không tạo lại service.
func TestAIConfigAppliesToNextCall_CF12(t *testing.T) {
	a := &fakeAssistant{
		drafts:      [][]domain.AIDraftTask{goodDrafts},
		suggestions: [][]domain.AIRawSuggestion{{{Ref: "U1", Reason: "Giỏi Go"}}},
	}
	st := &fakeStore{candidates: candidates()}
	cfg := &fakeConfig{cfg: ai.Config{Enabled: true, Model: "gemini-3.8-flash", Timeout: time.Second}}
	svc := newSvcWithConfig(a, st, cfg)
	ctx, manager := context.Background(), pr(managerID, domain.RoleManager)

	if _, err := svc.Decompose(ctx, manager, pid, requirement); err != nil {
		t.Fatal(err)
	}
	if a.lastDec.Model != "gemini-3.8-flash" || st.logs[0].Model != "gemini-3.8-flash" {
		t.Errorf("lần 1: model = %q, log = %q", a.lastDec.Model, st.logs[0].Model)
	}

	cfg.cfg.Model = "gemini-3.6-flash"
	if _, err := svc.SuggestAssignees(ctx, manager, rootTask); err != nil {
		t.Fatal(err)
	}
	if a.lastSug.Model != "gemini-3.6-flash" || st.logs[1].Model != "gemini-3.6-flash" {
		t.Errorf("lần 2: model = %q, log = %q", a.lastSug.Model, st.logs[1].Model)
	}

	a.block = true
	cfg.cfg.Timeout = 20 * time.Millisecond
	if _, err := svc.Decompose(ctx, manager, pid, requirement); !errors.Is(err, domain.ErrAITimeout) {
		t.Errorf("lần 3: err = %v, want ErrAITimeout", err)
	}
}

func TestAIConfigReadError_NoCall_CF12(t *testing.T) {
	a := &fakeAssistant{drafts: [][]domain.AIDraftTask{goodDrafts}}
	st := &fakeStore{}
	dbErr := errors.New("db down")
	svc := newSvcWithConfig(a, st, &fakeConfig{err: dbErr})
	if _, err := svc.Decompose(context.Background(), pr(managerID, domain.RoleManager), pid, requirement); !errors.Is(err, dbErr) {
		t.Errorf("err = %v, want %v", err, dbErr)
	}
	if a.calls != 0 {
		t.Error("không đọc được cấu hình thì không được gọi AI")
	}
}
