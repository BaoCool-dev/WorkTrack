package task_test

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/task"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// actions trả chuỗi "action:entity" của các dòng log, để so sánh gọn.
func actions(xs []activity.Entry) string {
	var out []string
	for _, e := range xs {
		out = append(out, string(e.Action)+":"+string(e.EntityType))
	}
	return strings.Join(out, ",")
}

func TestActivityLog_Tasks_YCPCN15(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	created := e.create(t, task.Input{
		Title: "Thiết kế API", StoryPoint: ptr(3), AssigneeID: &e.member.UserID, LabelIDs: []uuid.UUID{e.label},
	})
	if got := actions(e.st.logs); got != "create:task,assign:task,attach:label" {
		t.Fatalf("log khi tạo: %s", got)
	}
	first := e.st.logs[0]
	if first.ActorID != e.mgr.UserID || first.EntityID != created.ID || *first.ProjectID != e.project.ID || first.Detail != "Thiết kế API" {
		t.Fatalf("dòng create sai: %+v", first)
	}

	e.st.logs = nil
	_, err := e.svc.Update(ctx, e.mgr, created.ID, task.Input{Title: "API v2", StoryPoint: ptr(5)})
	if err != nil {
		t.Fatal(err)
	}
	if got := actions(e.st.logs); got != "update:task,assign:task,detach:label" {
		t.Fatalf("log khi sửa: %s", got)
	}
	if d := e.st.logs[0].Detail; d != "tiêu đề: Thiết kế API -> API v2; SP: 3 -> 5" {
		t.Fatalf("detail sửa: %q", d)
	}
	if d := e.st.logs[1].Detail; !strings.HasSuffix(d, "-> chưa có") {
		t.Fatalf("detail đổi người nhận: %q", d)
	}

	e.st.logs = nil
	if _, err := e.svc.Claim(ctx, e.member, created.ID); err != nil {
		t.Fatal(err)
	}
	if got := actions(e.st.logs); got != "assign:task" {
		t.Fatalf("log khi nhận việc: %s", got)
	}
}

func TestActivityLog_TaskErrorWritesNothing_YCPCN15(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	created := e.create(t, task.Input{Title: "x", AssigneeID: &e.mgr.UserID})
	e.st.logs = nil

	// Member không sửa được; nhận việc đã có người nhận bị chặn trong transaction.
	if _, err := e.svc.Update(ctx, e.member, created.ID, task.Input{Title: "y"}); err == nil {
		t.Fatal("Member không được sửa công việc")
	}
	if _, err := e.svc.Claim(ctx, e.member, created.ID); err == nil {
		t.Fatal("không được nhận việc đã có người nhận")
	}
	other := authz.Principal{UserID: uuid.New(), Role: domain.RoleManager}
	if _, err := e.svc.Create(ctx, other, e.project.ID, task.Input{Title: "z"}); err == nil {
		t.Fatal("Manager ngoài dự án không được tạo")
	}
	if len(e.st.logs) != 0 {
		t.Fatalf("thao tác lỗi không được để lại log: %s", actions(e.st.logs))
	}
}

// Mục 2 (nhận xét GV): Manager sửa Story Point ở mọi cột trước Done, nhật ký ghi SP cũ -> mới;
// việc đã ở nhóm done thì khóa SP (báo cáo năng suất đã tính trên SP đó).
func TestUpdate_StoryPointEditableBeforeDone_CF06(t *testing.T) {
	ctx := context.Background()
	for _, group := range []domain.StatusGroup{domain.GroupTodo, domain.GroupInProgress} {
		e := setup(t)
		c := e.create(t, task.Input{Title: "API", StoryPoint: ptr(3)})
		d := e.st.tasks[c.ID]
		d.StatusGroup = group // "Chờ nghiệm thu" cũng thuộc nhóm in_progress (CLAUDE.md §5.5)
		e.st.tasks[c.ID] = d
		e.st.logs = nil
		got, err := e.svc.Update(ctx, e.mgr, c.ID, task.Input{Title: "API", StoryPoint: ptr(5)})
		if err != nil {
			t.Fatalf("%s: %v", group, err)
		}
		if *got.StoryPoint != 5 || e.st.logs[0].Detail != "SP: 3 -> 5" {
			t.Fatalf("%s: SP=%d detail=%q", group, *got.StoryPoint, e.st.logs[0].Detail)
		}
	}
}

func TestUpdate_StoryPointLockedWhenDone_CF06(t *testing.T) {
	ctx := context.Background()
	e := setup(t)
	c := e.create(t, task.Input{Title: "API", StoryPoint: ptr(3)})
	d := e.st.tasks[c.ID]
	d.StatusGroup = domain.GroupDone
	e.st.tasks[c.ID] = d

	_, err := e.svc.Update(ctx, e.mgr, c.ID, task.Input{Title: "API", StoryPoint: ptr(5)})
	expectErr(t, err, domain.ErrStoryPointLocked)
	_, err = e.svc.Update(ctx, e.mgr, c.ID, task.Input{Title: "API"}) // bỏ SP cũng là đổi
	expectErr(t, err, domain.ErrStoryPointLocked)
	// Giữ nguyên SP, sửa trường khác vẫn được.
	if _, err := e.svc.Update(ctx, e.mgr, c.ID, task.Input{Title: "API v2", StoryPoint: ptr(3)}); err != nil {
		t.Fatal(err)
	}
}

// GV7-d, GV8-d: việc đã xong thì không đổi người nhận, không đổi hạn; giữ nguyên thì sửa trường khác vẫn được.
func TestUpdate_AssigneeAndDueDateLockedWhenDone_GV7_GV8(t *testing.T) {
	ctx := context.Background()
	e := setup(t)
	due := time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC)
	later := due.AddDate(0, 0, 5)
	base := task.Input{Title: "API", StoryPoint: ptr(3), AssigneeID: &e.member.UserID, DueDate: &due}
	c := e.create(t, base)
	d := e.st.tasks[c.ID]
	d.StatusGroup = domain.GroupDone
	e.st.tasks[c.ID] = d
	e.st.logs = nil

	reassign := base
	reassign.AssigneeID = &e.other.UserID
	_, err := e.svc.Update(ctx, e.mgr, c.ID, reassign)
	expectErr(t, err, domain.ErrAssigneeLocked)

	unassign := base
	unassign.AssigneeID = nil
	_, err = e.svc.Update(ctx, e.mgr, c.ID, unassign)
	expectErr(t, err, domain.ErrAssigneeLocked)

	extend := base
	extend.DueDate = &later
	extend.DueDateReason = "Khách đổi lịch"
	_, err = e.svc.Update(ctx, e.mgr, c.ID, extend)
	expectErr(t, err, domain.ErrDueDateLocked)

	noDue := base
	noDue.DueDate = nil
	_, err = e.svc.Update(ctx, e.mgr, c.ID, noDue)
	expectErr(t, err, domain.ErrDueDateLocked)

	if len(e.st.logs) != 0 || e.st.tasks[c.ID].AssigneeID == nil || *e.st.tasks[c.ID].AssigneeID != e.member.UserID {
		t.Fatalf("lần sửa bị chặn không được ghi gì: logs=%+v task=%+v", e.st.logs, e.st.tasks[c.ID])
	}

	keep := base
	keep.Title = "API v2"
	if _, err := e.svc.Update(ctx, e.mgr, c.ID, keep); err != nil {
		t.Fatalf("giữ nguyên người nhận và hạn thì phải sửa được: %v", err)
	}
}

func TestUpdate_DueDateExtensionNeedsReason_CF06(t *testing.T) {
	ctx := context.Background()
	e := setup(t)
	due := time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC)
	later := due.AddDate(0, 0, 5)
	c := e.create(t, task.Input{Title: "API", DueDate: &due})
	e.st.logs = nil

	_, err := e.svc.Update(ctx, e.mgr, c.ID, task.Input{Title: "API", DueDate: &later})
	expectErr(t, err, domain.ErrDueDateReasonRequired)
	_, err = e.svc.Update(ctx, e.mgr, c.ID, task.Input{Title: "API"}) // bỏ hạn cũng là gia hạn
	expectErr(t, err, domain.ErrDueDateReasonRequired)
	if len(e.st.logs) != 0 {
		t.Fatalf("bị chặn thì không ghi log: %+v", e.st.logs)
	}

	got, err := e.svc.Update(ctx, e.mgr, c.ID, task.Input{Title: "API", DueDate: &later, DueDateReason: "  Khách đổi yêu cầu  "})
	if err != nil {
		t.Fatal(err)
	}
	want := "hạn: 2026-12-20 -> 2026-12-25, lý do gia hạn: Khách đổi yêu cầu"
	if !got.DueDate.Equal(later) || e.st.logs[0].Detail != want {
		t.Fatalf("due=%v detail=%q", got.DueDate, e.st.logs[0].Detail)
	}
}

func TestUpdate_DueDateEarlierNoReason_CF06(t *testing.T) {
	ctx := context.Background()
	e := setup(t)
	due := time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC)
	earlier := due.AddDate(0, 0, -3)
	c := e.create(t, task.Input{Title: "API", DueDate: &due})
	e.st.logs = nil
	if _, err := e.svc.Update(ctx, e.mgr, c.ID, task.Input{Title: "API", DueDate: &earlier}); err != nil {
		t.Fatal(err)
	}
	if e.st.logs[0].Detail != "hạn: 2026-12-20 -> 2026-12-17" {
		t.Fatalf("detail=%q", e.st.logs[0].Detail)
	}
}
