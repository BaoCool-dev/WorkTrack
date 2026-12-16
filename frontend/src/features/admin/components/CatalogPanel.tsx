import { Pencil, Plus, Trash2 } from 'lucide-react'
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
  PageHeaderActions,
  TableSkeleton,
} from '@/shared/ui'
import type { CatalogKind } from '../api/adminApi'
import { useCatalog, useDeleteCatalog, useSaveCatalog } from '../api/queries'
import type { CatalogItem } from '../model/types'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'
import { NameDialog } from './NameDialog'

const t = messages.admin

const TEXT = { 'job-titles': t.jobTitles, skills: t.skills } as const

/** Câu "đang dùng" theo loại danh mục — backend chặn xóa khi còn người gắn mục này. */
const IN_USE = { 'job-titles': t.org.jobTitleInUse, skills: t.org.skillInUse } as const

function deleteBlockedReason(kind: CatalogKind, item: CatalogItem): string | undefined {
  return item.memberCount > 0 ? IN_USE[kind](formatNumber(item.memberCount)) : undefined
}

type Editing = { mode: 'create' } | { mode: 'edit'; item: CatalogItem }

/** Danh mục phẳng: chức danh hoặc kỹ năng (CF-02). */
export function CatalogPanel({ kind }: { kind: CatalogKind }) {
  const text = TEXT[kind]
  const canManage = useCan('org.manage')
  const query = useCatalog(kind)
  const save = useSaveCatalog(kind)
  const remove = useDeleteCatalog(kind)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleting, setDeleting] = useState<CatalogItem | null>(null)
  const [openKey, setOpenKey] = useState(0)

  const open = (e: Editing) => {
    setOpenKey((k) => k + 1)
    setEditing(e)
  }

  let content
  if (query.isPending) content = <TableSkeleton />
  else if (query.isError)
    content = (
      <ErrorState
        title={t.org.loadError}
        errorRef={query.error instanceof ApiError ? query.error.code : undefined}
        onRetry={() => void query.refetch()}
      />
    )
  else if (query.data.length === 0)
    content = <EmptyState title={text.emptyTitle} description={text.emptyHint} />
  else
    content = (
      <DataTable
        label={text.tableLabel}
        head={[
          { label: t.org.name },
          { label: t.org.members, numeric: true, className: 'w-32' },
          ...(canManage
            ? [
                {
                  label: t.org.actions,
                  align: 'right' as const,
                  className: 'w-px whitespace-nowrap',
                },
              ]
            : []),
        ]}
      >
        {query.data.map((item) => (
          <tr key={item.id}>
            <td className={cellClass}>{item.name}</td>
            <td className={`${cellClass} num text-right`}>{formatNumber(item.memberCount)}</td>
            {canManage && (
              <td className={cellClass}>
                <div className="flex justify-end gap-1">
                  <IconButton
                    icon={Pencil}
                    label={`${t.org.rename} ${item.name}`}
                    tooltip={`${t.org.rename} ${item.name}`}
                    onClick={() => {
                      open({ mode: 'edit', item })
                    }}
                  />
                  <IconButton
                    icon={Trash2}
                    tone="danger"
                    label={`${t.org.remove} ${item.name}`}
                    tooltip={`${t.org.remove} ${item.name}`}
                    onClick={() => {
                      setDeleting(item)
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
              open({ mode: 'create' })
            }}
          >
            {text.add}
          </Button>
        </PageHeaderActions>
      )}
      {content}
      {editing && (
        <NameDialog
          key={openKey}
          title={editing.mode === 'edit' ? text.editTitle : text.createTitle}
          isEdit={editing.mode === 'edit'}
          defaultValues={{ name: editing.mode === 'edit' ? editing.item.name : '' }}
          save={(v) =>
            save.mutateAsync({
              id: editing.mode === 'edit' ? editing.item.id : undefined,
              name: v.name,
            })
          }
          onClose={() => {
            setEditing(null)
          }}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          name={deleting.name}
          blockedReason={deleteBlockedReason(kind, deleting)}
          onConfirm={() => remove.mutateAsync(deleting.id)}
          onClose={() => {
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}
