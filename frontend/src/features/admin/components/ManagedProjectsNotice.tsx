import { TriangleAlert } from 'lucide-react'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import type { ManagedProject } from '../model/types'

const t = messages.admin.managedNotice

/** Số tên dự án hiện tối đa; phần còn lại gộp thành "+M dự án khác". */
const MAX_NAMES = 3

/**
 * Khung cảnh báo trong hộp khóa và hộp đổi vai trò: người này còn phụ trách dự án nào
 * và phải làm gì (`action`). Không có dự án → không hiện gì.
 */
export function ManagedProjectsNotice({
  projects,
  action,
}: {
  projects: ManagedProject[]
  action: string
}) {
  if (projects.length === 0) return null
  const hidden = projects.length - MAX_NAMES
  return (
    <div className="mt-2 flex gap-2 rounded-md border border-warn-border bg-warn-bg px-3 py-2 text-sm text-warn">
      <TriangleAlert size={16} strokeWidth={2} aria-hidden className="shrink-0" />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold">{t.title(formatNumber(projects.length))}</p>
        <ul className="list-disc pl-4 wrap-break-word">
          {projects.slice(0, MAX_NAMES).map((p) => (
            <li key={p.id}>{p.name}</li>
          ))}
          {hidden > 0 && <li className="list-none">{t.more(formatNumber(hidden))}</li>}
        </ul>
        <p className="font-semibold">{action}</p>
      </div>
    </div>
  )
}
