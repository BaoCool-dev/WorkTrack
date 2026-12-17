import { Building2, ChevronDown, ChevronRight, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useCan } from '@/features/auth'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  IconButton,
  PageHeaderActions,
  type SelectOption,
  TableSkeleton,
} from '@/shared/ui'
import { useDeleteDepartment, useDepartments, useSaveDepartment } from '../api/queries'
import {
  childCountOf,
  departmentHeadcounts,
  departmentOptions,
  descendantsOf,
  type DepartmentHeadcount,
  flattenDepartments,
  type DepartmentRow,
} from '../model/departmentTree'
import type { Department } from '../model/types'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'
import { NameDialog } from './NameDialog'

const t = messages.admin

/**
 * Cột dẫn của một cấp tổ tiên: rộng 20px (= thụt lề mỗi cấp), có đường kẻ dọc mảnh
 * ở left-2 (8px) — đúng tâm ô mũi tên 16px của phòng cha, nên đường kẻ nằm thẳng dưới mũi tên.
 * Ô cây không có padding dọc và cột dẫn kéo giãn hết chiều cao hàng (h-11),
 * nên đường kẻ của các hàng liên tiếp nối liền nhau.
 */
function TreeGuide() {
  return (
    <span className="relative w-5 shrink-0" aria-hidden data-testid="tree-guide">
      <span className="absolute inset-y-0 left-2 border-l border-line" />
    </span>
  )
}

/**
 * Icon + tên + chip số người. Phòng có con nổi bật hơn (icon Building2 trên nền accent-subtle,
 * chữ đậm) để mắt nhận ra cấp khối; phòng lá chỉ có icon Users nhạt, chữ thường.
 */
function DepartmentName({
  department,
  isParent,
  headcount,
}: {
  department: Department
  isParent: boolean
  headcount: DepartmentHeadcount | undefined
}) {
  // Phòng có con: chip hiện tổng cả nhánh (đệ quy) để Admin thấy quy mô khối; title tách
  // trực tiếp / phòng con. Phòng lá giữ số trực tiếp như cũ.
  const chip =
    isParent && headcount ? (
      <Badge
        title={t.departments.memberCountTitle(
          formatNumber(headcount.direct),
          formatNumber(headcount.descendants),
        )}
      >
        {t.departments.memberCount(formatNumber(headcount.total))}
      </Badge>
    ) : (
      <Badge>{t.departments.memberCount(formatNumber(department.memberCount))}</Badge>
    )
  return (
    <span className="ml-1 flex min-w-0 items-center gap-2">
      {isParent ? (
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent-subtle text-accent"
          aria-hidden
          data-testid="parent-icon"
        >
          <Building2 size={16} strokeWidth={2} />
        </span>
      ) : (
        <span
          className="flex size-7 shrink-0 items-center justify-center text-ink-muted"
          aria-hidden
          data-testid="leaf-icon"
        >
          <Users size={14} strokeWidth={2} />
        </span>
      )}
      <span className={isParent ? 'font-semibold text-ink' : 'text-ink'}>{department.name}</span>
      {chip}
    </span>
  )
}

type Editing = { mode: 'create'; parentId: string | null } | { mode: 'edit'; item: Department }

/** Cây phòng ban (CF-02): thêm cấp gốc / phòng ban con, đổi tên/chuyển cha, xóa. */
export function DepartmentsPanel() {
  const canManage = useCan('org.manage')
  const query = useDepartments()
  const save = useSaveDepartment()
  const remove = useDeleteDepartment()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleting, setDeleting] = useState<Department | null>(null)
  const [openKey, setOpenKey] = useState(0)
  const rows = useMemo(() => flattenDepartments(query.data ?? []), [query.data])
  // Người dùng bấm mở/thu gọn sẽ ghi đè mặc định; chưa bấm thì chỉ phòng ban gốc đang mở (thấy cấp 1).
  const [toggled, setToggled] = useState<Map<string, boolean>>(() => new Map())
  const parents = useMemo(() => new Set(rows.map((d) => d.parentId)), [rows])
  const headcounts = useMemo(() => departmentHeadcounts(query.data ?? []), [query.data])
  const isOpen = (d: DepartmentRow) => toggled.get(d.id) ?? d.depth === 0
  const visibleRows = visibleDepartments(rows, (d) => parents.has(d.id) && !isOpen(d))
  const toggle = (d: DepartmentRow) => {
    setToggled((prev) => new Map(prev).set(d.id, !isOpen(d)))
  }

  const open = (e: Editing) => {
    setOpenKey((k) => k + 1)
    setEditing(e)
  }

  const parentOptions = (exclude: Set<string>): SelectOption[] => [
    { value: '', label: t.departments.root },
    ...departmentOptions(rows.filter((d) => !exclude.has(d.id))),
  ]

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
  else if (rows.length === 0)
    content = <EmptyState title={t.departments.emptyTitle} description={t.departments.emptyHint} />
  else
    content = (
      <DataTable
        label={t.departments.tableLabel}
        head={[
          { label: t.org.name },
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
        {visibleRows.map((d) => (
          <tr key={d.id} className="h-11">
            {/* Ô cây không padding dọc: cột dẫn kéo hết chiều cao hàng nên đường nối liền mạch. */}
            <td className="border-t border-line px-3 py-0 align-middle">
              <div className="flex h-11 items-stretch">
                {Array.from({ length: d.depth }, (_, i) => (
                  <TreeGuide key={i} />
                ))}
                {parents.has(d.id) ? (
                  <button
                    type="button"
                    className="relative inline-flex w-4 shrink-0 items-center justify-center self-center rounded-sm text-ink-muted after:absolute after:-inset-1 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-accent"
                    aria-expanded={isOpen(d)}
                    aria-label={
                      isOpen(d)
                        ? t.departments.collapseChildren(d.name)
                        : t.departments.expandChildren(d.name)
                    }
                    onClick={() => {
                      toggle(d)
                    }}
                  >
                    {isOpen(d) ? (
                      <ChevronDown size={14} strokeWidth={2} aria-hidden />
                    ) : (
                      <ChevronRight size={14} strokeWidth={2} aria-hidden />
                    )}
                  </button>
                ) : (
                  // Giữ chỗ 16px như ô mũi tên để icon và tên các cấp luôn thẳng hàng.
                  <span className="w-4 shrink-0" aria-hidden />
                )}
                <DepartmentName
                  department={d}
                  isParent={parents.has(d.id)}
                  headcount={headcounts.get(d.id)}
                />
              </div>
            </td>
            {canManage && (
              <td className="border-t border-line px-3 py-0.5 align-middle">
                <div className="flex justify-end gap-1">
                  <IconButton
                    icon={Plus}
                    label={t.departments.addChildTo(d.name)}
                    tooltip={t.departments.addChildTo(d.name)}
                    onClick={() => {
                      open({ mode: 'create', parentId: d.id })
                    }}
                  />
                  <IconButton
                    icon={Pencil}
                    label={t.departments.renameOf(d.name)}
                    tooltip={t.departments.renameOf(d.name)}
                    onClick={() => {
                      open({ mode: 'edit', item: d })
                    }}
                  />
                  <IconButton
                    icon={Trash2}
                    tone="danger"
                    label={t.departments.removeOf(d.name)}
                    tooltip={t.departments.removeOf(d.name)}
                    onClick={() => {
                      setDeleting(d)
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
              open({ mode: 'create', parentId: null })
            }}
          >
            {t.departments.add}
          </Button>
        </PageHeaderActions>
      )}
      {content}
      {editing && (
        <NameDialog
          key={openKey}
          title={editing.mode === 'edit' ? t.departments.editTitle : t.departments.createTitle}
          isEdit={editing.mode === 'edit'}
          defaultValues={
            editing.mode === 'edit'
              ? { name: editing.item.name, parentId: editing.item.parentId ?? '' }
              : { name: '', parentId: editing.parentId ?? '' }
          }
          parentOptions={parentOptions(
            editing.mode === 'edit'
              ? descendantsOf(query.data ?? [], editing.item.id)
              : new Set<string>(),
          )}
          save={(v) =>
            save.mutateAsync({
              id: editing.mode === 'edit' ? editing.item.id : undefined,
              name: v.name,
              parentId: v.parentId ?? null,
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
          blockedReason={deleteBlockedReason(query.data ?? [], deleting)}
          onConfirm={() => remove.mutateAsync(deleting.id)}
          onClose={() => {
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}

/**
 * Lý do không xóa được (khớp luật backend): còn phòng ban con trước, rồi còn nhân sự trực tiếp.
 * Trả undefined khi xóa được — hộp thoại chỉ cảnh báo "không hoàn tác được".
 */
function deleteBlockedReason(items: readonly Department[], target: Department): string | undefined {
  const children = childCountOf(items, target.id)
  if (children > 0) return t.org.departmentHasChildren(formatNumber(children))
  if (target.memberCount > 0) return t.org.departmentHasMembers(formatNumber(target.memberCount))
  return undefined
}

/**
 * Lọc các hàng đang thấy: rows theo thứ tự duyệt sâu nên con cháu nằm liền sau cha.
 * Gặp một phòng ban đang thu gọn thì bỏ qua mọi hàng sâu hơn nó cho tới khi về lại cùng cấp.
 */
function visibleDepartments(
  rows: readonly DepartmentRow[],
  isCollapsed: (d: DepartmentRow) => boolean,
): DepartmentRow[] {
  const out: DepartmentRow[] = []
  let hideDeeperThan = Infinity
  for (const d of rows) {
    if (d.depth > hideDeeperThan) continue
    hideDeeperThan = isCollapsed(d) ? d.depth : Infinity
    out.push(d)
  }
  return out
}
