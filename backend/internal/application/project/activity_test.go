package project_test

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/project"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Nhật ký thao tác dự án (YCPCN-15): mỗi thao tác ghi đúng một dòng, rollback thì không còn dòng.

func lastAct(t *testing.T, st *fakeStore, before int) activity.Entry {
	t.Helper()
	if len(st.acts) != before+1 {
		t.Fatalf("số dòng nhật ký = %d, muốn %d", len(st.acts), before+1)
	}
	return st.acts[before]
}

func checkAct(t *testing.T, e activity.Entry, action activity.Action, et activity.EntityType, entity, pid uuid.UUID) {
	t.Helper()
	if e.ActorID != mgrA.UserID || e.Action != action || e.EntityType != et || e.EntityID != entity ||
		e.ProjectID == nil || *e.ProjectID != pid {
		t.Fatalf("nhật ký sai: %+v", e)
	}
}

func TestActivity_ProjectCreateUpdateWIP(t *testing.T) {
	ctx := context.Background()
	svc, st, p := setup(t)
	checkAct(t, lastAct(t, st, 0), activity.ActionCreate, activity.EntityProject, p.ID, p.ID)

	n := len(st.acts)
	if _, err := svc.Update(ctx, mgrA, p.ID, project.Input{Name: "Mới"}); err != nil {
		t.Fatal(err)
	}
	checkAct(t, lastAct(t, st, n), activity.ActionUpdate, activity.EntityProject, p.ID, p.ID)

	n = len(st.acts)
	if _, err := svc.SetWIPLimit(ctx, mgrA, p.ID, 4); err != nil {
		t.Fatal(err)
	}
	e := lastAct(t, st, n)
	checkAct(t, e, activity.ActionUpdate, activity.EntityProject, p.ID, p.ID)
	if e.Detail != "giới hạn WIP: 4" {
		t.Fatalf("detail %q", e.Detail)
	}
}

func TestActivity_ProjectMembers(t *testing.T) {
	ctx := context.Background()
	svc, st, p := setup(t)
	st.users[member.UserID] = domain.MemberCandidate{UserID: member.UserID, Role: domain.RoleMember, Status: domain.UserStatusActive}

	n := len(st.acts)
	if err := svc.AddMember(ctx, mgrA, p.ID, member.UserID); err != nil {
		t.Fatal(err)
	}
	checkAct(t, lastAct(t, st, n), activity.ActionAddMember, activity.EntityProjectMember, member.UserID, p.ID)

	n = len(st.acts)
	if err := svc.RemoveMember(ctx, mgrA, p.ID, member.UserID); err != nil {
		t.Fatal(err)
	}
	checkAct(t, lastAct(t, st, n), activity.ActionRemoveMember, activity.EntityProjectMember, member.UserID, p.ID)

	// Không còn là thành viên → lỗi, không ghi nhật ký.
	n = len(st.acts)
	expectErr(t, svc.RemoveMember(ctx, mgrA, p.ID, member.UserID), domain.ErrProjectMemberNotFound)
	if len(st.acts) != n {
		t.Fatalf("lỗi nhưng vẫn ghi nhật ký: %d dòng", len(st.acts)-n)
	}
}

func TestActivity_BoardConfig(t *testing.T) {
	ctx := context.Background()
	svc, st, p := setup(t)

	n := len(st.acts)
	b, err := svc.AddColumn(ctx, mgrA, p.ID, "Kiểm thử", "in_progress")
	if err != nil {
		t.Fatal(err)
	}
	newID := colID(t, st, p.ID, "Kiểm thử")
	checkAct(t, lastAct(t, st, n), activity.ActionCreate, activity.EntityBoardColumn, newID, p.ID)

	n = len(st.acts)
	if _, err := svc.UpdateColumn(ctx, mgrA, p.ID, newID, "Kiểm thử 2", "in_progress"); err != nil {
		t.Fatal(err)
	}
	checkAct(t, lastAct(t, st, n), activity.ActionUpdate, activity.EntityBoardColumn, newID, p.ID)

	ids := make([]uuid.UUID, len(b.Columns))
	for i, c := range b.Columns {
		ids[len(ids)-1-i] = c.ID
	}
	n = len(st.acts)
	if _, err := svc.ReorderColumns(ctx, mgrA, p.ID, ids); err != nil {
		t.Fatal(err)
	}
	e := lastAct(t, st, n)
	if e.Action != activity.ActionReorder || e.EntityType != activity.EntityBoardColumn {
		t.Fatalf("nhật ký sai: %+v", e)
	}

	n = len(st.acts)
	backlog, done := colID(t, st, p.ID, "Tồn đọng"), colID(t, st, p.ID, "Hoàn thành")
	if _, err := svc.ReplaceTransitions(ctx, mgrA, p.ID, []domain.Transition{
		{FromColumnID: backlog, ToColumnID: done, Role: domain.TransitionManager},
	}); err != nil {
		t.Fatal(err)
	}
	e = lastAct(t, st, n)
	if e.Action != activity.ActionUpdate || e.EntityType != activity.EntityWorkflowTransition {
		t.Fatalf("nhật ký sai: %+v", e)
	}

	n = len(st.acts)
	if _, err := svc.DeleteColumn(ctx, mgrA, p.ID, newID); err != nil {
		t.Fatal(err)
	}
	checkAct(t, lastAct(t, st, n), activity.ActionDelete, activity.EntityBoardColumn, newID, p.ID)
}

func TestActivity_ProjectCreateRollback(t *testing.T) {
	svc, st, _ := setup(t)
	n := len(st.acts)
	_, err := svc.Create(context.Background(), mgrA, project.Input{Name: "Website bán hàng"})
	expectErr(t, err, domain.ErrProjectNameTaken)
	if len(st.acts) != n {
		t.Fatalf("trùng tên nhưng vẫn ghi nhật ký: %d dòng", len(st.acts)-n)
	}
}
