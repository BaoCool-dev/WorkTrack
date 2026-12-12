package comment_test

import (
	"context"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
)

// YCPCN-15: viết bình luận để lại một dòng nhật ký, rollback thì mất cùng bình luận.
func TestActivityLog_Comment_YCPCN15(t *testing.T) {
	ctx := context.Background()
	t.Run("viết bình luận → create trên task_comment", func(t *testing.T) {
		f := setup()
		c, err := f.svc.Create(ctx, f.other, f.st.task.ID, "xin chào")
		if err != nil {
			t.Fatal(err)
		}
		if len(f.st.acts) != 1 {
			t.Fatalf("acts = %+v", f.st.acts)
		}
		e := f.st.acts[0]
		if e.Action != activity.ActionCreate || e.EntityType != activity.EntityTaskComment ||
			e.EntityID != c.ID || e.ActorID != f.other.UserID ||
			e.ProjectID == nil || *e.ProjectID != f.st.task.ProjectID {
			t.Fatalf("entry = %+v", e)
		}
	})
	t.Run("thông báo lỗi → không còn dòng log", func(t *testing.T) {
		f := setup()
		f.st.failNotes = true
		if _, err := f.svc.Create(ctx, f.other, f.st.task.ID, "x"); err == nil {
			t.Fatal("phải lỗi")
		}
		if len(f.st.acts) != 0 {
			t.Fatalf("acts = %+v", f.st.acts)
		}
	})
}
