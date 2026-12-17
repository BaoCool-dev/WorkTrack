import { Lock } from 'lucide-react'
import type { ProjectStatus } from '@/features/projects'
import { messages } from '@/shared/lib/messages'

/**
 * Khối thông tin khi dự án đã hoàn thành/hủy: nói vì sao các nút tạo, sửa, kéo thả bị khóa
 * (backend chặn bằng EnsureOpen) và ai mở lại được. Dùng chung cho Kanban, danh sách việc và chi tiết.
 */
export function ProjectClosedNote({ status }: { status: ProjectStatus }) {
  return (
    <p
      role="status"
      className="flex items-start gap-2 rounded-md border border-line bg-subtle px-3 py-2 text-sm text-ink-muted"
    >
      <Lock size={14} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0" />
      {messages.tasks.detail.projectClosed(messages.projects.status[status])}
    </p>
  )
}
