import { messages } from '@/shared/lib/messages'
import { LabelChip } from '@/shared/ui'

import { useLabelTones } from '../api/queries'
import type { Ref } from '../model/types'

interface Props {
  labels: readonly Ref[]
  /** Màu theo thứ tự nhãn; nhãn không có trong bảng thì rơi về hash tên. */
  tones?: ReadonlyMap<string, number>
  /** Số chip tối đa; thừa thì gom thành "+N" (title liệt kê tên còn lại). Bỏ trống = hiện hết. */
  max?: number
  className?: string
}

/** Danh sách chip nhãn của một việc (design-system §3, §5). */
export function TaskLabels({ labels, tones, max, className }: Props) {
  const shown = max === undefined ? labels : labels.slice(0, max)
  const rest = labels.slice(shown.length)
  const restNames = rest.map((l) => l.name).join(', ')
  return (
    <span className={className ?? 'flex min-w-0 flex-wrap gap-1'}>
      {shown.map((l) => (
        <LabelChip key={l.id} name={l.name} tone={tones?.get(l.id)} />
      ))}
      {rest.length > 0 && (
        <span
          title={restNames}
          aria-label={messages.kanban.moreLabels(restNames)}
          className="num inline-block shrink-0 rounded-sm bg-subtle px-1.5 py-px text-sm font-semibold text-ink-muted"
        >
          +{rest.length}
        </span>
      )}
    </span>
  )
}

/** Như TaskLabels nhưng tự lấy bảng màu của dự án (dùng ở bảng việc có nhiều dự án). */
export function ProjectTaskLabels({ projectId, ...rest }: Props & { projectId: string }) {
  const tones = useLabelTones(projectId)
  return <TaskLabels {...rest} tones={tones} />
}
