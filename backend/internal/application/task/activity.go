package task

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Ghi nhật ký thao tác công việc (YCPCN-15). Mọi hàm ở đây được gọi BÊN TRONG s.tx.InTx
// với Store của transaction, nên thao tác lỗi/rollback thì không còn dòng log nào.

func logTask(ctx context.Context, st Store, actor authz.Principal, action activity.Action,
	projectID, taskID uuid.UUID, detail string) error {
	return st.Log(ctx, activity.Entry{
		ActorID: actor.UserID, Action: action, EntityType: activity.EntityTask,
		EntityID: taskID, ProjectID: &projectID, Detail: detail,
	})
}

// logAssign ghi "giao/đổi người nhận" khi người nhận thực sự đổi.
func logAssign(ctx context.Context, st Store, actor authz.Principal, projectID, taskID uuid.UUID, old, cur *uuid.UUID) error {
	if sameUser(old, cur) {
		return nil
	}
	return logTask(ctx, st, actor, activity.ActionAssign, projectID, taskID,
		"người nhận: "+userText(old)+" -> "+userText(cur))
}

// logSubtasksReassigned ghi trên việc CHA số việc con vừa đổi người nhận theo cha; không con nào đổi thì không ghi.
func logSubtasksReassigned(ctx context.Context, st Store, actor authz.Principal, projectID, parentID uuid.UUID, n int, cur *uuid.UUID) error {
	if n == 0 {
		return nil
	}
	detail := fmt.Sprintf("đã chuyển %d việc con sang %s", n, userText(cur))
	if cur == nil {
		detail = fmt.Sprintf("đã bỏ người nhận của %d việc con", n)
	}
	return logTask(ctx, st, actor, activity.ActionAssign, projectID, parentID, detail)
}

// logLabels ghi attach/detach cho từng nhãn khác nhau giữa trước và sau.
// Log trên thực thể nhãn (EntityID = nhãn), detail ghi công việc bị tác động.
func logLabels(ctx context.Context, st Store, actor authz.Principal, projectID, taskID uuid.UUID, old, cur []uuid.UUID) error {
	detail := "công việc " + taskID.String()
	for _, id := range cur {
		if !slices.Contains(old, id) {
			if err := logLabel(ctx, st, actor, activity.ActionAttach, projectID, id, detail); err != nil {
				return err
			}
		}
	}
	for _, id := range old {
		if !slices.Contains(cur, id) {
			if err := logLabel(ctx, st, actor, activity.ActionDetach, projectID, id, detail); err != nil {
				return err
			}
		}
	}
	return nil
}

func logLabel(ctx context.Context, st Store, actor authz.Principal, action activity.Action, projectID, labelID uuid.UUID, detail string) error {
	return st.Log(ctx, activity.Entry{
		ActorID: actor.UserID, Action: action, EntityType: activity.EntityLabel,
		EntityID: labelID, ProjectID: &projectID, Detail: detail,
	})
}

func labelIDs(xs []domain.TaskLabel) []uuid.UUID {
	ids := make([]uuid.UUID, len(xs))
	for i, l := range xs {
		ids[i] = l.ID
	}
	return ids
}

// updateDetail liệt kê ngắn các trường đổi: "tiêu đề: a -> b; SP: 3 -> 5; hạn: … -> …".
// Rỗng nghĩa là không đổi tiêu đề/mô tả/SP/hạn (khi đó không ghi dòng update).
func updateDetail(old domain.Task, f Fields, dueReason string) string {
	var parts []string
	if old.Title != f.Title {
		parts = append(parts, "tiêu đề: "+old.Title+" -> "+f.Title)
	}
	if old.Description != f.Description {
		parts = append(parts, "mô tả đã đổi") // mô tả có thể dài: không chép nội dung
	}
	if a, b := intText(old.StoryPoint), intText(f.StoryPoint); a != b {
		parts = append(parts, "SP: "+a+" -> "+b)
	}
	if a, b := dateText(old.DueDate), dateText(f.DueDate); a != b {
		h := "hạn: " + a + " -> " + b
		if domain.IsDeadlineExtension(old.DueDate, f.DueDate) {
			h += ", lý do gia hạn: " + dueReason
		}
		parts = append(parts, h)
	}
	return strings.Join(parts, "; ")
}

func userText(id *uuid.UUID) string {
	if id == nil {
		return "chưa có"
	}
	return id.String()
}

func intText(p *int) string {
	if p == nil {
		return "-"
	}
	return fmt.Sprint(*p)
}

func dateText(p *time.Time) string {
	if p == nil {
		return "-"
	}
	return p.Format(time.DateOnly)
}

// logUpdate ghi các thay đổi của một lần sửa công việc: thông tin, người nhận, nhãn.
func logUpdate(ctx context.Context, st Store, actor authz.Principal, old domain.Task, f Fields, dueReason string) error {
	if d := updateDetail(old, f, dueReason); d != "" {
		if err := logTask(ctx, st, actor, activity.ActionUpdate, old.ProjectID, old.ID, d); err != nil {
			return err
		}
	}
	if err := logAssign(ctx, st, actor, old.ProjectID, old.ID, old.AssigneeID, f.AssigneeID); err != nil {
		return err
	}
	return logLabels(ctx, st, actor, old.ProjectID, old.ID, labelIDs(old.Labels), f.LabelIDs)
}
