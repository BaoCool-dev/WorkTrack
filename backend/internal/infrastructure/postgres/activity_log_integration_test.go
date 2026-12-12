//go:build integration

package postgres

import (
	"context"
	"errors"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// YCPCN-15: activity_log chỉ thêm, ghi cùng transaction với thao tác chính.

var errRollback = errors.New("cố ý rollback")

func countActivityLog(t *testing.T, ctx context.Context, db interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, entityID uuid.UUID) int {
	t.Helper()
	var n int
	if err := db.QueryRow(ctx, `SELECT count(*) FROM activity_log WHERE entity_id = $1`, entityID).Scan(&n); err != nil {
		t.Fatalf("đếm activity_log: %v", err)
	}
	return n
}

func TestActivityLog_AppendOnly(t *testing.T) {
	pool := newTestPool(t)
	ctx := t.Context()
	mgrID := newIntegrationUser(t, NewUserRepo(pool), "act-mgr@worktrack.local", domain.RoleManager)
	projects := project.NewService(NewProjectRepo(pool), NewProjectTx(pool))
	p, err := projects.Create(ctx, authz.Principal{UserID: mgrID, Role: domain.RoleManager}, project.Input{Name: "Dự án nhật ký"})
	if err != nil {
		t.Fatalf("tạo dự án: %v", err)
	}
	pid := p.ID

	// Tạo dự án đã tự ghi log; đếm mốc trước khi ghi thêm.
	before := countActivityLog(t, ctx, pool, pid)

	// Thêm được, kể cả không có dự án.
	logger := NewActivityLogRepo(pool)
	if err := logger.Log(ctx, activity.Entry{
		ActorID: mgrID, Action: activity.ActionCreate, EntityType: activity.EntityProject,
		EntityID: pid, ProjectID: &pid, Detail: "tạo dự án",
	}); err != nil {
		t.Fatalf("ghi log: %v", err)
	}
	if err := logger.Log(ctx, activity.Entry{
		ActorID: mgrID, Action: activity.ActionUpdate, EntityType: activity.EntityUser, EntityID: mgrID,
	}); err != nil {
		t.Fatalf("ghi log không có dự án: %v", err)
	}
	if n := countActivityLog(t, ctx, pool, pid); n != before+1 {
		t.Fatalf("số log của dự án = %d, muốn %d", n, before+1)
	}

	t.Run("đọc theo dự án: mới nhất trước, có phân trang", func(t *testing.T) {
		r := NewActivityReadRepo(pool)
		if m, err := r.ProjectManagerID(ctx, pid); err != nil || m != mgrID {
			t.Fatalf("ProjectManagerID = %v, %v", m, err)
		}
		if _, err := r.ProjectManagerID(ctx, uuid.New()); !errors.Is(err, domain.ErrProjectNotFound) {
			t.Fatalf("dự án không có: err = %v", err)
		}
		items, total, err := r.ListByProject(ctx, pid, domain.NewPageRequest(1, 1))
		if err != nil {
			t.Fatalf("ListByProject: %v", err)
		}
		if total != before+1 || len(items) != 1 {
			t.Fatalf("total = %d, len = %d; muốn %d, 1", total, len(items), before+1)
		}
		if items[0].Detail != "tạo dự án" || items[0].ActorID != mgrID || items[0].ActorName == "" {
			t.Fatalf("dòng mới nhất = %+v", items[0])
		}
	})

	t.Run("UPDATE bị chặn", func(t *testing.T) {
		_, err := pool.Exec(ctx, `UPDATE activity_log SET detail = 'sửa' WHERE entity_id = $1`, pid)
		if c := checkViolation(err); c != "ck_activity_log_append_only" {
			t.Fatalf("UPDATE: lỗi = %v, muốn ck_activity_log_append_only", err)
		}
	})

	t.Run("DELETE bị chặn", func(t *testing.T) {
		_, err := pool.Exec(ctx, `DELETE FROM activity_log WHERE entity_id = $1`, pid)
		if c := checkViolation(err); c != "ck_activity_log_append_only" {
			t.Fatalf("DELETE: lỗi = %v, muốn ck_activity_log_append_only", err)
		}
	})

	t.Run("TRUNCATE bị chặn", func(t *testing.T) {
		_, err := pool.Exec(ctx, `TRUNCATE activity_log`)
		if c := checkViolation(err); c != "ck_activity_log_append_only" {
			t.Fatalf("TRUNCATE: lỗi = %v, muốn ck_activity_log_append_only", err)
		}
	})

	t.Run("action và entity_type ngoài danh sách bị chặn", func(t *testing.T) {
		err := logger.Log(ctx, activity.Entry{ActorID: mgrID, Action: "hack", EntityType: activity.EntityTask, EntityID: pid})
		if c := checkViolation(err); c != "ck_activity_log_action" {
			t.Fatalf("action lạ: lỗi = %v", err)
		}
		err = logger.Log(ctx, activity.Entry{ActorID: mgrID, Action: activity.ActionCreate, EntityType: "bang_la", EntityID: pid})
		if c := checkViolation(err); c != "ck_activity_log_entity_type" {
			t.Fatalf("entity_type lạ: lỗi = %v", err)
		}
	})

	t.Run("ghi cùng transaction: rollback thì log mất, commit thì còn", func(t *testing.T) {
		entity := uuid.New()
		entry := activity.Entry{ActorID: mgrID, Action: activity.ActionMove, EntityType: activity.EntityTask, EntityID: entity, ProjectID: &pid}
		err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
			if err := NewActivityLogRepo(tx).Log(ctx, entry); err != nil {
				return err
			}
			if n := countActivityLog(t, ctx, tx, entity); n != 1 {
				t.Errorf("trong tx thấy %d log, muốn 1", n)
			}
			return errRollback
		})
		if !errors.Is(err, errRollback) {
			t.Fatalf("BeginFunc: %v", err)
		}
		if n := countActivityLog(t, ctx, pool, entity); n != 0 {
			t.Fatalf("sau rollback còn %d log, muốn 0", n)
		}
		if err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
			return NewActivityLogRepo(tx).Log(ctx, entry)
		}); err != nil {
			t.Fatalf("commit: %v", err)
		}
		if n := countActivityLog(t, ctx, pool, entity); n != 1 {
			t.Fatalf("sau commit có %d log, muốn 1", n)
		}
	})

	t.Run("không xóa được người đã có log", func(t *testing.T) {
		// Người chỉ có log, không bị bảng nào khác tham chiếu.
		actor := newIntegrationUser(t, NewUserRepo(pool), "act-only@worktrack.local", domain.RoleMember)
		if err := logger.Log(ctx, activity.Entry{
			ActorID: actor, Action: activity.ActionUpdate, EntityType: activity.EntityUser, EntityID: actor,
		}); err != nil {
			t.Fatal(err)
		}
		_, err := pool.Exec(ctx, `DELETE FROM app_user WHERE id = $1`, actor)
		if c := fkViolation(err); c != "fk_activity_log_actor" {
			t.Fatalf("xóa actor: lỗi = %v, muốn fk_activity_log_actor", err)
		}
	})

	t.Run("xóa dự án vẫn giữ log, project_id thành NULL", func(t *testing.T) {
		if _, err := pool.Exec(ctx, `DELETE FROM project WHERE id = $1`, pid); err != nil {
			t.Fatalf("xóa dự án: %v", err)
		}
		var nullCount int
		if err := pool.QueryRow(ctx,
			`SELECT count(*) FROM activity_log WHERE entity_id = $1 AND project_id IS NULL`, pid,
		).Scan(&nullCount); err != nil {
			t.Fatal(err)
		}
		if nullCount != before+1 {
			t.Fatalf("log dự án sau xóa: %d dòng project_id NULL, muốn %d", nullCount, before+1)
		}
	})
}
