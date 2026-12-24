package timelog

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/activity"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/authz"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Service xử lý use case Log time (CF-08).
type Service struct {
	store    Store
	tx       Transactor
	projects Projects
	pub      Publisher
	now      func() time.Time
}

// NewService tạo Service. now cho phép test cố định đồng hồ (luật 24 giờ, ngày mặc định).
func NewService(store Store, tx Transactor, projects Projects, pub Publisher, now func() time.Time) *Service {
	return &Service{store: store, tx: tx, projects: projects, pub: pub, now: now}
}

// view đọc công việc và kiểm người gọi xem được dự án. Không xem được → ErrTaskNotFound (404, chống dò ID).
func (s *Service) view(ctx context.Context, actor authz.Principal, id uuid.UUID) (domain.Task, domain.Project, error) {
	t, err := s.store.Get(ctx, id)
	if err != nil {
		return domain.Task{}, domain.Project{}, fmt.Errorf("get task: %w", err)
	}
	p, err := s.projects.Get(ctx, actor, t.ProjectID)
	if errors.Is(err, domain.ErrProjectNotFound) {
		return domain.Task{}, domain.Project{}, domain.ErrTaskNotFound
	}
	if err != nil {
		return domain.Task{}, domain.Project{}, err
	}
	return t, p, nil
}

// List trả lịch sử log của công việc cho ai xem được dự án (kể cả CEO).
// Với việc cha, danh sách gồm cả log của các con — khớp với tổng "giờ thực tế" trên thẻ.
func (s *Service) List(ctx context.Context, actor authz.Principal, taskID uuid.UUID, p domain.PageRequest) (domain.Page[domain.TimeLog], error) {
	if _, _, err := s.view(ctx, actor, taskID); err != nil {
		return domain.Page[domain.TimeLog]{}, err
	}
	items, total, err := s.store.ListLogs(ctx, taskID, p)
	if err != nil {
		return domain.Page[domain.TimeLog]{}, fmt.Errorf("list time logs: %w", err)
	}
	if items == nil {
		items = []domain.TimeLog{}
	}
	return domain.Page[domain.TimeLog]{Items: items, Page: p.Page, PageSize: p.PageSize, Total: total}, nil
}

// WindowClosed cho biết công việc đã khóa Log time chưa: chính nó hoặc việc cha đã Done quá 24 giờ.
// Chỉ để giao diện khóa nút và nêu lý do TRƯỚC khi người dùng gửi (nguyên tắc 16/12);
// Create/Delete vẫn kiểm lại trong giao dịch đã khóa, vì trạng thái có thể đổi ngay sau lúc đọc.
func (s *Service) WindowClosed(ctx context.Context, actor authz.Principal, taskID uuid.UUID) (bool, error) {
	t, _, err := s.view(ctx, actor, taskID)
	if err != nil {
		return false, err
	}
	root, err := rootOf(ctx, s.store, t)
	if err != nil {
		return false, err
	}
	err = checkWindows(ctx, s.store, s.now(), t, root)
	if errors.Is(err, domain.ErrTimeLogClosed) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	return false, nil
}

// Create ghi giờ lên công việc (cha hoặc con).
// Kiểm quyền hai lần: trước giao dịch để trả lỗi sớm, và trong giao dịch đã khóa
// để không lệch khi Manager vừa giao lại việc hoặc vừa kéo việc sang Done.
func (s *Service) Create(ctx context.Context, actor authz.Principal, taskID uuid.UUID, in Input) (domain.TimeLog, error) {
	t, p, err := s.view(ctx, actor, taskID)
	if err != nil {
		return domain.TimeLog{}, err
	}
	if _, err := s.checkActor(ctx, s.store, actor, p.ManagerID, t); err != nil {
		return domain.TimeLog{}, err
	}
	note, err := domain.NormalizeTimeLog(in.Minutes, in.Note)
	if err != nil {
		return domain.TimeLog{}, err
	}
	now := s.now()
	workDate, err := domain.ResolveWorkDate(in.WorkDate, t.CreatedAt, now)
	if err != nil {
		return domain.TimeLog{}, err
	}
	var id, rootID uuid.UUID
	err = s.tx.InTx(ctx, func(st Store) error {
		locked, err := lockTask(ctx, st, t.ProjectID, taskID)
		if err != nil {
			return err
		}
		root, err := s.checkActor(ctx, st, actor, p.ManagerID, locked)
		if err != nil {
			return err
		}
		if err := checkWindows(ctx, st, now, locked, root); err != nil {
			return err
		}
		// H1: khóa (người, ngày log) rồi mới cộng tổng — hai lần ghi song song không cùng lọt.
		// Khóa này lấy SAU khóa dự án/công việc; mọi lối ghi log đều theo cùng thứ tự nên không deadlock.
		logged, err := st.LockUserDay(ctx, actor.UserID, workDate)
		if err != nil {
			return fmt.Errorf("lock user day: %w", err)
		}
		if err := domain.CheckDailyLogTotal(logged, in.Minutes); err != nil {
			return err
		}
		rootID = root.ID
		id, err = st.Create(ctx, NewLog{
			TaskID: taskID, ProjectID: locked.ProjectID, UserID: actor.UserID,
			Minutes: in.Minutes, Note: note, WorkDate: workDate,
		})
		if err != nil {
			return fmt.Errorf("create time log: %w", err)
		}
		return logTimeLog(ctx, st, actor, activity.ActionCreate, locked.ProjectID, id,
			fmt.Sprintf("%d phút trên công việc %s", in.Minutes, taskID))
	})
	if err != nil {
		return domain.TimeLog{}, err
	}
	s.publishRoot(ctx, actor, rootID)
	l, err := s.store.GetLog(ctx, id)
	if err != nil {
		return domain.TimeLog{}, fmt.Errorf("reload time log: %w", err)
	}
	return l, nil
}

// Delete: chỉ tác giả xóa dòng log của mình, cùng luật 24 giờ như khi ghi.
// Không xóa được dòng giờ cuối của việc gốc đã hoàn thành (KPI-02).
func (s *Service) Delete(ctx context.Context, actor authz.Principal, logID uuid.UUID) error {
	l, err := s.store.GetLog(ctx, logID)
	if err != nil {
		return fmt.Errorf("get time log: %w", err)
	}
	if _, _, err := s.view(ctx, actor, l.TaskID); err != nil {
		if errors.Is(err, domain.ErrTaskNotFound) {
			return domain.ErrTimeLogNotFound
		}
		return err
	}
	if err := domain.CheckTimeLogDelete(actor.UserID, l); err != nil {
		return err
	}
	var rootID uuid.UUID
	err = s.tx.InTx(ctx, func(st Store) error {
		locked, root, err := lockWithRoot(ctx, st, l)
		if err != nil {
			return err
		}
		if err := checkWindows(ctx, st, s.now(), locked, root); err != nil {
			return err
		}
		// Đọc lại sau khóa: dòng vừa bị một yêu cầu khác xóa thì báo 404, không trừ giờ hai lần.
		if _, err := st.GetLog(ctx, logID); err != nil {
			return fmt.Errorf("get locked time log: %w", err)
		}
		if err := domain.CheckLogDeleteKeepsHours(root.StatusGroup, root.ActualMinutes, l.Minutes); err != nil {
			return err
		}
		rootID = root.ID
		if err := st.DeleteLog(ctx, logID); err != nil {
			return fmt.Errorf("delete time log: %w", err)
		}
		return logTimeLog(ctx, st, actor, activity.ActionDelete, l.ProjectID, logID,
			fmt.Sprintf("%d phút trên công việc %s", l.Minutes, l.TaskID))
	})
	if err != nil {
		return err
	}
	s.publishRoot(ctx, actor, rootID)
	return nil
}

// checkActor kiểm quyền ghi giờ theo người nhận của việc GỐC (việc con → việc cha, như CF-07).
// Trả việc gốc để dùng cho luật 24 giờ và sự kiện realtime.
func (s *Service) checkActor(ctx context.Context, st Store, actor authz.Principal, managerID uuid.UUID, t domain.Task) (domain.Task, error) {
	root, err := rootOf(ctx, st, t)
	if err != nil {
		return domain.Task{}, err
	}
	if err := domain.CheckTimeLogActor(actor.UserID, actor.Role, managerID, root.AssigneeID); err != nil {
		return domain.Task{}, err
	}
	return root, nil
}

// rootOf trả việc cha nếu t là việc con, ngược lại trả chính t.
func rootOf(ctx context.Context, st Store, t domain.Task) (domain.Task, error) {
	if t.ParentID == nil {
		return t, nil
	}
	parent, err := st.Get(ctx, *t.ParentID)
	if err != nil {
		return domain.Task{}, fmt.Errorf("get parent: %w", err)
	}
	return parent, nil
}

// checkWindows áp luật "không log vào việc đã Done quá 24 giờ" cho công việc và việc cha của nó:
// cha đã nghiệm thu xong thì giờ của con (cộng lên cha trong báo cáo) cũng phải khóa.
func checkWindows(ctx context.Context, st Store, now time.Time, tasks ...domain.Task) error {
	for _, t := range tasks {
		if t.StatusGroup != domain.GroupDone {
			continue
		}
		doneAt, err := st.LastDoneAt(ctx, t.ID)
		if err != nil {
			return fmt.Errorf("last done at: %w", err)
		}
		// Không có lịch sử chuyển cột (dữ liệu cũ/seed) → dùng lần cập nhật cuối làm mốc.
		at := t.UpdatedAt
		if doneAt != nil {
			at = *doneAt
		}
		if err := domain.CheckLogWindow(t.StatusGroup, at, now); err != nil {
			return err
		}
	}
	return nil
}

// lockTask khóa dự án rồi công việc (thứ tự cố định như kanban.Service.Move) và đọc bản đã khóa.
// H6: dự án đã hoàn thành/hủy thì không ghi hay xóa log giờ — số giờ của dự án đã chốt.
// Kiểm trên bản đã khóa nên không lọt khi Manager vừa đóng dự án cùng lúc.
func lockTask(ctx context.Context, st Store, projectID, id uuid.UUID) (domain.Task, error) {
	lp, err := st.LockProject(ctx, projectID)
	if err != nil {
		return domain.Task{}, fmt.Errorf("lock project: %w", err)
	}
	if err := lp.EnsureOpen(); err != nil {
		return domain.Task{}, err
	}
	if err := st.Lock(ctx, id); err != nil {
		return domain.Task{}, fmt.Errorf("lock task: %w", err)
	}
	t, err := st.Get(ctx, id)
	if err != nil {
		return domain.Task{}, fmt.Errorf("get task: %w", err)
	}
	return t, nil
}

// lockWithRoot khóa dự án → việc GỐC → việc con (nếu dòng log nằm ở việc con), rồi đọc bản đã khóa.
// Vì sao khóa cả việc gốc: kanban.Service.Move khóa dự án → việc gốc trước khi kiểm tổng giờ. Xóa giờ
// khóa cùng dòng, cùng thứ tự nên hai thao tác phải xếp hàng, không để lại việc hoàn thành với 0 giờ.
func lockWithRoot(ctx context.Context, st Store, l domain.TimeLog) (locked, root domain.Task, err error) {
	if l.ParentID == nil {
		root, err = lockTask(ctx, st, l.ProjectID, l.TaskID)
		return root, root, err
	}
	if root, err = lockTask(ctx, st, l.ProjectID, *l.ParentID); err != nil {
		return domain.Task{}, domain.Task{}, err
	}
	if err = st.Lock(ctx, l.TaskID); err != nil {
		return domain.Task{}, domain.Task{}, fmt.Errorf("lock subtask: %w", err)
	}
	if locked, err = st.Get(ctx, l.TaskID); err != nil {
		return domain.Task{}, domain.Task{}, fmt.Errorf("get subtask: %w", err)
	}
	return locked, root, nil
}

// publishRoot báo thẻ việc gốc đổi giờ thực tế để mọi người đang mở bảng làm mới thanh giờ.
// Đọc lại sau commit để gửi version mới nhất; lỗi đọc chỉ bỏ qua sự kiện (dữ liệu đã lưu xong).
func (s *Service) publishRoot(ctx context.Context, actor authz.Principal, rootID uuid.UUID) {
	t, err := s.store.Get(ctx, rootID)
	if err != nil {
		return
	}
	s.pub.Publish(ctx, domain.BoardEvent{
		Type: domain.EventTaskUpdated, ProjectID: t.ProjectID, TaskID: t.ID, ActorID: actor.UserID,
		ToColumnID: t.ColumnID, Position: t.Position, Version: t.Version,
	})
}

// logTimeLog ghi nhật ký Log time (YCPCN-15). Gọi BÊN TRONG InTx nên rollback thì không còn dòng log.
func logTimeLog(ctx context.Context, st Store, actor authz.Principal, action activity.Action,
	projectID, logID uuid.UUID, detail string) error {
	return st.Log(ctx, activity.Entry{
		ActorID: actor.UserID, Action: action, EntityType: activity.EntityTimeLog,
		EntityID: logID, ProjectID: &projectID, Detail: detail,
	})
}
