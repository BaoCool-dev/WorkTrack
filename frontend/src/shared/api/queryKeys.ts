/**
 * Khóa gốc của mọi truy vấn báo cáo (features/reports). Đặt ở shared vì features/tasks phải làm mới
 * báo cáo sau khi ghi/xóa giờ, trong khi features/reports đã phụ thuộc features/tasks (tránh import vòng).
 */
export const REPORTS_QUERY_KEY = ['reports'] as const

/**
 * Khóa gốc của mọi truy vấn công việc (features/tasks). features/projects cần làm mới công việc khi
 * đổi cột hoặc trạng thái dự án, trong khi features/tasks đã phụ thuộc features/projects.
 */
export const TASKS_QUERY_KEY = ['tasks'] as const
