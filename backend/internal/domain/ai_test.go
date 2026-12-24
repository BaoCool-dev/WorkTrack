package domain_test

import (
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

func TestNormalizeAIRequirement(t *testing.T) {
	tests := []struct {
		name    string
		in      string
		want    string
		wantErr error
	}{
		{"rỗng", "   ", "", domain.ErrInvalidAIRequirement},
		{"quá ngắn (9 ký tự)", "123456789", "", domain.ErrInvalidAIRequirement},
		{"đúng biên dưới 10 ký tự", "  1234567890 ", "1234567890", nil},
		{"đúng biên trên 5000", strings.Repeat("a", 5000), strings.Repeat("a", 5000), nil},
		{"quá dài 5001", strings.Repeat("a", 5001), "", domain.ErrInvalidAIRequirement},
		{"tiếng Việt đếm theo ký tự", strings.Repeat("ệ", 5000), strings.Repeat("ệ", 5000), nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := domain.NormalizeAIRequirement(tt.in)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v, want %v", err, tt.wantErr)
			}
			if got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestRedactSensitive(t *testing.T) {
	tests := []struct{ name, in, want string }{
		{"email", "Liên hệ an.nguyen@cty.vn để hỏi", "Liên hệ [email] để hỏi"},
		{"số di động", "Gọi 0901234567 nhé", "Gọi [số điện thoại] nhé"},
		{"số có +84 và dấu cách", "SĐT +84 901 234 567.", "SĐT [số điện thoại]."},
		{"số có dấu chấm", "0901.234.567", "[số điện thoại]"},
		{"không đụng số ngắn", "Làm 3 màn hình trong 2 tuần, 15 API", "Làm 3 màn hình trong 2 tuần, 15 API"},
		{"không đụng ngày", "Hạn 30/12/2026", "Hạn 30/12/2026"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := domain.RedactSensitive(tt.in); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestValidateAIDraftTasks(t *testing.T) {
	ok := domain.AIDraftTask{Title: "  Màn   đăng nhập ", Description: " Form email/mật khẩu ", StoryPoint: 3}
	tests := []struct {
		name    string
		in      []domain.AIDraftTask
		wantLen int
		wantErr error
	}{
		{"rỗng", nil, 0, domain.ErrAIBadOutput},
		{"hợp lệ, chuẩn hóa tiêu đề", []domain.AIDraftTask{ok}, 1, nil},
		{"SP không thuộc Fibonacci", []domain.AIDraftTask{{Title: "A", StoryPoint: 4}}, 0, domain.ErrAIBadOutput},
		{"SP = 0", []domain.AIDraftTask{{Title: "A", StoryPoint: 0}}, 0, domain.ErrAIBadOutput},
		{"SP biên trên 21", []domain.AIDraftTask{{Title: "A", StoryPoint: 21}}, 1, nil},
		{"tiêu đề rỗng", []domain.AIDraftTask{{Title: "  ", StoryPoint: 1}}, 0, domain.ErrAIBadOutput},
		{"tiêu đề 201 ký tự", []domain.AIDraftTask{{Title: strings.Repeat("x", 201), StoryPoint: 1}}, 0, domain.ErrAIBadOutput},
		{"đúng 15 việc", repeatDraft(ok, domain.AIDecomposeMaxItems), domain.AIDecomposeMaxItems, nil},
		{"16 việc", repeatDraft(ok, domain.AIDecomposeMaxItems+1), 0, domain.ErrAIBadOutput},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := domain.ValidateAIDraftTasks(tt.in)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v, want %v", err, tt.wantErr)
			}
			if len(got) != tt.wantLen {
				t.Fatalf("len = %d, want %d", len(got), tt.wantLen)
			}
		})
	}
	got, _ := domain.ValidateAIDraftTasks([]domain.AIDraftTask{ok})
	if got[0].Title != "Màn đăng nhập" || got[0].Description != "Form email/mật khẩu" {
		t.Fatalf("chưa chuẩn hóa: %+v", got[0])
	}
}

func repeatDraft(d domain.AIDraftTask, n int) []domain.AIDraftTask {
	out := make([]domain.AIDraftTask, n)
	for i := range out {
		out[i] = d
	}
	return out
}

func TestResolveAISuggestions(t *testing.T) {
	u1, u2, u3, u4 := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	refs := map[string]uuid.UUID{"U1": u1, "U2": u2, "U3": u3, "U4": u4}
	raw := func(pairs ...string) []domain.AIRawSuggestion {
		out := []domain.AIRawSuggestion{}
		for i := 0; i+1 < len(pairs); i += 2 {
			out = append(out, domain.AIRawSuggestion{Ref: pairs[i], Reason: pairs[i+1]})
		}
		return out
	}
	tests := []struct {
		name    string
		in      []domain.AIRawSuggestion
		want    []uuid.UUID
		wantErr error
	}{
		{"đủ 3", raw("U1", "a", "U2", "b", "U3", "c"), []uuid.UUID{u1, u2, u3}, nil},
		{"cắt còn 3", raw("U1", "a", "U2", "b", "U3", "c", "U4", "d"), []uuid.UUID{u1, u2, u3}, nil},
		{"bỏ ref lạ (AI bịa người)", raw("U9", "a", "U2", "b"), []uuid.UUID{u2}, nil},
		{"bỏ trùng", raw("U1", "a", "U1", "b", "U2", "c"), []uuid.UUID{u1, u2}, nil},
		{"bỏ lý do rỗng", raw("U1", "  ", "U2", "b"), []uuid.UUID{u2}, nil},
		{"không còn gợi ý nào", raw("U9", "a"), nil, domain.ErrAIBadOutput},
		{"rỗng", nil, nil, domain.ErrAIBadOutput},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := domain.ResolveAISuggestions(tt.in, refs)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v, want %v", err, tt.wantErr)
			}
			if len(got) != len(tt.want) {
				t.Fatalf("len = %d, want %d", len(got), len(tt.want))
			}
			for i := range got {
				if got[i].UserID != tt.want[i] {
					t.Fatalf("[%d] = %v, want %v", i, got[i].UserID, tt.want[i])
				}
			}
		})
	}
	long, _ := domain.ResolveAISuggestions(raw("U1", strings.Repeat("ý", 600)), refs)
	if n := len([]rune(long[0].Reason)); n != domain.AIReasonMaxRunes {
		t.Fatalf("lý do dài %d ký tự, muốn cắt còn %d", n, domain.AIReasonMaxRunes)
	}
}

func TestNameAIRefs_CF12(t *testing.T) {
	names := map[string]string{"U1": "Nguyễn An", "U2": "Trần Bình", "U10": "Lê Chi"}
	tests := []struct{ name, in, want string }{
		{"một mã", "U1 giỏi Go.", "Nguyễn An giỏi Go."},
		{"U10 không bị nhầm với U1", "U10 rảnh hơn U1", "Lê Chi rảnh hơn Nguyễn An"},
		{"nhiều mã trong một câu", "So với U2, U10 và (U1), việc này hợp hơn", "So với Trần Bình, Lê Chi và (Nguyễn An), việc này hợp hơn"},
		{"mã lạ", "Ít việc hơn U99", "Ít việc hơn ứng viên khác"},
		{"mã lạ sau chữ ứng viên", "Ít việc hơn ứng viên U99", "Ít việc hơn ứng viên khác"},
		{"mã lạ đầu câu", "Ứng viên U99 bận hơn", "Ứng viên khác bận hơn"},
		{"mã quen sau chữ ứng viên", "ứng viên U2 bận hơn", "ứng viên Trần Bình bận hơn"},
		{"chữ thường", "rảnh hơn u2", "rảnh hơn Trần Bình"},
		{"không phải mã", "Biết CPU1, U1x và U-Net", "Biết CPU1, U1x và U-Net"},
		{"không có mã", "Đang ít việc", "Đang ít việc"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := domain.NameAIRefs(tt.in, names); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

// Lý do Story Point chỉ để tham khảo: thiếu hay dài quá thì vẫn nhận việc, không coi là đầu ra sai.
func TestValidateAIDraftTasks_StoryPointReason_CF12(t *testing.T) {
	const n = domain.AIStoryPointReasonMaxRunes
	tests := []struct{ name, in, want string }{
		{"thiếu", "", ""},
		{"chỉ khoảng trắng", " \n ", ""},
		{"gộp thành một dòng", "  Cần gửi email\nvà hết hạn liên kết. ", "Cần gửi email và hết hạn liên kết."},
		{"đúng 200 ký tự", strings.Repeat("ý", n), strings.Repeat("ý", n)},
		{"201 ký tự không có khoảng trắng", strings.Repeat("ý", n+1), strings.Repeat("ý", n-1) + "…"},
		{"quá dài thì cắt ở hết từ", strings.Repeat("abcd ", 60), strings.TrimSpace(strings.Repeat("abcd ", 39)) + "…"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := domain.ValidateAIDraftTasks([]domain.AIDraftTask{{Title: "A", StoryPoint: 3, StoryPointReason: tt.in}})
			if err != nil {
				t.Fatalf("lý do không được làm hỏng kết quả: %v", err)
			}
			if got[0].StoryPointReason != tt.want {
				t.Fatalf("got %q, want %q", got[0].StoryPointReason, tt.want)
			}
		})
	}
}
