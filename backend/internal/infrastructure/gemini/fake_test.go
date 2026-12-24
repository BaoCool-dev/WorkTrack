package gemini

import (
	"context"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func TestFakeDecomposeProducesValidDrafts(t *testing.T) {
	req := "Xây dựng màn hình đăng nhập.\n- Gửi email đặt lại mật khẩu\n- Trang quản lý hồ sơ cá nhân. Xuất báo cáo tuần. Thêm phân quyền. Tích hợp thông báo"
	tasks, err := Fake{}.Decompose(context.Background(), ai.DecomposeInput{Requirement: req})
	if err != nil {
		t.Fatal(err)
	}
	if len(tasks) != fakeMaxTasks {
		t.Fatalf("len = %d, want %d", len(tasks), fakeMaxTasks)
	}
	if tasks[0].Title != "Xây dựng màn hình đăng nhập" || tasks[1].Title != "Gửi email đặt lại mật khẩu" {
		t.Errorf("titles = %q, %q", tasks[0].Title, tasks[1].Title)
	}
	for _, d := range tasks {
		if d.StoryPointReason == "" || utf8.RuneCountInString(d.StoryPointReason) > domain.AIStoryPointReasonMaxRunes {
			t.Errorf("lý do Story Point = %q", d.StoryPointReason)
		}
	}
	// Đầu ra giả lập phải qua đúng luật domain như đầu ra thật.
	if _, err := domain.ValidateAIDraftTasks(tasks); err != nil {
		t.Fatalf("draft không hợp lệ: %v", err)
	}
}

func TestFakeDecomposeLongTextIsShortened(t *testing.T) {
	long := strings.Repeat("rất dài ", 60)
	tasks, err := Fake{}.Decompose(context.Background(), ai.DecomposeInput{Requirement: long})
	if err != nil {
		t.Fatal(err)
	}
	if len(tasks) != 1 || tasks[0].StoryPoint != 5 {
		t.Fatalf("tasks = %+v", tasks)
	}
	if _, err := domain.ValidateAIDraftTasks(tasks); err != nil {
		t.Fatalf("draft không hợp lệ: %v", err)
	}
}

func TestFakeSuggestPicksLeastLoaded(t *testing.T) {
	in := ai.SuggestInput{Candidates: []ai.PromptCandidate{
		{Ref: "U1", ActiveTasks: 3},
		{Ref: "U2", ActiveTasks: 0, WeekMinutes: 300},
		{Ref: "U3", ActiveTasks: 0, WeekMinutes: 60, Skills: []ai.CandidateSkill{{Name: "React"}}},
		{Ref: "U4", ActiveTasks: 1},
	}}
	res, err := Fake{}.SuggestAssignees(context.Background(), in)
	if err != nil {
		t.Fatal(err)
	}
	got := []string{}
	for _, r := range res {
		got = append(got, r.Ref)
	}
	if strings.Join(got, ",") != "U3,U2,U4" {
		t.Fatalf("refs = %v", got)
	}
	if !strings.Contains(res[0].Reason, "React") {
		t.Errorf("reason = %q", res[0].Reason)
	}
	// Bản giả lập luôn ghi "fake" vào nhật ký, kể cả khi đã chọn mô hình Gemini.
	if (Fake{}).Model("gemini-3.8-flash") != FakeModel {
		t.Error("model")
	}
}

func TestFakeRespectsCanceledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := (Fake{}).Decompose(ctx, ai.DecomposeInput{Requirement: "abc def"}); err == nil {
		t.Fatal("want ctx error")
	}
}
