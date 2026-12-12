package timelog_test

import (
	"context"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/timelog"
)

// YCPCN-15: ghi/xóa Log time phải để lại một dòng nhật ký trong cùng transaction.
func TestActivityLog_TimeLog_YCPCN15(t *testing.T) {
	ctx := context.Background()
	t.Run("ghi giờ → create trên time_log", func(t *testing.T) {
		f := setup()
		l, err := f.svc.Create(ctx, f.assignee, f.childID, timelog.Input{Minutes: 30, Note: "x"})
		if err != nil {
			t.Fatal(err)
		}
		if len(f.st.acts) != 1 {
			t.Fatalf("acts = %+v", f.st.acts)
		}
		e := f.st.acts[0]
		if e.Action != activity.ActionCreate || e.EntityType != activity.EntityTimeLog ||
			e.EntityID != l.ID || e.ActorID != f.assignee.UserID || e.ProjectID == nil || *e.ProjectID != l.ProjectID {
			t.Fatalf("entry = %+v", e)
		}
	})
	t.Run("xóa giờ → delete trên time_log", func(t *testing.T) {
		f := setup()
		l, _ := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"})
		if err := f.svc.Delete(ctx, f.assignee, l.ID); err != nil {
			t.Fatal(err)
		}
		if len(f.st.acts) != 2 || f.st.acts[1].Action != activity.ActionDelete || f.st.acts[1].EntityID != l.ID {
			t.Fatalf("acts = %+v", f.st.acts)
		}
	})
	t.Run("giao dịch lỗi → không còn dòng log", func(t *testing.T) {
		f := setup()
		f.st.failNew = true
		if _, err := f.svc.Create(ctx, f.assignee, f.parentID, timelog.Input{Minutes: 10, Note: "x"}); err == nil {
			t.Fatal("muốn lỗi")
		}
		if len(f.st.acts) != 0 {
			t.Fatalf("acts = %+v", f.st.acts)
		}
	})
}
