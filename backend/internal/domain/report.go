package domain

import (
	"math"
	"sort"
	"time"

	"github.com/google/uuid"
)

// CF-10, CF-11 — báo cáo hiệu suất. Quy tắc thuần, không I/O.
// Mọi con số CHỈ tính trên công việc gốc (parent_task_id IS NULL); repository đã lọc sẵn.
// Giờ thực tế (ActualMinutes) đã gồm giờ của việc con (task_view.actual_minutes).

// ReportTask là một công việc gốc đủ dữ liệu để tính báo cáo.
type ReportTask struct {
	ID               uuid.UUID
	ProjectID        uuid.UUID
	Title            string
	AssigneeID       *uuid.UUID
	AssigneeName     string
	StatusGroup      StatusGroup
	StoryPoint       *int
	EstimatedMinutes *int       // ảnh chụp SP × B1 lúc đặt SP; nil → coi như 0
	ActualMinutes    int        // giờ cha + tổng giờ con
	DueDate          *time.Time // chỉ phần ngày (UTC 00:00)
	DoneAt           *time.Time // lần vào nhóm done gần nhất; thiếu lịch sử → updated_at
	Reviewed         bool       // đã nghiệm thu ít nhất một lần
	Rejected         bool       // bị từ chối ít nhất một lần
	OriginalDueDate  *time.Time // GV8: hạn đặt lần đầu, không đổi khi gia hạn; nil → dùng DueDate
	ExtensionCount   int        // GV8: số lần đã lùi hạn
}

// DeadlineState là trạng thái thời hạn của một công việc.
type DeadlineState string

const (
	DeadlineOnTime DeadlineState = "on_time" // Done, ngày Done (giờ VN) ≤ hạn
	DeadlineLate   DeadlineState = "late"    // Done, ngày Done (giờ VN) > hạn
	DeadlineNoDue  DeadlineState = "no_due"  // Done nhưng không đặt hạn
	DeadlineOpen   DeadlineState = "open"    // chưa Done
)

// Deadline: so theo NGÀY lịch Việt Nam (B10) — xong 23:30 ngày đến hạn vẫn là đúng hạn.
func (t ReportTask) Deadline() DeadlineState {
	return t.deadlineAgainst(t.DueDate)
}

// OriginalDeadline (GV8): như Deadline nhưng so với hạn GỐC — gia hạn bao nhiêu lần thì việc
// xong sau hạn gốc vẫn tính là trễ. Dữ liệu cũ thiếu hạn gốc thì dùng hạn hiện tại.
func (t ReportTask) OriginalDeadline() DeadlineState {
	due := t.OriginalDueDate
	if due == nil {
		due = t.DueDate
	}
	return t.deadlineAgainst(due)
}

func (t ReportTask) deadlineAgainst(due *time.Time) DeadlineState {
	if t.StatusGroup != GroupDone {
		return DeadlineOpen
	}
	if due == nil {
		return DeadlineNoDue
	}
	if t.DoneAt != nil && vnDate(*t.DoneAt).After(dateOnly(*due)) {
		return DeadlineLate
	}
	return DeadlineOnTime
}

// Overdue: việc chưa Done mà hạn đã qua (trước hôm nay theo giờ VN). Đến hạn hôm nay chưa tính là quá hạn.
func (t ReportTask) Overdue(now time.Time) bool {
	return t.StatusGroup != GroupDone && t.DueDate != nil && dateOnly(*t.DueDate).Before(vnDate(now))
}

func (t ReportTask) estimated() int {
	if t.EstimatedMinutes == nil {
		return 0
	}
	return *t.EstimatedMinutes
}

func dateOnly(d time.Time) time.Time {
	return time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, time.UTC)
}

// HoursLevel là màu hiệu suất giờ (B5). FE dùng cùng luật ở shared/lib/hoursLevel.ts.
type HoursLevel string

const (
	HoursOK   HoursLevel = "ok"   // Xanh: Actual ≤ Estimated
	HoursWarn HoursLevel = "warn" // Vàng: vượt < 20%
	HoursBad  HoursLevel = "bad"  // Đỏ: vượt ≥ 20%, hoặc có giờ mà không có ước lượng
)

// HoursLevelOf so bằng số phút nguyên: (a−e)×5 < e ⇔ vượt < 20%, tránh sai số số thực ở biên.
func HoursLevelOf(actualMin, estMin int) HoursLevel {
	switch {
	case actualMin <= estMin:
		return HoursOK
	case estMin <= 0:
		return HoursBad
	case (actualMin-estMin)*5 < estMin:
		return HoursWarn
	default:
		return HoursBad
	}
}

// percent làm tròn 1 chữ số thập phân; mẫu số 0 → nil (UI hiện "—" thay vì 0% gây hiểu nhầm).
func percent(num, den int) *float64 {
	if den == 0 {
		return nil
	}
	p := math.Round(float64(num)*1000/float64(den)) / 10
	return &p
}

// GroupCounts đếm việc gốc theo nhóm trạng thái.
type GroupCounts struct {
	Todo, InProgress, Done, Total int
}

// StoryPoints: tiến độ theo Story Point (Done / tổng).
type StoryPoints struct {
	Done, Total int
}

// Compliance: tỷ lệ tuân thủ thời hạn = Done đúng hạn ÷ TỔNG việc Done (công thức worktrack-domain).
// Việc Done không đặt hạn (NoDue) vẫn nằm trong mẫu số nhưng không vào tử số: không có hạn thì
// không chứng minh được là "đúng hạn". Đếm riêng NoDue để UI giải thích vì sao tỷ lệ thấp.
type Compliance struct {
	OnTime, Late, NoDue int
	Percent             *float64
}

// HoursSummary: Estimated / Actual / độ lệch trên các việc Done (số đã chốt).
type HoursSummary struct {
	EstimatedMinutes, ActualMinutes, DeviationMinutes int
	Level                                             HoursLevel
}

// Rework: tỷ lệ làm lại = việc bị từ chối ≥ 1 lần ÷ việc đã nghiệm thu.
type Rework struct {
	Rejected, Reviewed int
	Percent            *float64
}

// ReportSummary là khối số liệu chung của một tập việc gốc (một dự án, một người, toàn công ty).
type ReportSummary struct {
	Counts      GroupCounts
	StoryPoints StoryPoints
	Compliance  Compliance
	Hours       HoursSummary
	Rework      Rework
	Overdue     int
	// GV8 (b): "Đúng hạn theo hạn gốc" — cùng công thức và mẫu số với Compliance nhưng so với
	// hạn gốc. Compliance giữ nguyên (KPI 3). Extensions = tổng số lần gia hạn của các việc.
	OriginalCompliance Compliance
	Extensions         int
}

// summaryAcc cộng dồn từng việc rồi chốt bằng finish — một chỗ duy nhất cho công thức.
type summaryAcc struct {
	s                    ReportSummary
	compliance, original deadlineTally
}

// deadlineTally đếm việc Done theo trạng thái thời hạn.
type deadlineTally struct{ onTime, late, noDue int }

// countDeadline cộng một trạng thái thời hạn vào bộ đếm tuân thủ.
func countDeadline(k *deadlineTally, d DeadlineState) {
	switch d {
	case DeadlineOnTime:
		k.onTime++
	case DeadlineLate:
		k.late++
	case DeadlineNoDue:
		k.noDue++
	}
}

func complianceOf(k deadlineTally) Compliance {
	return Compliance{OnTime: k.onTime, Late: k.late, NoDue: k.noDue, Percent: percent(k.onTime, k.onTime+k.late+k.noDue)}
}

func (a *summaryAcc) add(t ReportTask, now time.Time) {
	c := &a.s.Counts
	c.Total++
	switch t.StatusGroup {
	case GroupTodo:
		c.Todo++
	case GroupInProgress:
		c.InProgress++
	case GroupDone:
		c.Done++
	}
	sp := 0
	if t.StoryPoint != nil {
		sp = *t.StoryPoint
	}
	a.s.StoryPoints.Total += sp
	if t.StatusGroup == GroupDone {
		a.s.StoryPoints.Done += sp
		// Độ lệch giờ chỉ cộng việc Done: việc đang làm chưa có Actual cuối cùng.
		a.s.Hours.EstimatedMinutes += t.estimated()
		a.s.Hours.ActualMinutes += t.ActualMinutes
	}
	countDeadline(&a.compliance, t.Deadline())
	countDeadline(&a.original, t.OriginalDeadline())
	a.s.Extensions += t.ExtensionCount
	if t.Overdue(now) {
		a.s.Overdue++
	}
	if t.Reviewed {
		a.s.Rework.Reviewed++
		if t.Rejected {
			a.s.Rework.Rejected++
		}
	}
}

func (a *summaryAcc) finish() ReportSummary {
	s := a.s
	s.Compliance = complianceOf(a.compliance)
	s.OriginalCompliance = complianceOf(a.original)
	s.Hours.DeviationMinutes = s.Hours.ActualMinutes - s.Hours.EstimatedMinutes
	s.Hours.Level = HoursLevelOf(s.Hours.ActualMinutes, s.Hours.EstimatedMinutes)
	s.Rework.Percent = percent(s.Rework.Rejected, s.Rework.Reviewed)
	return s
}

// SummarizeTasks tính khối số liệu chung cho một tập việc gốc.
func SummarizeTasks(tasks []ReportTask, now time.Time) ReportSummary {
	var a summaryAcc
	for _, t := range tasks {
		a.add(t, now)
	}
	return a.finish()
}

// AssigneeReport là hiệu suất của một người trong dự án. UserID nil → nhóm "Chưa giao".
type AssigneeReport struct {
	UserID  *uuid.UUID
	Name    string
	Summary ReportSummary
	// CreditedStoryPoints (GV7 b): "SP được ghi nhận" — xem CreditStoryPoints. Người chỉ ghi giờ
	// mà không nhận việc nào vẫn có dòng (Summary rỗng) để thấy phần đóng góp.
	CreditedStoryPoints float64
}

// LogShare là tổng phút một người đã ghi trên một công việc gốc (gồm giờ ghi trên việc con).
type LogShare struct {
	TaskID   uuid.UUID // id công việc gốc
	UserID   uuid.UUID
	UserName string
	Minutes  int
}

// CreditStoryPoints (GV7 b) chia Story Point của mỗi việc gốc ĐÃ DONE cho những người đã ghi giờ:
//
//	SP được ghi nhận của A = Σ SP việc × (phút A ghi trên việc + việc con) ÷ tổng phút mọi người ghi
//
// Vì sao chỉ việc Done: cùng nguyên tắc "SP Done" của báo cáo — việc chưa xong chưa tạo ra giá trị.
// Không ai ghi giờ → toàn bộ SP thuộc người nhận việc (việc chưa giao → khóa uuid.Nil).
// Cộng dồn ở dạng số thực rồi mới làm tròn 1 chữ số, để tổng không lệch vì làm tròn từng việc.
func CreditStoryPoints(tasks []ReportTask, shares []LogShare) map[uuid.UUID]float64 {
	byTask := map[uuid.UUID][]LogShare{}
	for _, s := range shares {
		if s.Minutes > 0 {
			byTask[s.TaskID] = append(byTask[s.TaskID], s)
		}
	}
	credit := map[uuid.UUID]float64{}
	for _, t := range tasks {
		if t.StatusGroup != GroupDone || t.StoryPoint == nil || *t.StoryPoint == 0 {
			continue
		}
		sp := float64(*t.StoryPoint)
		total := 0
		for _, s := range byTask[t.ID] {
			total += s.Minutes
		}
		if total == 0 {
			owner := uuid.Nil
			if t.AssigneeID != nil {
				owner = *t.AssigneeID
			}
			credit[owner] += sp
			continue
		}
		for _, s := range byTask[t.ID] {
			credit[s.UserID] += sp * float64(s.Minutes) / float64(total)
		}
	}
	for id, v := range credit {
		credit[id] = math.Round(v*10) / 10
	}
	return credit
}

// FilterDoneBetween (GV5 a): khi có from/to, báo cáo chỉ tính việc gốc đã Done có NGÀY Done
// (giờ VN, B10) nằm trong [from, to] — Story Point tính vào kỳ việc được Done. Việc chưa Done bị loại.
// from/to nil → không giới hạn phía đó; cả hai nil → trả nguyên danh sách (hành vi cũ).
func FilterDoneBetween(tasks []ReportTask, from, to *time.Time) []ReportTask {
	if from == nil && to == nil {
		return tasks
	}
	out := make([]ReportTask, 0, len(tasks))
	for _, t := range tasks {
		if t.StatusGroup != GroupDone || t.DoneAt == nil {
			continue
		}
		d := vnDate(*t.DoneAt)
		if from != nil && d.Before(dateOnly(*from)) {
			continue
		}
		if to != nil && d.After(dateOnly(*to)) {
			continue
		}
		out = append(out, t)
	}
	return out
}

// TaskReport là một dòng bảng chi tiết: trạng thái hạn, độ lệch và màu giờ của từng việc.
type TaskReport struct {
	ReportTask
	Deadline         DeadlineState
	Overdue          bool
	DeviationMinutes int
	Level            HoursLevel
}

// ProjectReport là báo cáo một dự án (CF-10) cho Dashboard dự án (CF-11).
type ProjectReport struct {
	Summary   ReportSummary
	Assignees []AssigneeReport
	Tasks     []TaskReport
}

// BuildProjectReport gom số liệu dự án, theo từng người và từng việc. shares là phút ghi theo
// (việc gốc, người) để tính "SP được ghi nhận" (GV7); nil → mọi SP Done thuộc người nhận việc.
func BuildProjectReport(tasks []ReportTask, shares []LogShare, now time.Time) ProjectReport {
	var all summaryAcc
	byUser := map[uuid.UUID]*summaryAcc{}
	names := map[uuid.UUID]string{}
	var unassigned *summaryAcc
	rows := make([]TaskReport, 0, len(tasks))

	for _, t := range tasks {
		all.add(t, now)
		acc := unassigned
		if t.AssigneeID != nil {
			acc = byUser[*t.AssigneeID]
			if acc == nil {
				acc = &summaryAcc{}
				byUser[*t.AssigneeID] = acc
				names[*t.AssigneeID] = t.AssigneeName
			}
		} else if acc == nil {
			unassigned = &summaryAcc{}
			acc = unassigned
		}
		acc.add(t, now)
		rows = append(rows, TaskReport{
			ReportTask: t, Deadline: t.Deadline(), Overdue: t.Overdue(now),
			DeviationMinutes: t.ActualMinutes - t.estimated(),
			Level:            HoursLevelOf(t.ActualMinutes, t.estimated()),
		})
	}

	credit := CreditStoryPoints(tasks, shares)
	// Người có SP được ghi nhận nhưng không nhận việc nào trong tập này: thêm dòng Summary rỗng.
	for _, s := range shares {
		if _, ok := byUser[s.UserID]; !ok && credit[s.UserID] > 0 {
			byUser[s.UserID] = &summaryAcc{}
			names[s.UserID] = s.UserName
		}
	}

	people := make([]AssigneeReport, 0, len(byUser)+1)
	for id, acc := range byUser {
		uid := id
		people = append(people, AssigneeReport{UserID: &uid, Name: names[id], Summary: acc.finish(), CreditedStoryPoints: credit[id]})
	}
	// Thứ tự ổn định cho UI và test: theo tên, trùng tên thì theo id; "Chưa giao" luôn cuối.
	sort.Slice(people, func(i, j int) bool {
		if people[i].Name != people[j].Name {
			return people[i].Name < people[j].Name
		}
		return people[i].UserID.String() < people[j].UserID.String()
	})
	if unassigned != nil {
		people = append(people, AssigneeReport{Name: "", Summary: unassigned.finish(), CreditedStoryPoints: credit[uuid.Nil]})
	}
	return ProjectReport{Summary: all.finish(), Assignees: people, Tasks: rows}
}

// ReportProject là thông tin dự án hiển thị ở Dashboard toàn công ty.
type ReportProject struct {
	ID          uuid.UUID
	Name        string
	Status      ProjectStatus
	ManagerName string
	EndDate     *time.Time
}

// ProjectSummary là một dòng dự án ở Dashboard toàn công ty.
type ProjectSummary struct {
	Project ReportProject
	Summary ReportSummary
}

// CompanyReport là Dashboard toàn công ty của CEO (CF-11, chỉ xem).
type CompanyReport struct {
	Summary      ReportSummary
	StatusCounts map[ProjectStatus]int
	Projects     []ProjectSummary
}

// BuildCompanyReport: số tổng tính lại từ toàn bộ việc (không lấy trung bình các tỷ lệ của dự án,
// vì trung bình của tỷ lệ sai khi các dự án có số việc khác nhau).
func BuildCompanyReport(projects []ReportProject, tasks []ReportTask, now time.Time) CompanyReport {
	byProject := map[uuid.UUID][]ReportTask{}
	for _, t := range tasks {
		byProject[t.ProjectID] = append(byProject[t.ProjectID], t)
	}
	status := map[ProjectStatus]int{}
	rows := make([]ProjectSummary, 0, len(projects))
	for _, p := range projects {
		status[p.Status]++
		rows = append(rows, ProjectSummary{Project: p, Summary: SummarizeTasks(byProject[p.ID], now)})
	}
	return CompanyReport{Summary: SummarizeTasks(tasks, now), StatusCounts: status, Projects: rows}
}

// WeekRange trả [thứ Hai, Chủ nhật] (ngày lịch VN, dạng UTC 00:00) của tuần chứa now.
func WeekRange(now time.Time) (time.Time, time.Time) {
	d := vnDate(now)
	back := (int(d.Weekday()) + 6) % 7 // thứ Hai → 0, Chủ nhật → 6
	start := d.AddDate(0, 0, -back)
	return start, start.AddDate(0, 0, 6)
}

// WeeklyTargetMinutes: mục tiêu 40 giờ/tuần của khối "Giờ của tôi tuần này" (giả định mục C).
const WeeklyTargetMinutes = 40 * 60
