//go:build integration

package postgres

import (
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func TestAISettingRepo_CF12(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	repo := NewAISettingRepo(pool)

	// Migration chèn sẵn một dòng: AI bật, model và timeout NULL → "" / 0 (use case điền giá trị env).
	first, err := repo.GetAI(ctx)
	if err != nil {
		t.Fatalf("GetAI: %v", err)
	}
	if !first.Enabled || first.Model != "" || first.TimeoutSeconds != 0 || first.UpdatedAt.IsZero() {
		t.Errorf("ban đầu = %+v", first)
	}

	admin := newIntegrationUser(t, NewUserRepo(pool), "ai-admin@acme.vn", domain.RoleAdmin)
	if err := repo.SetAI(ctx, false, "gemini-3.6-flash", 29, admin); err != nil {
		t.Fatalf("SetAI: %v", err)
	}
	got, err := repo.GetAI(ctx)
	if err != nil {
		t.Fatalf("GetAI sau khi lưu: %v", err)
	}
	if got.Enabled || got.Model != "gemini-3.6-flash" || got.TimeoutSeconds != 29 || !got.UpdatedAt.After(first.UpdatedAt) {
		t.Errorf("sau khi lưu = %+v", got)
	}
	var by uuid.UUID
	if err := pool.QueryRow(ctx, `SELECT updated_by FROM ai_setting WHERE id = 1`).Scan(&by); err != nil || by != admin {
		t.Errorf("updated_by = %v, err = %v", by, err)
	}

	// Chốt chặn cuối ở CSDL: timeout ngoài 5–29 và dòng thứ hai đều bị từ chối.
	for _, s := range []int{4, 30} {
		wantCheckViolation(t, repo.SetAI(ctx, true, "gemini-3.8-flash", s, admin), "ck_ai_setting_timeout_seconds")
	}
	_, err = pool.Exec(ctx, `INSERT INTO ai_setting (id) VALUES (2)`)
	wantCheckViolation(t, err, "ck_ai_setting_single_row")
}
