import { Clock } from 'lucide-react'
import { useState, type Ref } from 'react'
import { useAuth } from '@/features/auth'
import { isProjectClosed, type ProjectStatus } from '@/features/projects'
import { ApiError } from '@/shared/api/http'
import {
  formatDate,
  formatHours,
  formatHoursValue,
  formatMinutesAsHours,
} from '@/shared/lib/format'
import { getHoursLevel } from '@/shared/lib/hoursLevel'
import { messages } from '@/shared/lib/messages'
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  HoursLevelMark,
  Pagination,
  Skeleton,
  useToast,
} from '@/shared/ui'
import { useDeleteTimeLog, useTimeLogs, useTimeLogWindow } from '../api/queries'
import { TIME_LOG_PAGE_SIZE, type Task, type TimeLog } from '../model/types'

const t = messages.tasks.timeLog

export interface TimeLogSectionProps {
  task: Task
  /** Người dùng được log giờ vào công việc này (server kiểm lại). */
  canLog: boolean
  onLog: () => void
  /** Gắn vào nút "Log giờ" để hộp chi tiết trả focus về đây khi đóng hộp Log giờ. */
  logButtonRef?: Ref<HTMLButtonElement>
  /** Trạng thái dự án chứa việc — dự án đã đóng thì server từ chối log/xóa giờ (H6). */
  projectStatus?: ProjectStatus
}

/**
 * Giờ làm thực tế (CF-08): tổng giờ so với ước tính kèm ký hiệu mức (B5) và lịch sử log.
 * Giờ thực tế = giờ của chính việc + giờ của các việc con — server tính sẵn (actualMinutes).
 */
export function TimeLogSection({
  task,
  canLog,
  onLog,
  logButtonRef,
  projectStatus,
}: TimeLogSectionProps) {
  const actual = task.actualMinutes / 60
  const hasEstimate = task.estimatedMinutes !== null
  const est = (task.estimatedMinutes ?? 0) / 60
  // H6: dự án đã đóng (hoàn thành/hủy) thì khóa log giờ, lý do nêu trạng thái dự án.
  const projectClosed = projectStatus !== undefined && isProjectClosed(projectStatus)
  // Báo trước khi việc đã khóa Log time (R09) thay vì để người dùng điền form rồi mới bị từ chối.
  const logWindow = useTimeLogWindow(task.id, canLog && !projectClosed)
  const closed = projectClosed || logWindow.data?.closed === true
  const reason = projectClosed
    ? t.projectClosedReason(messages.projects.status[projectStatus])
    : t.closedReason

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold text-ink-faint">{t.title}</h3>
        <span className="num inline-flex items-center gap-1 text-base font-semibold text-ink">
          {hasEstimate ? (
            <>
              <HoursLevelMark level={getHoursLevel(actual, est)} labelled />
              {t.summary(formatHoursValue(actual), formatHoursValue(est))}
            </>
          ) : (
            formatHours(actual)
          )}
        </span>
        {!hasEstimate && task.parentId === null && (
          <span className="text-sm text-ink-faint">{t.noEstimate}</span>
        )}
        {canLog && (
          <Button
            ref={logButtonRef}
            variant="secondary"
            className="ml-auto"
            icon={<Clock aria-hidden className="size-4" />}
            disabled={closed}
            aria-describedby={closed ? closedReasonId(task.id) : undefined}
            onClick={onLog}
          >
            {t.log}
          </Button>
        )}
      </div>
      {canLog && closed && (
        <p id={closedReasonId(task.id)} className="text-sm text-ink-muted">
          {reason}
        </p>
      )}
      {task.subtaskCount > 0 && <p className="text-sm text-ink-faint">{t.includesSubtasks}</p>}
      <TimeLogHistory task={task} canLog={canLog} closed={closed} />
    </section>
  )
}

const closedReasonId = (taskId: string) => `time-log-closed-${taskId}`

function TimeLogHistory({
  task,
  canLog,
  closed,
}: {
  task: Task
  canLog: boolean
  closed: boolean
}) {
  const [page, setPage] = useState(1)
  const query = useTimeLogs(task.id, page)

  if (query.isError && !query.data)
    return (
      <ErrorState
        title={t.loadError}
        errorRef={query.error instanceof ApiError ? query.error.code : undefined}
        onRetry={() => void query.refetch()}
      />
    )
  if (!query.data) return <Skeleton className="h-16 w-full" />
  if (query.data.items.length === 0)
    return (
      <EmptyState
        icon={Clock}
        title={t.emptyTitle}
        description={canLog ? t.emptyHint : t.emptyHintReadOnly}
      />
    )

  return (
    <>
      <h4 className="sr-only">{t.historyTitle}</h4>
      <ul
        aria-label={t.listLabel}
        className="flex flex-col divide-y divide-line rounded-md border border-line"
      >
        {query.data.items.map((log) => (
          <TimeLogRow key={log.id} task={task} log={log} closed={closed} />
        ))}
      </ul>
      {query.data.total > TIME_LOG_PAGE_SIZE && (
        <Pagination
          page={page}
          pageSize={TIME_LOG_PAGE_SIZE}
          total={query.data.total}
          onChange={setPage}
        />
      )}
    </>
  )
}

function TimeLogRow({ task, log, closed }: { task: Task; log: TimeLog; closed: boolean }) {
  const { user } = useAuth()
  const remove = useDeleteTimeLog(task)
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Chỉ người ghi được xóa log của mình (server kiểm lại — CheckTimeLogDelete).
  const mine = user?.id === log.user.id
  const date = formatDate(log.workDate) ?? log.workDate

  const onDelete = async () => {
    setError(null)
    try {
      await remove.mutateAsync(log)
      toast.show(t.deleted)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : messages.errors.unknown)
    }
  }

  return (
    <li className="flex gap-2 p-2.5">
      <Avatar name={log.user.name} size={24} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex items-center gap-2 text-sm">
          <span className="font-semibold text-ink">{log.user.name}</span>
          <span className="num text-ink-faint">{date}</span>
          <span className="num ml-auto font-semibold text-ink">
            {formatMinutesAsHours(log.minutes)}
          </span>
        </p>
        {log.taskId !== task.id && (
          <p className="text-sm text-ink-muted">{t.onSubtask(log.taskTitle)}</p>
        )}
        <p className="text-base whitespace-pre-wrap text-ink">{log.note}</p>
        {error && <p className="text-sm text-bad">{error}</p>}
        {mine &&
          (confirming ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-ink-muted">{t.confirmDelete}</span>
              <Button variant="danger" loading={remove.isPending} onClick={() => void onDelete()}>
                {t.confirm}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setConfirming(false)
                }}
              >
                {t.cancel}
              </Button>
            </div>
          ) : (
            <div>
              {/* Lý do khóa đã hiện một lần ở đầu mục, nút trỏ tới đó qua aria-describedby. */}
              <Button
                variant="ghost"
                aria-label={t.deleteLabel(log.user.name, date)}
                disabled={closed}
                aria-describedby={closed ? closedReasonId(task.id) : undefined}
                onClick={() => {
                  setConfirming(true)
                }}
              >
                {t.delete}
              </Button>
            </div>
          ))}
      </div>
    </li>
  )
}
