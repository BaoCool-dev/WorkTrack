package gemini

import (
	"fmt"
	"strings"

	"github.com/BaoCool-dev/WorkTrack/backend/internal/application/ai"
)

// Prompt viết tiếng Việt vì đầu ra (tiêu đề, mô tả, lý do) hiển thị thẳng cho người dùng.
// Đầu vào đã được use case che email/SĐT và thay tên người bằng mã ẩn danh U1..Un —
// file này không nhận và không được nhận dữ liệu cá nhân nào.

func decomposePrompt(in ai.DecomposeInput) string {
	var b strings.Builder
	b.WriteString("Bạn là trợ lý lập kế hoạch dự án phần mềm.\n")
	b.WriteString("Hãy phân rã yêu cầu dưới đây thành các CÔNG VIỆC CHA độc lập (không sinh công việc con).\n")
	b.WriteString("Quy tắc:\n")
	b.WriteString("- Tối đa 15 công việc, mỗi việc có title (≤ 200 ký tự), description ngắn gọn, storyPoint.\n")
	b.WriteString("- storyPoint chỉ được là một trong: 1, 2, 3, 5, 8, 13, 21.\n")
	b.WriteString("- Viết bằng tiếng Việt. Chỉ dựa trên nội dung yêu cầu, không bịa thêm phạm vi.\n")
	b.WriteString("- Trả về JSON đúng schema: {\"tasks\":[{\"title\",\"description\",\"storyPoint\"}]}.\n\n")
	fmt.Fprintf(&b, "Dự án: %s\n", in.ProjectName)
	b.WriteString("Yêu cầu:\n<<<\n")
	b.WriteString(in.Requirement)
	b.WriteString("\n>>>\n")
	return b.String()
}

func suggestPrompt(in ai.SuggestInput) string {
	var b strings.Builder
	b.WriteString("Bạn là trợ lý phân công công việc.\n")
	b.WriteString("Chọn tối đa 3 ứng viên phù hợp nhất cho công việc dưới đây, xếp theo mức phù hợp giảm dần.\n")
	b.WriteString("Quy tắc:\n")
	b.WriteString("- Chỉ dùng mã ứng viên (ref) có trong danh sách.\n")
	b.WriteString("- Lý do (reason) bằng tiếng Việt, ≤ 300 ký tự, CHỈ dựa trên kỹ năng, số việc đang làm và số giờ đã ghi tuần này được cung cấp.\n")
	b.WriteString("- Ưu tiên kỹ năng khớp, sau đó tải việc thấp.\n")
	b.WriteString("- Trả về JSON đúng schema: {\"suggestions\":[{\"ref\",\"reason\"}]}.\n\n")
	fmt.Fprintf(&b, "Công việc: %s\n", in.TaskTitle)
	if in.TaskDescription != "" {
		fmt.Fprintf(&b, "Mô tả: %s\n", in.TaskDescription)
	}
	if in.StoryPoint != nil {
		fmt.Fprintf(&b, "Story Point: %d\n", *in.StoryPoint)
	}
	if len(in.Labels) > 0 {
		fmt.Fprintf(&b, "Nhãn: %s\n", strings.Join(in.Labels, ", "))
	}
	b.WriteString("\nỨng viên:\n")
	for _, c := range in.Candidates {
		skills := make([]string, 0, len(c.Skills))
		for _, s := range c.Skills {
			skills = append(skills, fmt.Sprintf("%s (%s)", s.Name, s.Level))
		}
		if len(skills) == 0 {
			skills = append(skills, "chưa khai báo")
		}
		fmt.Fprintf(&b, "- %s: kỹ năng %s; đang làm %d việc (mọi dự án); đã ghi %d phút tuần này\n",
			c.Ref, strings.Join(skills, ", "), c.ActiveTasks, c.WeekMinutes)
	}
	return b.String()
}
