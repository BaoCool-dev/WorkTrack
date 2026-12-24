package httpapi

import (
	"errors"
	"strings"
	"testing"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/domain"
)

// Nguyên tắc 16/12: câu lỗi nghiệp vụ Manager gặp phải nói vì sao VÀ làm gì tiếp.
// Mỗi mã dưới đây phải chứa cụm hướng dẫn hành động tương ứng (audit r1 dòng 27–38).
func TestManagerErrorMessages_IncludeNextStep_CF03(t *testing.T) {
	assertErrorHints(t, map[string]string{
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
		"TASK_ASSIGNEE_LOCKED":          "Mở lại công việc",
		"TASK_DUE_DATE_LOCKED":          "Mở lại công việc",
	})
}

// Vòng D1 (H5): sửa cấu hình dự án đã đóng có câu lỗi riêng, nói rõ cách mở lại.
func TestProjectConfigClosedMessage_H5(t *testing.T) {
	for _, row := range domainErrors {
		if errors.Is(row.err, domain.ErrProjectConfigClosed) {
			if row.he.code != "PROJECT_CLOSED" || !strings.Contains(row.he.msg, "mở lại dự án") ||
				!strings.Contains(row.he.msg, "cột") {
				t.Fatalf("ErrProjectConfigClosed ánh xạ sai: %+v", row.he)
			}
			return
		}
	}
	t.Fatal("thiếu ánh xạ ErrProjectConfigClosed")
}

// Câu lỗi Member gặp khi log giờ, kéo thẻ, nhận việc (audit r3 dòng 68–72).
func TestMemberErrorMessages_IncludeNextStep_CF04_CF06_CF08(t *testing.T) {
	assertErrorHints(t, map[string]string{
		"TIME_LOG_DATE_INVALID": "từ ngày tạo công việc tới hôm nay",
		"TIME_LOG_CLOSED":       "Nhờ Quản lý dự án mở lại việc nếu cần ghi bổ sung",
		"TASK_WIP_LIMIT":        "Hoàn thành hoặc chuyển bớt việc đang làm trước",
		"TASK_NOT_CLAIMABLE":    "Tải lại danh sách",
		"TASK_ALREADY_ASSIGNED": "Tải lại để xem việc khác",
		"TIME_LOG_DAILY_LIMIT":  "giảm số phút hoặc chọn đúng ngày làm việc",
	})
}

// assertErrorHints kiểm mỗi mã lỗi có trong bảng ánh xạ và message chứa cụm hướng dẫn.
func assertErrorHints(t *testing.T, want map[string]string) {
	t.Helper()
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

// Câu lỗi gọi vai trò và nhóm cột đúng như giao diện (frontend/src/shared/lib/messages.ts),
// không ghi cứng tên cột vì người dùng tự đặt được.
func TestErrorMessages_UseUIWording_CF01_CF04(t *testing.T) {
	banned := []string{"Manager", "Admin", "Member", "Cần làm", "cột Chờ nghiệm thu", "quản trị viên"}
	for _, row := range domainErrors {
		for _, word := range banned {
			if strings.Contains(row.he.msg, word) {
				t.Errorf("%s: message %q còn chữ %q khác với giao diện", row.he.code, row.he.msg, word)
			}
		}
	}
}
