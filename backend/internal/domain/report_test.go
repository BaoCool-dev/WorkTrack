package domain_test

import (
	"strconv"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// KPI 3 — bộ dữ liệu mẫu 32 công việc gốc; số kỳ vọng tính tay ở docs/testing/kpi3-report-fixture.md.
// Mọi giờ ghi theo giờ Việt Nam; "ngày" là ngày của tháng 11/2026.

var (
	vn       = time.FixedZone("ICT", 7*3600)
	userA    = uuid.MustParse("00000000-0000-0000-0000-00000000000a")
	userB    = uuid.MustParse("00000000-0000-0000-0000-00000000000b")
	userC    = uuid.MustParse("00000000-0000-0000-0000-00000000000c")
	project1 = uuid.MustParse("00000000-0000-0000-0000-000000000101")
	names    = map[string]string{"A": "An Nguyễn", "B": "Bình Trần", "C": "Chi Lê"}
	ids      = map[string]uuid.UUID{"A": userA, "B": userB, "C": userC}
	// now: 28/11/2026 10:00 giờ VN.
	reportNow = time.Date(2026, 11, 28, 10, 0, 0, 0, vn)
)

type fixtureRow struct {
	n        int
	who      string // A/B/C, "-" = chưa giao
	group    domain.StatusGroup
	sp       int // 0 = chưa đặt SP (không ước lượng)
	act      int
	due      int // 0 = không hạn
	doneDay  int
	doneHour int // giờ VN; 0 → 12:00
	doneMin  int
	reviewed bool
	rejected bool
}

const (
	todo = domain.GroupTodo
	prog = domain.GroupInProgress
	done = domain.GroupDone
)

var fixtureRows = []fixtureRow{
	{n: 1, who: "A", group: done, sp: 3, act: 600, due: 10, doneDay: 9, doneHour: 15, reviewed: true},
	{n: 2, who: "A", group: done, sp: 2, act: 480, due: 12, doneDay: 12, doneHour: 23, doneMin: 30, reviewed: true},
	{n: 3, who: "A", group: done, sp: 5, act: 1400, due: 15, doneDay: 16, doneHour: 0, doneMin: 30, reviewed: true, rejected: true},
	{n: 4, who: "A", group: done, sp: 1, act: 300, due: 5, doneDay: 4, reviewed: true},
	{n: 5, who: "A", group: done, sp: 3, act: 700, due: 0, doneDay: 20, reviewed: true},
	{n: 6, who: "A", group: done, sp: 2, act: 520, due: 18, doneDay: 20, reviewed: true},
	{n: 7, who: "B", group: done, sp: 8, act: 2100, due: 25, doneDay: 24, reviewed: true},
	{n: 8, who: "B", group: done, sp: 5, act: 1500, due: 20, doneDay: 22, reviewed: true, rejected: true},
	{n: 9, who: "B", group: done, sp: 3, act: 720, due: 14, doneDay: 14, reviewed: true},
	{n: 10, who: "B", group: done, sp: 2, act: 360, due: 8, doneDay: 7, reviewed: true},
	{n: 11, who: "B", group: done, sp: 1, act: 0, due: 9, doneDay: 9, reviewed: true},
	{n: 12, who: "B", group: done, sp: 3, act: 864, due: 11, doneDay: 13, reviewed: true, rejected: true},
	{n: 13, who: "B", group: done, sp: 3, act: 863, due: 21, doneDay: 21, reviewed: true},
	{n: 14, who: "C", group: done, sp: 5, act: 1000, due: 26, doneDay: 26, reviewed: true},
	{n: 15, who: "C", group: done, sp: 2, act: 600, due: 19, doneDay: 23, reviewed: true, rejected: true},
	{n: 16, who: "C", group: done, sp: 0, act: 90, due: 22, doneDay: 22, reviewed: true},
	{n: 17, who: "C", group: done, sp: 3, act: 760, due: 0, doneDay: 17, reviewed: true},
	{n: 18, who: "C", group: done, sp: 1, act: 240, due: 27, doneDay: 27, reviewed: true},
	{n: 19, who: "-", group: done, sp: 2, act: 0, due: 6, doneDay: 6},
	{n: 20, who: "C", group: done, sp: 5, act: 1300, due: 24, doneDay: 25, reviewed: true},
	{n: 21, who: "A", group: prog, sp: 3, act: 400, due: 30},
	{n: 22, who: "A", group: prog, sp: 2, act: 600, due: 25, reviewed: true, rejected: true},
	{n: 23, who: "B", group: prog, sp: 5, act: 300, due: 0},
	{n: 24, who: "B", group: prog, sp: 3, act: 100, due: 27},
	{n: 25, who: "C", group: prog, sp: 2, act: 0, due: 28},
	{n: 26, who: "C", group: prog, sp: 1, act: 50, due: 29},
	{n: 27, who: "C", group: prog, sp: 3, act: 200, due: 20},
	{n: 28, who: "-", group: todo, sp: 2, due: 30},
	{n: 29, who: "A", group: todo, sp: 1, due: 0},
	{n: 30, who: "B", group: todo, sp: 3, due: 15},
	{n: 31, who: "-", group: todo, sp: 0, due: 0},
	{n: 32, who: "C", group: todo, sp: 5, due: 10},
}

func (r fixtureRow) task() domain.ReportTask {
	t := domain.ReportTask{
		ID:            uuid.NewSHA1(uuid.Nil, []byte(strconv.Itoa(r.n))),
		ProjectID:     project1,
		StatusGroup:   r.group,
		ActualMinutes: r.act,
		Reviewed:      r.reviewed,
		Rejected:      r.rejected,
	}
	if r.who != "-" {
		t.AssigneeID = new(ids[r.who])
		t.AssigneeName = names[r.who]
	}
	if r.sp > 0 {
		t.StoryPoint = new(r.sp)
		t.EstimatedMinutes = new(r.sp * 240) // B1: 1 SP = 4 giờ
	}
	if r.due > 0 {
		t.DueDate = new(time.Date(2026, 11, r.due, 0, 0, 0, 0, time.UTC))
	}
	if r.doneDay > 0 {
		h := r.doneHour
		if h == 0 && r.doneMin == 0 {
			h = 12
		}
		t.DoneAt = new(time.Date(2026, 11, r.doneDay, h, r.doneMin, 0, 0, vn).UTC())
	}
	return t
}

func fixtureTasks() []domain.ReportTask {
	out := make([]domain.ReportTask, 0, len(fixtureRows))
	for _, r := range fixtureRows {
		out = append(out, r.task())
	}
	return out
}

func pct(t *testing.T, label string, got *float64, want float64) {
	t.Helper()
	if got == nil || *got != want {
		t.Errorf("%s = %v, muốn %v", label, deref(got), want)
	}
}

func deref(p *float64) any {
	if p == nil {
		return "nil"
	}
	return *p
}

func TestHoursLevelOf_B5(t *testing.T) {
	tests := []struct {
		name     string
		act, est int
		want     domain.HoursLevel
	}{
		{"đúng bằng ước lượng", 480, 480, domain.HoursOK},
		{"dưới ước lượng", 0, 240, domain.HoursOK},
		{"không ước lượng, không giờ", 0, 0, domain.HoursOK},
		{"không ước lượng nhưng có giờ", 90, 0, domain.HoursBad},
		{"vượt 1 phút", 481, 480, domain.HoursWarn},
		{"vượt ngay dưới 20%", 863, 720, domain.HoursWarn},
		{"vượt đúng 20%", 864, 720, domain.HoursBad},
		{"vượt trên 20%", 1500, 1200, domain.HoursBad},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := domain.HoursLevelOf(tt.act, tt.est); got != tt.want {
				t.Errorf("HoursLevelOf(%d, %d) = %s, muốn %s", tt.act, tt.est, got, tt.want)
			}
		})
	}
}

func TestReportTaskDeadline_VNDate(t *testing.T) {
	want := map[int]domain.DeadlineState{
		1: domain.DeadlineOnTime, 2: domain.DeadlineOnTime, 3: domain.DeadlineLate, 4: domain.DeadlineOnTime,
		5: domain.DeadlineNoDue, 6: domain.DeadlineLate, 12: domain.DeadlineLate, 17: domain.DeadlineNoDue,
		21: domain.DeadlineOpen, 28: domain.DeadlineOpen,
	}
	for _, r := range fixtureRows {
		w, ok := want[r.n]
		if !ok {
			continue
		}
		if got := r.task().Deadline(); got != w {
			t.Errorf("việc %d: Deadline = %s, muốn %s", r.n, got, w)
		}
	}
}

func TestReportTaskOverdue(t *testing.T) {
	overdue := map[int]bool{22: true, 24: true, 27: true, 30: true, 32: true}
	for _, r := range fixtureRows {
		if got := r.task().Overdue(reportNow); got != overdue[r.n] {
			t.Errorf("việc %d: Overdue = %v, muốn %v", r.n, got, overdue[r.n])
		}
	}
}

// TestBuildProjectReport_KPI3 so khớp 100% với bảng tính tay.
func TestBuildProjectReport_KPI3(t *testing.T) {
	if len(fixtureRows) < 30 {
		t.Fatalf("KPI 3 cần ≥ 30 công việc, có %d", len(fixtureRows))
	}
	rep := domain.BuildProjectReport(fixtureTasks(), nil, reportNow)
	s := rep.Summary
	// GV8: bảng tay không có lần gia hạn nào → hạn gốc = hạn hiện tại, hai chỉ số phải trùng.
	if s.Extensions != 0 || s.OriginalCompliance.OnTime != 12 || s.OriginalCompliance.Late != 6 || s.OriginalCompliance.NoDue != 2 {
		t.Errorf("OriginalCompliance = %+v, Extensions = %d", s.OriginalCompliance, s.Extensions)
	}
	pct(t, "OriginalCompliance.Percent", s.OriginalCompliance.Percent, 60.0)

	if s.Counts != (domain.GroupCounts{Todo: 5, InProgress: 7, Done: 20, Total: 32}) {
		t.Errorf("Counts = %+v", s.Counts)
	}
	if s.StoryPoints != (domain.StoryPoints{Done: 59, Total: 89}) {
		t.Errorf("StoryPoints = %+v", s.StoryPoints)
	}
	if s.Compliance.OnTime != 12 || s.Compliance.Late != 6 || s.Compliance.NoDue != 2 {
		t.Errorf("Compliance = %+v", s.Compliance)
	}
	pct(t, "Compliance.Percent", s.Compliance.Percent, 60.0) // 12 ÷ 20 việc Done (gồm 2 không hạn)
	if s.Hours != (domain.HoursSummary{EstimatedMinutes: 14160, ActualMinutes: 14397, DeviationMinutes: 237, Level: domain.HoursWarn}) {
		t.Errorf("Hours = %+v", s.Hours)
	}
	if s.Overdue != 5 {
		t.Errorf("Overdue = %d, muốn 5", s.Overdue)
	}
	if s.Rework.Rejected != 5 || s.Rework.Reviewed != 20 {
		t.Errorf("Rework = %+v", s.Rework)
	}
	pct(t, "Rework.Percent", s.Rework.Percent, 25.0)

	type wantPerson struct {
		name                      string
		done, onTime, late, noDue int
		compliance                float64
		est, act, dev             int
		level                     domain.HoursLevel
		open                      int
	}
	want := []wantPerson{
		{"An Nguyễn", 6, 3, 2, 1, 50.0, 3840, 4000, 160, domain.HoursWarn, 3},
		{"Bình Trần", 7, 5, 2, 0, 71.4, 6000, 6407, 407, domain.HoursWarn, 3},
		{"Chi Lê", 6, 3, 2, 1, 50.0, 3840, 3990, 150, domain.HoursWarn, 4},
		{"", 1, 1, 0, 0, 100.0, 480, 0, -480, domain.HoursOK, 2},
	}
	if len(rep.Assignees) != len(want) {
		t.Fatalf("Assignees = %d người, muốn %d", len(rep.Assignees), len(want))
	}
	for i, w := range want {
		got := rep.Assignees[i]
		gs := got.Summary
		if got.Name != w.name {
			t.Errorf("[%d] Name = %q, muốn %q", i, got.Name, w.name)
			continue
		}
		if (w.name == "") != (got.UserID == nil) {
			t.Errorf("%q: UserID = %v", w.name, got.UserID)
		}
		open := gs.Counts.Todo + gs.Counts.InProgress
		if gs.Counts.Done != w.done || gs.Compliance.OnTime != w.onTime || gs.Compliance.Late != w.late ||
			gs.Compliance.NoDue != w.noDue || open != w.open {
			t.Errorf("%q: Counts = %+v, Compliance = %+v", w.name, gs.Counts, gs.Compliance)
		}
		pct(t, w.name+" compliance", gs.Compliance.Percent, w.compliance)
		// GV7: không có dữ liệu giờ ghi theo người → SP được ghi nhận = SP Done của người nhận việc.
		if got.CreditedStoryPoints != float64(gs.StoryPoints.Done) {
			t.Errorf("%q: CreditedStoryPoints = %v, muốn %d", w.name, got.CreditedStoryPoints, gs.StoryPoints.Done)
		}
		if gs.Hours != (domain.HoursSummary{EstimatedMinutes: w.est, ActualMinutes: w.act, DeviationMinutes: w.dev, Level: w.level}) {
			t.Errorf("%q: Hours = %+v", w.name, gs.Hours)
		}
	}

	// Dòng chi tiết từng việc: độ lệch và màu giờ.
	wantRow := map[int]struct {
		dev   int
		level domain.HoursLevel
	}{
		1: {-120, domain.HoursOK}, 3: {200, domain.HoursWarn}, 4: {60, domain.HoursBad}, 12: {144, domain.HoursBad},
		13: {143, domain.HoursWarn}, 16: {90, domain.HoursBad}, 19: {-480, domain.HoursOK}, 22: {120, domain.HoursBad},
	}
	if len(rep.Tasks) != 32 {
		t.Fatalf("Tasks = %d dòng, muốn 32", len(rep.Tasks))
	}
	for i, r := range fixtureRows {
		w, ok := wantRow[r.n]
		if !ok {
			continue
		}
		row := rep.Tasks[i]
		if row.DeviationMinutes != w.dev || row.Level != w.level {
			t.Errorf("việc %d: dev=%d level=%s, muốn dev=%d level=%s", r.n, row.DeviationMinutes, row.Level, w.dev, w.level)
		}
	}
}

func TestSummarizeTasks_EmptyHasNilPercents(t *testing.T) {
	s := domain.SummarizeTasks(nil, reportNow)
	if s.Compliance.Percent != nil || s.Rework.Percent != nil {
		t.Errorf("tập rỗng phải cho tỷ lệ nil, có %+v / %+v", s.Compliance, s.Rework)
	}
	if s.Hours.Level != domain.HoursOK {
		t.Errorf("Level = %s, muốn ok", s.Hours.Level)
	}
}

func TestBuildCompanyReport_RecomputesFromTasks(t *testing.T) {
	project2 := uuid.MustParse("00000000-0000-0000-0000-000000000102")
	tasks := fixtureTasks()
	// Dự án 2: 1 việc Done trễ — tỷ lệ toàn công ty phải tính lại trên tổng (12/21), không trung bình (60 + 0)/2.
	extra := fixtureRows[2].task() // việc 3: Done trễ
	extra.ID = uuid.New()
	extra.ProjectID = project2
	tasks = append(tasks, extra)
	projects := []domain.ReportProject{
		{ID: project1, Name: "Cổng thanh toán", Status: domain.ProjectInProgress},
		{ID: project2, Name: "Ứng dụng nội bộ", Status: domain.ProjectInProgress},
		{ID: uuid.New(), Name: "Dự án mới", Status: domain.ProjectNew},
	}
	rep := domain.BuildCompanyReport(projects, tasks, reportNow)

	pct(t, "company compliance", rep.Summary.Compliance.Percent, 57.1) // 12 ÷ 21 việc Done
	if rep.Summary.Counts.Total != 33 {
		t.Errorf("Total = %d, muốn 33", rep.Summary.Counts.Total)
	}
	if rep.StatusCounts[domain.ProjectInProgress] != 2 || rep.StatusCounts[domain.ProjectNew] != 1 {
		t.Errorf("StatusCounts = %v", rep.StatusCounts)
	}
	if len(rep.Projects) != 3 {
		t.Fatalf("Projects = %d, muốn 3", len(rep.Projects))
	}
	pct(t, "project1", rep.Projects[0].Summary.Compliance.Percent, 60.0)
	pct(t, "project2", rep.Projects[1].Summary.Compliance.Percent, 0)
	if rep.Projects[2].Summary.Counts.Total != 0 || rep.Projects[2].Summary.Compliance.Percent != nil {
		t.Errorf("dự án rỗng: %+v", rep.Projects[2].Summary)
	}
}

func TestWeekRange_MondayToSundayVN(t *testing.T) {
	tests := []struct {
		name       string
		now        time.Time
		start, end string
	}{
		{"thứ Bảy", reportNow, "2026-11-23", "2026-11-29"},
		{"thứ Hai 00:30 VN (vẫn là CN theo UTC)", time.Date(2026, 11, 23, 0, 30, 0, 0, vn), "2026-11-23", "2026-11-29"},
		{"Chủ nhật 23:59 VN", time.Date(2026, 11, 29, 23, 59, 0, 0, vn), "2026-11-23", "2026-11-29"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, e := domain.WeekRange(tt.now)
			if s.Format("2006-01-02") != tt.start || e.Format("2006-01-02") != tt.end {
				t.Errorf("WeekRange = %s..%s, muốn %s..%s", s.Format("2006-01-02"), e.Format("2006-01-02"), tt.start, tt.end)
			}
		})
	}
}

// Chỉ có việc Done không đặt hạn: mẫu số = 2, tử số = 0 → 0% (không phải "—").
func TestSummarizeTasks_OnlyNoDueDone(t *testing.T) {
	done := time.Date(2026, 11, 20, 9, 0, 0, 0, vn)
	tasks := []domain.ReportTask{
		{ID: uuid.New(), StatusGroup: domain.GroupDone, DoneAt: &done},
		{ID: uuid.New(), StatusGroup: domain.GroupDone, DoneAt: &done},
	}
	s := domain.SummarizeTasks(tasks, reportNow)
	if s.Compliance.NoDue != 2 || s.Compliance.OnTime != 0 {
		t.Fatalf("Compliance = %+v, muốn NoDue 2, OnTime 0", s.Compliance)
	}
	pct(t, "tuân thủ chỉ việc không hạn", s.Compliance.Percent, 0)
}

// Done có hạn nhưng thiếu DoneAt (dữ liệu cũ) → coi là đúng hạn, không phạt người làm.
func TestReportTaskDeadline_DoneWithoutDoneAt(t *testing.T) {
	due := time.Date(2026, 11, 10, 0, 0, 0, 0, time.UTC)
	task := domain.ReportTask{StatusGroup: domain.GroupDone, DueDate: &due}
	if got := task.Deadline(); got != domain.DeadlineOnTime {
		t.Errorf("Deadline = %s, muốn on_time", got)
	}
}

// Giờ của việc đang mở không cộng vào tổng giờ (chỉ việc Done mới có Actual cuối cùng).
func TestSummarizeTasks_OpenTaskHoursExcluded(t *testing.T) {
	sp, est := 2, 480
	done := time.Date(2026, 11, 20, 9, 0, 0, 0, vn)
	tasks := []domain.ReportTask{
		{ID: uuid.New(), StatusGroup: domain.GroupDone, StoryPoint: &sp, EstimatedMinutes: &est, ActualMinutes: 400, DoneAt: &done},
		{ID: uuid.New(), StatusGroup: domain.GroupInProgress, StoryPoint: &sp, EstimatedMinutes: &est, ActualMinutes: 900},
	}
	s := domain.SummarizeTasks(tasks, reportNow)
	if s.Hours.ActualMinutes != 400 || s.Hours.EstimatedMinutes != 480 {
		t.Errorf("Hours = %+v, muốn thực tế 400 / dự kiến 480", s.Hours)
	}
}

func nov(day, hour, min int) *time.Time {
	d := time.Date(2026, 11, day, hour, min, 0, 0, vn)
	return &d
}

func novDate(day int) *time.Time {
	d := time.Date(2026, 11, day, 0, 0, 0, 0, time.UTC)
	return &d
}

// GV8 (b) — số tính tay:
//
//	việc | hạn gốc | hạn hiện tại | gia hạn | Done        | theo hạn hiện tại | theo hạn gốc
//	1    | 10/11   | 15/11        | 2       | 14/11 9:00  | đúng hạn          | trễ
//	2    | 10/11   | 10/11        | 0       | 10/11 23:30 | đúng hạn          | đúng hạn
//	3    | —       | —            | 0       | 12/11       | không hạn         | không hạn
//	4    | (thiếu) | 12/11        | 0       | 13/11 8:00  | trễ               | trễ (dùng hạn hiện tại)
//	5    | 20/11   | 25/11        | 1       | chưa Done   | —                 | —
//
// Hiện tại: 2 đúng / 1 trễ / 1 không hạn → 50,0%. Theo hạn gốc: 1 / 2 / 1 → 25,0%. Gia hạn: 3 lần.
func TestSummarizeTasks_OriginalDeadline_GV8(t *testing.T) {
	done := domain.GroupDone
	tasks := []domain.ReportTask{
		{ID: uuid.New(), StatusGroup: done, OriginalDueDate: novDate(10), DueDate: novDate(15), ExtensionCount: 2, DoneAt: nov(14, 9, 0)},
		{ID: uuid.New(), StatusGroup: done, OriginalDueDate: novDate(10), DueDate: novDate(10), DoneAt: nov(10, 23, 30)},
		{ID: uuid.New(), StatusGroup: done, DoneAt: nov(12, 9, 0)},
		{ID: uuid.New(), StatusGroup: done, DueDate: novDate(12), DoneAt: nov(13, 8, 0)},
		{ID: uuid.New(), StatusGroup: domain.GroupInProgress, OriginalDueDate: novDate(20), DueDate: novDate(25), ExtensionCount: 1},
	}
	s := domain.SummarizeTasks(tasks, reportNow)
	if s.Compliance.OnTime != 2 || s.Compliance.Late != 1 || s.Compliance.NoDue != 1 {
		t.Errorf("Compliance = %+v", s.Compliance)
	}
	pct(t, "Compliance.Percent", s.Compliance.Percent, 50.0)
	if s.OriginalCompliance.OnTime != 1 || s.OriginalCompliance.Late != 2 || s.OriginalCompliance.NoDue != 1 {
		t.Errorf("OriginalCompliance = %+v", s.OriginalCompliance)
	}
	pct(t, "OriginalCompliance.Percent", s.OriginalCompliance.Percent, 25.0)
	if s.Extensions != 3 {
		t.Errorf("Extensions = %d, muốn 3", s.Extensions)
	}
}

// GV7 (b) — số tính tay (phút ghi đã gộp giờ việc con về việc gốc):
//
//	việc | SP | trạng thái | người nhận | phút ghi              | chia SP
//	X    | 5  | Done       | A          | A 100, B 50           | A 3,333…  B 1,666…
//	Y    | 3  | Done       | B          | (không ai ghi)        | B 3 (toàn bộ cho người nhận)
//	Z    | 8  | Đang làm   | A          | A 300                 | — (chưa Done, không ghi nhận)
//	W    | 2  | Done       | B          | C 30                  | C 2 (C không nhận việc nào)
//	V    | 1  | Done       | chưa giao  | (không ai ghi)        | "Chưa giao" 1
//
// Làm tròn tổng theo người: A 3,3 · B 4,7 · C 2,0 · Chưa giao 1,0 (tổng 11 = SP Done 5+3+2+1).
func TestBuildProjectReport_CreditedStoryPoints_GV7(t *testing.T) {
	sp := func(n int) *int { return &n }
	x, y, z, w, v := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	done := domain.GroupDone
	tasks := []domain.ReportTask{
		{ID: x, StatusGroup: done, StoryPoint: sp(5), AssigneeID: &userA, AssigneeName: names["A"], DoneAt: nov(20, 9, 0)},
		{ID: y, StatusGroup: done, StoryPoint: sp(3), AssigneeID: &userB, AssigneeName: names["B"], DoneAt: nov(20, 9, 0)},
		{ID: z, StatusGroup: domain.GroupInProgress, StoryPoint: sp(8), AssigneeID: &userA, AssigneeName: names["A"]},
		{ID: w, StatusGroup: done, StoryPoint: sp(2), AssigneeID: &userB, AssigneeName: names["B"], DoneAt: nov(20, 9, 0)},
		{ID: v, StatusGroup: done, StoryPoint: sp(1), DoneAt: nov(20, 9, 0)},
	}
	shares := []domain.LogShare{
		{TaskID: x, UserID: userA, UserName: names["A"], Minutes: 100},
		{TaskID: x, UserID: userB, UserName: names["B"], Minutes: 50},
		{TaskID: z, UserID: userA, UserName: names["A"], Minutes: 300},
		{TaskID: w, UserID: userC, UserName: names["C"], Minutes: 30},
	}
	rep := domain.BuildProjectReport(tasks, shares, reportNow)
	want := []struct {
		name   string
		credit float64
		done   int
	}{
		{names["A"], 3.3, 1}, {names["B"], 4.7, 2}, {names["C"], 2.0, 0}, {"", 1.0, 1},
	}
	if len(rep.Assignees) != len(want) {
		t.Fatalf("Assignees = %+v", rep.Assignees)
	}
	for i, wp := range want {
		got := rep.Assignees[i]
		if got.Name != wp.name || got.CreditedStoryPoints != wp.credit || got.Summary.Counts.Done != wp.done {
			t.Errorf("[%d] = %q credit %v done %d, muốn %q credit %v done %d",
				i, got.Name, got.CreditedStoryPoints, got.Summary.Counts.Done, wp.name, wp.credit, wp.done)
		}
	}
	// Cột cũ giữ nguyên: SP Done theo người nhận việc.
	if rep.Assignees[1].Summary.StoryPoints.Done != 5 {
		t.Errorf("SP Done của B = %d, muốn 5", rep.Assignees[1].Summary.StoryPoints.Done)
	}
}

// GV5 (a): lọc theo NGÀY Done giờ VN, hai đầu bao gồm; việc chưa Done bị loại khi có from/to.
func TestFilterDoneBetween_GV5(t *testing.T) {
	mk := func(day, hour, min int) domain.ReportTask {
		return domain.ReportTask{ID: uuid.New(), Title: strconv.Itoa(day) + "/" + strconv.Itoa(hour), StatusGroup: domain.GroupDone, DoneAt: nov(day, hour, min)}
	}
	before := mk(9, 23, 59) // 9/11 23:59 VN → ngoài
	first := mk(10, 0, 30)  // 10/11 00:30 VN (= 9/11 UTC) → trong
	last := mk(20, 23, 59)  // 20/11 23:59 VN → trong
	after := mk(21, 0, 1)   // 21/11 → ngoài
	open := domain.ReportTask{ID: uuid.New(), StatusGroup: domain.GroupInProgress}
	all := []domain.ReportTask{before, first, last, after, open}

	ids := func(ts []domain.ReportTask) map[uuid.UUID]bool {
		m := map[uuid.UUID]bool{}
		for _, t := range ts {
			m[t.ID] = true
		}
		return m
	}
	tests := []struct {
		name     string
		from, to *time.Time
		want     []domain.ReportTask
	}{
		{"không lọc", nil, nil, all},
		{"cả hai đầu", novDate(10), novDate(20), []domain.ReportTask{first, last}},
		{"chỉ from", novDate(21), nil, []domain.ReportTask{after}},
		{"chỉ to", nil, novDate(9), []domain.ReportTask{before}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := domain.FilterDoneBetween(all, tt.from, tt.to)
			g, w := ids(got), ids(tt.want)
			if len(g) != len(w) {
				t.Fatalf("lấy %d việc, muốn %d", len(g), len(w))
			}
			for id := range w {
				if !g[id] {
					t.Errorf("thiếu việc %s", id)
				}
			}
		})
	}
}
