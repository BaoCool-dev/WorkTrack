import { Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useCan } from '@/features/auth'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import {
  Button,
  cellClass,
  DataTable,
  EmptyState,
  ErrorState,
  IconButton,
  TableSkeleton,
  PageHeaderActions,
} from '@/shared/ui'
import { useDeleteLabel, useLabels, useSaveLabel } from '../api/queries'
import type { Label } from '../model/types'
import { DeleteLabelDialog } from './DeleteLabelDialog'
import { LabelNameDialog } from './LabelNameDialog'

const t = messages.tasks.labels

type Editing = { mode: 'create' } | { mode: 'edit'; label: Label }

/** Tab "Nhãn" ở trang Quản trị (CF-06). Sửa cần quyền org.manage — server kiểm lại. */
export function LabelsPanel() {
  const canManage = useCan('org.manage')
  const query = useLabels()
  const save = useSaveLabel()
  const remove = useDeleteLabel()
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
  else if (query.data.length === 0)
    content = <EmptyState icon={Tags} title={t.emptyTitle} description={t.emptyHint} />
  else
    content = (
      <DataTable
        label={t.tableLabel}
        head={[
          { label: t.colName },
          { label: t.colTasks, numeric: true, className: 'w-32' },
          ...(canManage
            ? [
                {
                  label: t.colActions,
                  align: 'right' as const,
                  className: 'w-px whitespace-nowrap',
                },
              ]
            : []),
        ]}
      >
        {query.data.map((label) => (
          <tr key={label.id}>
            <td className={cellClass}>{label.name}</td>
            <td className={`${cellClass} num text-right`}>{formatNumber(label.taskCount)}</td>
            {canManage && (
              <td className={cellClass}>
                <div className="flex justify-end gap-1">
                  <IconButton
                    icon={Pencil}
                    label={`${t.edit} ${label.name}`}
                    tooltip={`${t.edit} ${label.name}`}
                    onClick={() => {
                      setEditing({ mode: 'edit', label })
                    }}
                  />
                  <IconButton
                    icon={Trash2}
                    tone="danger"
                    label={`${t.remove} ${label.name}`}
                    tooltip={`${t.remove} ${label.name}`}
                    onClick={() => {
                      setDeleting(label)
                    }}
                  />
                </div>
              </td>
            )}
          </tr>
        ))}
      </DataTable>
    )

  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <PageHeaderActions>
          <Button
            icon={<Plus size={16} strokeWidth={2} aria-hidden />}
            onClick={() => {
              setEditing({ mode: 'create' })
            }}
          >
            {t.add}
          </Button>
        </PageHeaderActions>
      )}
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
