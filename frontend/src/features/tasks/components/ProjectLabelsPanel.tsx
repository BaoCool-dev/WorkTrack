import { Plus, Tags } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Button, cellClass, DataTable, EmptyState, ErrorState, TableSkeleton } from '@/shared/ui'
import { useDeleteProjectLabel, useProjectLabels, useSaveProjectLabel } from '../api/queries'
import type { Label } from '../model/types'
import { DeleteLabelDialog } from './DeleteLabelDialog'
import { LabelNameDialog } from './LabelNameDialog'

const t = messages.tasks.labels

type Editing = { mode: 'create' } | { mode: 'edit'; label: Label }

/**
 * Tab "Nhãn" trong cấu hình dự án: nhãn riêng của dự án (CF-06, quyết định 2026-12-12).
 * Trang cha chỉ hiện tab này cho Manager phụ trách — đó là ẩn hiển thị; server mới chặn thật (403).
 */
export function ProjectLabelsPanel({
  projectId,
  canEdit = true,
}: {
  projectId: string
  /** false khi dự án đã đóng (H5): chỉ xem; lý do do trang cha hiện phía trên. */
  canEdit?: boolean
}) {
  const query = useProjectLabels(projectId)
  const save = useSaveProjectLabel(projectId)
  const remove = useDeleteProjectLabel(projectId)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleting, setDeleting] = useState<Label | null>(null)

  let content
  if (query.isPending) content = <TableSkeleton />
  else if (query.isError)
    content = (
      <ErrorState
        title={t.loadError}
        errorRef={query.error instanceof ApiError ? query.error.code : undefined}
        onRetry={() => void query.refetch()}
      />
    )
  else {
    // API trả cả nhãn chung; tab này chỉ quản lý nhãn riêng của dự án.
    const own = query.data.filter((label) => label.scope === 'project')
    content =
      own.length === 0 ? (
        <EmptyState icon={Tags} title={t.projectEmptyTitle} description={t.projectEmptyHint} />
      ) : (
        <DataTable
          label={t.projectTableLabel}
          head={[
            { label: t.colName },
            { label: t.colTasks, numeric: true, className: 'w-32' },
            ...(canEdit ? [{ label: t.colActions, className: 'w-48' }] : []),
          ]}
        >
          {own.map((label) => (
            <tr key={label.id}>
              <td className={cellClass}>{label.name}</td>
              <td className={`${cellClass} num text-right`}>{formatNumber(label.taskCount)}</td>
              {canEdit && (
                <td className={cellClass}>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      aria-label={`${t.edit} ${label.name}`}
                      onClick={() => {
                        setEditing({ mode: 'edit', label })
                      }}
                    >
                      {t.edit}
                    </Button>
                    <Button
                      variant="ghost"
                      aria-label={`${t.remove} ${label.name}`}
                      onClick={() => {
                        setDeleting(label)
                      }}
                    >
                      {t.remove}
                    </Button>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </DataTable>
      )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{t.projectIntro}</p>
        {canEdit && (
          <Button
            icon={<Plus size={16} strokeWidth={2} aria-hidden />}
            onClick={() => {
              setEditing({ mode: 'create' })
            }}
          >
            {t.add}
          </Button>
        )}
      </div>
      {content}
      {editing && (
        <LabelNameDialog
          key={editing.mode === 'edit' ? editing.label.id : 'new'}
          isEdit={editing.mode === 'edit'}
          defaultName={editing.mode === 'edit' ? editing.label.name : ''}
          save={(name) =>
            save.mutateAsync({
              id: editing.mode === 'edit' ? editing.label.id : undefined,
              name,
            })
          }
          onClose={() => {
            setEditing(null)
          }}
        />
      )}
      {deleting && (
        <DeleteLabelDialog
          label={deleting}
          remove={(labelId) => remove.mutateAsync(labelId)}
          pending={remove.isPending}
          onClose={() => {
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}
