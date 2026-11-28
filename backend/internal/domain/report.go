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
	if t.StatusGroup != GroupDone {
		return DeadlineOpen
	}
	if t.DueDate == nil {
		return DeadlineNoDue
	}
	if t.DoneAt != nil && vnDate(*t.DoneAt).After(dateOnly(*t.DueDate)) {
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
}

// summaryAcc cộng dồn từng việc rồi chốt bằng finish — một chỗ duy nhất cho công thức.
type summaryAcc struct {
	s          ReportSummary
	compliance struct{ onTime, late, noDue int }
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
	switch t.Deadline() {
	case DeadlineOnTime:
		a.compliance.onTime++
	case DeadlineLate:
		a.compliance.late++
	case DeadlineNoDue:
		a.compliance.noDue++
	}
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
	k := a.compliance
	s.Compliance = Compliance{OnTime: k.onTime, Late: k.late, NoDue: k.noDue, Percent: percent(k.onTime, k.onTime+k.late+k.noDue)}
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

// BuildProjectReport gom số liệu dự án, theo từng người và từng việc.
func BuildProjectReport(tasks []ReportTask, now time.Time) ProjectReport {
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

	people := make([]AssigneeReport, 0, len(byUser)+1)
	for id, acc := range byUser {
		uid := id
		people = append(people, AssigneeReport{UserID: &uid, Name: names[id], Summary: acc.finish()})
	}
	// Thứ tự ổn định cho UI và test: theo tên, trùng tên thì theo id; "Chưa giao" luôn cuối.
	sort.Slice(people, func(i, j int) bool {
		if people[i].Name != people[j].Name {
			return people[i].Name < people[j].Name
		}
		return people[i].UserID.String() < people[j].UserID.String()
	})
	if unassigned != nil {
		people = append(people, AssigneeReport{Name: "", Summary: unassigned.finish()})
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
