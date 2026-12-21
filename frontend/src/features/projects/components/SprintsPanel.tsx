import { CalendarRange, Flag, Play, Plus } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '@/shared/api/http'
import { formatDateRange } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import {
  Badge,
  Button,
  cellClass,
  DataTable,
  EmptyState,
  ErrorState,
  FormAlert,
  IconButton,
  TableSkeleton,
  useToast,
} from '@/shared/ui'
import { useActivateSprint, useCloseSprint, useCreateSprint, useSprints } from '../api/queries'
import { sprintStatusTone } from '../model/status'
import type { Sprint } from '../model/types'
import { ConfirmDialog } from './MembersPanel'
import { SprintFormDialog } from './SprintFormDialog'

const t = messages.projects.sprints

/**
 * Tab "Chu kỳ" (CF-13, UC13). Ai xem được dự án đều thấy danh sách; chỉ Manager phụ trách thấy nút.
 * - canManage: Manager phụ trách (server vẫn kiểm lại, trả 403 cho người khác).
 * - projectClosed: dự án hoàn thành/hủy → khóa Tạo và Kích hoạt (PROJECT_CLOSED), vẫn cho Kết thúc.
 */
export function SprintsPanel({
  projectId,
  canManage,
  projectClosed,
}: {
  projectId: string
  canManage: boolean
  projectClosed: boolean
}) {
  const sprints = useSprints(projectId)
  const create = useCreateSprint(projectId)
  const activate = useActivateSprint(projectId)
  const close = useCloseSprint(projectId)
  const toast = useToast()
  const [creating, setCreating] = useState(false)
  const [closing, setClosing] = useState<Sprint | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  if (sprints.isError && !sprints.data)
    return (
      <ErrorState
        title={t.loadError}
        errorRef={sprints.error instanceof ApiError ? sprints.error.code : undefined}
        onRetry={() => void sprints.refetch()}
      />
    )
  if (!sprints.data) return <TableSkeleton rows={4} />

  const items = sprints.data
  // R07: đã có chu kỳ chạy thì khóa Kích hoạt ở các chu kỳ khác và nói rõ vì sao (V1). Server vẫn chặn thật.
  const running = items.find((s) => s.status === 'active')
  const canCreate = canManage && !projectClosed

  const doActivate = async (s: Sprint) => {
    setActionError(null)
    try {
      await activate.mutateAsync(s.id)
      toast.show(t.activated)
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : messages.errors.unknown)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <p className="text-sm text-ink-muted">{t.intro}</p>
        {canCreate && (
          <div className="ml-auto">
            <Button
              icon={<Plus size={16} strokeWidth={2} aria-hidden />}
              onClick={() => {
                setCreating(true)
              }}
            >
              {t.add}
            </Button>
          </div>
        )}
      </div>
      {canManage && projectClosed && (
        <p className="rounded-md border border-line bg-subtle px-3 py-2 text-sm text-ink-muted">
          {t.closedLocked}
        </p>
      )}
      {canManage && !projectClosed && running && items.some((x) => x.status === 'planned') && (
        <p className="text-sm text-ink-muted">{t.activateBlocked(running.name)}</p>
      )}
      <FormAlert message={actionError} />
      {items.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title={t.emptyTitle}
          description={canCreate ? t.emptyManager : t.emptyViewer}
        />
      ) : (
        <DataTable
          label={t.tableLabel}
          head={[
            { label: t.colName },
            { label: t.colGoal },
            { label: t.colDates },
            { label: t.colStatus },
            ...(canManage ? [{ label: t.colActions }] : []),
          ]}
        >
          {items.map((s) => (
            <tr key={s.id}>
              <td className={cellClass}>
                <span className="font-semibold text-ink">{s.name}</span>
              </td>
              <td className={cellClass}>
                {s.goal ?? <span className="text-ink-faint">{t.noGoal}</span>}
              </td>
              <td className={`${cellClass} whitespace-nowrap`}>
                <span className="num">{formatDateRange(s.startDate, s.endDate)}</span>
              </td>
              <td className={cellClass}>
                <Badge tone={sprintStatusTone[s.status]}>{t.status[s.status]}</Badge>
              </td>
              {canManage && (
                <td className={cellClass}>
                  <SprintActions
                    sprint={s}
                    running={running}
                    projectClosed={projectClosed}
                    pending={activate.isPending}
                    onActivate={() => void doActivate(s)}
                    onClose={() => {
                      setClosing(s)
                    }}
                  />
                </td>
              )}
            </tr>
          ))}
        </DataTable>
      )}
      {creating && (
        <SprintFormDialog
          save={(v) => create.mutateAsync(v)}
          onClose={() => {
            setCreating(false)
          }}
        />
      )}
      {closing && (
        // V4: kết thúc là thao tác không đảo được → hỏi lại.
        <ConfirmDialog
          title={t.closeTitle(closing.name)}
          description={t.closeHint}
          confirmLabel={t.close}
          doneMessage={t.closed}
          onConfirm={() => close.mutateAsync(closing.id)}
          onClose={() => {
            setClosing(null)
          }}
        />
      )}
    </div>
  )
}

/** Chu kỳ Kế hoạch: nút Kích hoạt; Đang chạy: nút Kết thúc; Đã kết thúc: không có thao tác. */
function SprintActions({
  sprint: s,
  running,
  projectClosed,
  pending,
  onActivate,
  onClose,
}: {
  sprint: Sprint
  running: Sprint | undefined
  projectClosed: boolean
  pending: boolean
  onActivate: () => void
  onClose: () => void
}) {
  if (s.status === 'active')
    return (
      <IconButton icon={Flag} label={t.closeLabel(s.name)} tooltip={t.close} onClick={onClose} />
    )
  if (s.status === 'closed') return null
  // Lý do khóa (đang có chu kỳ chạy, dự án đã đóng) ghi một lần phía trên bảng (V1).
  return (
    <IconButton
      icon={Play}
      label={t.activateLabel(s.name)}
      tooltip={t.activate}
      disabled={pending || projectClosed || running !== undefined}
      onClick={onActivate}
    />
  )
}
