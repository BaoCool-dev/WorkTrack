import { useEffect, useRef, useState } from 'react'
import { AiSuggestAssignees, type AssigneeSuggestion } from '@/features/ai'
import { messages } from '@/shared/lib/messages'
import { useToast } from '@/shared/ui'
import { useFetchLatestTask, useUpdateTask } from '../api/queries'
import { findConflict, taskFieldValues, type TaskConflict } from '../model/taskConflict'
import type { Task } from '../model/types'
import { TaskConflictNotice } from './TaskConflictNotice'

const t = messages.ai.suggest

/**
 * CF-12: gợi ý người nhận và giao việc khi Manager bấm Chấp nhận. PUT thay toàn bộ công việc nên
 * trước khi ghi phải tải bản mới nhất: khác lúc mở gợi ý thì không giao, chỉ báo thay đổi (C1).
 */
export function SuggestAssigneeSection({ task }: { task: Task }) {
  const update = useUpdateTask(task.id)
  const fetchLatest = useFetchLatestTask()
  const toast = useToast()
  // Bản đang hiện lúc bấm mở gợi ý. Giữ riêng vì prop task tự đổi theo sự kiện realtime.
  const base = useRef(task)
  const [conflict, setConflict] = useState<TaskConflict | null>(null)

  const onAccept = async (s: AssigneeSuggestion) => {
    const latest = await fetchLatest(task.id)
    const mine = { ...taskFieldValues(base.current), assigneeId: s.userId }
    const found = findConflict(base.current, latest, mine)
    if (found) {
      setConflict(found)
      return
    }
    await update.mutateAsync({
      title: latest.title,
      description: latest.description,
      storyPoint: latest.storyPoint,
      assigneeId: s.userId,
      dueDate: latest.dueDate,
      labelIds: latest.labels.map((l) => l.id),
    })
    toast.show(t.assigned(s.fullName))
  }

  return (
    <>
      {conflict && <ConflictAlert conflict={conflict} />}
      {/* Việc đã xong thì không gợi ý nữa, nhưng vẫn giữ câu báo nếu nó vừa xong giữa lúc bấm. */}
      {task.column.statusGroup !== 'done' && (
        <AiSuggestAssignees
          taskId={task.id}
          onOpen={() => {
            base.current = task
            setConflict(null)
          }}
          onAccept={onAccept}
        />
      )}
    </>
  )
}

function ConflictAlert({ conflict }: { conflict: TaskConflict }) {
  const ref = useRef<HTMLDivElement>(null)
  // Cột phải tự cuộn: người dùng vừa bấm ở dòng dưới thì câu báo có thể nằm ngoài tầm nhìn.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' })
  }, [conflict])
  return (
    <div
      ref={ref}
      role="alert"
      className="flex flex-col gap-2 rounded-md border border-warn-border bg-warn-bg p-3"
    >
      <p className="text-base font-semibold text-warn">{t.conflict.title}</p>
      {conflict.locked.length > 0 && <p className="text-sm text-ink">{t.conflict.done}</p>}
      {conflict.changed.length > 0 && (
        <>
          <p className="text-sm text-ink">{t.conflict.hint}</p>
          <div className="rounded-md bg-surface">
            {/* Hai câu còn lại của bảng này nói về nội dung đang nhập trong form, ở đây không có. */}
            <TaskConflictNotice conflict={{ ...conflict, alsoEdited: [], locked: [] }} />
          </div>
        </>
      )}
    </div>
  )
}
