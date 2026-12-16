package httpapi

import (
	"strings"
	"testing"
)

// Nguyên tắc 16/12: câu lỗi nghiệp vụ Manager gặp phải nói vì sao VÀ làm gì tiếp.
// Mỗi mã dưới đây phải chứa cụm hướng dẫn hành động tương ứng (audit r1 dòng 27–38).
func TestManagerErrorMessages_IncludeNextStep_CF03(t *testing.T) {
	want := map[string]string{
		"PROJECT_CLOSED":                "mở lại dự án",
		"PROJECT_NAME_TAKEN":            "Hãy đặt tên khác",
		"PROJECT_CANNOT_REMOVE_MANAGER": "đổi người phụ trách",
		"COLUMN_NAME_TAKEN":             "Hãy đặt tên khác",
		"COLUMN_COUNT_INVALID":          "thêm cột khác trước",
		"BOARD_NEEDS_DONE_COLUMN":       "đổi nhóm một cột khác",
		"COLUMN_HAS_REVIEWS":            "đổi tên cột thay vì xóa",
		"TASK_STORY_POINT_LOCKED":       "Mở lại công việc",
		"TASK_ASSIGNEE_INVALID":         "Thêm người đó vào dự án",
		"TRANSITION_NOT_ALLOWED":        "Cấu hình dự án",
		"TASK_HAS_TIME_LOGS":            "Hãy giữ lại việc",
		"AI_NO_CANDIDATES":              "Thêm thành viên vào dự án",
	}
	seen := map[string]bool{}
	for _, row := range domainErrors {
		hint, ok := want[row.he.code]
		if !ok {
			continue
		}
		seen[row.he.code] = true
		if !strings.Contains(row.he.msg, hint) {
			t.Errorf("%s: message %q thiếu hướng dẫn %q", row.he.code, row.he.msg, hint)
		}
	}
	for code := range want {
		if !seen[code] {
			t.Errorf("không tìm thấy mã %s trong bảng ánh xạ lỗi", code)
		}
	}
}
