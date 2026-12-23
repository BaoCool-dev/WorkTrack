import { Clock, ListChecks, Trash2 } from 'lucide-react'
import { useId, useState, type RefObject } from 'react'
import { useAuth } from '@/features/auth'
import { statusGroupTone, useBoard, type StatusGroup } from '@/features/projects'
import { ApiError } from '@/shared/api/http'
import { formatMinutesAsHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { normalizeName } from '@/shared/lib/normalizeName'
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  FormAlert,
  IconButton,
  Input,
  Select,
  Skeleton,
  useToast,
} from '@/shared/ui'
import {
  useCreateSubtask,
  useDeleteSubtask,
  useMoveSubtask,
  useSubtasks,
  useTimeLogWindow,
} from '../api/queries'
import type { Task } from '../model/types'

const t = messages.tasks.subtasks
const TITLE_MAX = 200

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : messages.errors.unknown
}

/**
 * Công việc con của một việc cha (CF-07). Con chỉ 1 cấp, không Story Point.
 * Quyền ở đây chỉ để ẩn nút — server (CheckSubtaskActor) mới là nơi chặn thật:
 * - thêm con: Manager phụ trách dự án hoặc người nhận việc cha;
 * - chuyển/xóa con: Manager hoặc người nhận việc cha — quyền đi theo cha, nên khi cha được
 *   giao lại thì người nhận mới quản luôn các con (bản sao người nhận trên con có thể cũ).
 */
export function SubtasksSection({
  task,
  canEdit,
  projectClosed = false,
  canLog = false,
  onLog,
  returnFocus,
}: {
  task: Task
  canEdit: boolean
  /** Dự án đã hoàn thành/hủy: backend chặn thêm/chuyển/xóa con (EnsureOpen) → chỉ xem. */
  projectClosed?: boolean
  /** Người dùng được log giờ vào việc cha, nên cũng vào được việc con (server kiểm lại). */
  canLog?: boolean
  /** Mở hộp Log giờ với việc con đã chọn sẵn. */
  onLog?: (subtaskId: string) => void
  /** Vừa đóng hộp Log giờ của việc con `id` → gắn ref vào nút của dòng đó để trả focus. */
  returnFocus?: { id: string; ref: RefObject<HTMLButtonElement | null> }
}) {
  const { user } = useAuth()
  const query = useSubtasks(task.id)
  const board = useBoard(task.projectId)
  const canAdd = !projectClosed && (canEdit || (user !== null && task.assignee?.id === user.id))
  const [adding, setAdding] = useState(false)
  // Việc cha khóa thì mọi việc con đều khóa: hỏi một lần, chung cache với mục Giờ làm thực tế (nơi nêu lý do).
  // Việc con đã xong còn có thể khóa riêng (server checkWindows) → SubtaskRow hỏi thêm cho dòng đó.
  const askWindow = canLog && !projectClosed
  const logWindow = useTimeLogWindow(task.id, askWindow)
  const showLog = askWindow && !logWindow.isPending && logWindow.data?.closed !== true

  const subs = query.data ?? []
  const done = subs.filter((s) => s.column.statusGroup === 'done').length
  const columns = (board.data?.columns ?? []).map((c) => ({
    value: c.id,
    label: c.name,
    statusGroup: c.statusGroup,
  }))

  let content
  if (query.isError)
    content = (
      <ErrorState
        title={t.loadError}
        errorRef={query.error instanceof ApiError ? query.error.code : undefined}
        onRetry={() => void query.refetch()}
      />
    )
  else if (query.isPending) content = <Skeleton className="h-16 w-full" />
  else if (subs.length === 0 && !adding)
    content = <EmptyState icon={ListChecks} title={t.emptyTitle} description={t.emptyHint} />
  else
    content = (
      <ul
        aria-label={t.listLabel}
        className="flex flex-col divide-y divide-line rounded-md border border-line"
      >
        {subs.map((s) => (
          <SubtaskRow
            key={s.id}
            parentId={task.id}
            sub={s}
            columns={columns}
            canChange={canAdd}
            onLog={
              showLog && onLog
                ? () => {
                    onLog(s.id)
                  }
                : undefined
            }
            logButtonRef={returnFocus?.id === s.id ? returnFocus.ref : undefined}
          />
        ))}
      </ul>
    )

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold text-ink-faint">{t.title}</h3>
        {subs.length > 0 && (
          <span className="num text-sm text-ink-muted">
            {t.progress(formatNumber(done), formatNumber(subs.length))}
          </span>
        )}
        {canAdd && !adding && (
          <Button
            variant="secondary"
            className="ml-auto"
            onClick={() => {
              setAdding(true)
            }}
          >
            {t.add}
          </Button>
        )}
      </div>
      {content}
      {adding && (
        <AddSubtaskForm
          parentId={task.id}
          onDone={() => {
            setAdding(false)
          }}
        />
      )}
      {/* Dự án đã đóng: lý do đã nêu ở đầu hộp chi tiết, không lặp lại câu "chỉ xem" ở đây. */}
      {!canAdd && !projectClosed && <p className="text-sm text-ink-faint">{t.readOnly}</p>}
    </section>
  )
}

function AddSubtaskForm({ parentId, onDone }: { parentId: string; onDone: () => void }) {
  const create = useCreateSubtask(parentId)
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [serverError, setServerError] = useState<string | null>(null)

  const submit = async () => {
    // Chuẩn hóa như backend (NFC + gộp khoảng trắng) rồi mới đếm độ dài.
    const value = normalizeName(title)
    if (value === '') {
      setFieldError(t.titleRequired)
      return
    }
    if (Array.from(value).length > TITLE_MAX) {
      setFieldError(t.titleTooLong)
      return
    }
    setFieldError(undefined)
    setServerError(null)
    try {
      await create.mutateAsync({ title: value, description: '' })
      toast.show(t.created)
      onDone()
    } catch (err) {
      setServerError(errorText(err))
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      className="flex flex-col gap-2 rounded-md border border-line bg-subtle p-3"
    >
      <FormAlert message={serverError} />
      <Input
        label={t.addTitle}
        placeholder={t.addPlaceholder}
        value={title}
        error={fieldError}
        autoFocus
        onChange={(e) => {
          setTitle(e.target.value)
        }}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t.cancel}
        </Button>
        <Button type="submit" loading={create.isPending}>
          {t.save}
        </Button>
      </div>
    </form>
  )
}

interface RowProps {
  parentId: string
  sub: Task
  columns: { value: string; label: string; statusGroup: StatusGroup }[]
  canChange: boolean
  /** Không truyền = không được log giờ hoặc việc cha đã khóa → không hiện nút. */
  onLog?: () => void
  logButtonRef?: RefObject<HTMLButtonElement | null>
}

function SubtaskRow({ parentId, sub, columns, canChange, onLog, logButtonRef }: RowProps) {
  const move = useMoveSubtask(parentId)
  const remove = useDeleteSubtask(parentId)
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const confirmTitleId = useId()
  const [error, setError] = useState<string | null>(null)

  // Con đi thẳng tới cột bất kỳ, không qua luật workflow_transition (R của CF-07).
  const onMove = async (columnId: string) => {
    setError(null)
    try {
      await move.mutateAsync({ id: sub.id, columnId })
      toast.show(t.moved)
    } catch (err) {
      setError(errorText(err))
    }
  }

  // Checklist: tick = sang cột done đầu tiên, bỏ tick = về cột in_progress đầu tiên.
  // Chỉ đổi cột qua API move sẵn có nên người nhận và Log time của việc con giữ nguyên, không đổi CSDL.
  const isDone = sub.column.statusGroup === 'done'
  // Chỉ việc con đã xong mới có thể khóa riêng (Done quá 24 giờ) → các dòng khác không gọi thêm API.
  const askOwnWindow = onLog !== undefined && isDone
  const ownWindow = useTimeLogWindow(sub.id, askOwnWindow)
  const canLogHere = !askOwnWindow || (!ownWindow.isPending && ownWindow.data?.closed !== true)
  const target = columns.find((c) => c.statusGroup === (isDone ? 'in_progress' : 'done'))

  const onRemove = async () => {
    setError(null)
    try {
      await remove.mutateAsync(sub.id)
      toast.show(t.removed)
    } catch (err) {
      setError(errorText(err))
      setConfirming(false)
    }
  }

  return (
    <li className="flex flex-col gap-2 px-3 py-2">
      <div className="flex items-center gap-3">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          aria-label={t.check(sub.title)}
          title={target ? undefined : t.noTarget}
          checked={isDone}
          disabled={!canChange || move.isPending || !target}
          onChange={() => {
            if (target) void onMove(target.value)
          }}
        />
        <span
          title={sub.title}
          className={`line-clamp-2 min-w-0 flex-1 text-base break-words ${isDone ? 'text-ink-faint line-through' : 'text-ink'}`}
        >
          {sub.title}
        </span>
        <span className="num shrink-0 text-sm text-ink-muted">
          {t.logged(formatMinutesAsHours(sub.loggedMinutes))}
        </span>
        {sub.assignee ? (
          <span title={sub.assignee.name} className="inline-flex shrink-0">
            <Avatar name={sub.assignee.name} size={24} />
          </span>
        ) : (
          <span
            role="img"
            aria-label={t.unassigned}
            title={t.unassigned}
            className="size-6 shrink-0 rounded-full border border-dashed border-line-strong"
          />
        )}
        {canChange && columns.length > 0 ? (
          <div className="w-44 shrink-0">
            <Select
              label={t.column(sub.title)}
              hideLabel
              options={columns.map(({ value, label }) => ({ value, label }))}
              value={sub.column.id}
              disabled={move.isPending}
              onChange={(e) => void onMove(e.target.value)}
            />
          </div>
        ) : (
          <Badge tone={statusGroupTone[sub.column.statusGroup]}>{sub.column.name}</Badge>
        )}
        {onLog && canLogHere && (
          <IconButton
            ref={logButtonRef}
            icon={Clock}
            label={t.logTime(sub.title)}
            tooltip={messages.tasks.timeLog.log}
            onClick={onLog}
          />
        )}
        {canChange && (
          <Button
            variant="ghost"
            aria-label={t.remove(sub.title)}
            onClick={() => {
              setConfirming(true)
            }}
          >
            <Trash2 size={16} aria-hidden />
          </Button>
        )}
      </div>
      <FormAlert message={error} />
      {confirming && (
        <div
          role="group"
          aria-labelledby={confirmTitleId}
          className="flex items-center gap-2 rounded-md border border-bad-border bg-bad-bg p-2"
          onKeyDown={(e) => {
            // Esc chỉ hủy xác nhận; chặn lan lên document để không đóng luôn hộp thoại công việc.
            if (e.key === 'Escape') {
              e.stopPropagation()
              setConfirming(false)
            }
          }}
        >
          <div className="flex-1">
            <p id={confirmTitleId} className="text-sm font-semibold text-ink">
              {t.removeTitle(sub.title)}
            </p>
            <p className="text-sm text-ink-muted">{t.removeHint}</p>
          </div>
          <Button
            variant="secondary"
            autoFocus
            onClick={() => {
              setConfirming(false)
            }}
          >
            {t.cancel}
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => void onRemove()}>
            {t.removeConfirm}
          </Button>
        </div>
      )}
    </li>
  )
}
