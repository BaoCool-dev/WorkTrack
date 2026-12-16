import {
  BadgeCheck,
  Lock,
  LockOpen,
  MailPlus,
  Pencil,
  Plus,
  Search,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth, useCan } from '@/features/auth'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import {
  Avatar,
  Badge,
  Button,
  cellClass,
  DataTable,
  TableSkeleton,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  FormAlert,
  useToast,
  type BadgeTone,
} from '@/shared/ui'
import { useCatalog, useDepartments, useResendActivation, useUsers } from '../api/queries'
import { departmentOptions, flattenDepartments } from '../model/departmentTree'
import {
  emptyFilters,
  PAGE_SIZE,
  ROLES,
  STATUSES,
  type AdminUser,
  type UserFilters,
  type UserStatus,
} from '../model/types'
import { LockUserDialog } from './LockUserDialog'
import { canLockRole } from '../model/lockRules'
import { SkillsDialog } from './SkillsDialog'
import { UserFormDialog } from './UserFormDialog'

const t = messages.admin.users
const SEARCH_DEBOUNCE_MS = 300
/** Ô Kỹ năng chỉ hiện 2 chip để hàng không cao lên; phần còn lại gom vào chip "+N". */
const SHOWN_SKILLS = 2

const statusTone: Record<UserStatus, BadgeTone> = {
  pending: 'warn',
  active: 'ok',
  disabled: 'draft',
}

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit'; user: AdminUser }
  | { kind: 'skills'; user: AdminUser }
  | { kind: 'lock'; user: AdminUser }

function hasFilters(f: UserFilters): boolean {
  return Object.values(f).some((v) => v !== '')
}

function initialFilters(status: string | null): UserFilters {
  const valid = STATUSES.find((s) => s === status)
  return valid ? { ...emptyFilters, status: valid } : emptyFilters
}

interface RowActionProps {
  visible: boolean
  icon: LucideIcon
  label: string
  onClick: () => void
}

/** Nút icon 32px ở cột Thao tác. Khi không hiện, để lại ô trống cùng cỡ cho các nút thẳng cột giữa các hàng. */
function RowAction({ visible, icon: Icon, label, onClick }: RowActionProps) {
  if (!visible) return <span aria-hidden className="size-8 shrink-0" />
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 outline-none hover:bg-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-accent"
    >
      <Icon size={16} strokeWidth={2} aria-hidden />
    </button>
  )
}

/** Danh sách nhân sự: tìm kiếm, lọc, phân trang (B9), thêm/sửa, hồ sơ kỹ năng (CF-02). */
export function UsersPanel() {
  const canManage = useCan('users.manage')
  const canAssignCeo = useCan('users.assign_ceo')
  const canLock = useCan('users.lock')
  const me = useAuth().user
  const toast = useToast()
  // ?status=pending (liên kết "Cần chú ý" ở Trang của tôi) lọc sẵn theo trạng thái khi mở trang.
  const [params] = useSearchParams()
  const [filters, setFilters] = useState<UserFilters>(() => initialFilters(params.get('status')))
  const [searchInput, setSearchInput] = useState('')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [dialogKey, setDialogKey] = useState(0)

  const users = useUsers({ ...filters, page, pageSize: PAGE_SIZE })
  const departments = useDepartments()
  const jobTitles = useCatalog('job-titles')
  const resend = useResendActivation()
  const [resendError, setResendError] = useState<string | null>(null)

  useEffect(() => {
    const id = setTimeout(() => {
      setFilters((f) => (f.search === searchInput ? f : { ...f, search: searchInput }))
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(id)
    }
  }, [searchInput])

  const setFilter = <K extends keyof UserFilters>(key: K, value: UserFilters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }))
    setPage(1)
  }
  const clearFilters = () => {
    setSearchInput('')
    setFilters(emptyFilters)
    setPage(1)
  }
  const open = (d: Dialog) => {
    setDialogKey((k) => k + 1)
    setDialog(d)
  }

  const all = { value: '', label: t.all }
  const deptOptions = useMemo(
    () => [all, ...departmentOptions(flattenDepartments(departments.data ?? []))],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `all` là hằng theo messages
    [departments.data],
  )
  const filtered = hasFilters(filters)
  const canEdit = (u: AdminUser) => canManage && (u.role !== 'ceo' || canAssignCeo)
  // Không tự khóa mình; tài khoản pending chưa kích hoạt thì chưa có gì để khóa;
  // chỉ khóa vai trò thấp hơn mình (canLockRole). Backend vẫn kiểm tra lại
  // (USER_CANNOT_LOCK_SELF, USER_LAST_ACTIVE_ADMIN, 403 khi vai trò đích không hợp lệ).
  const canToggleLock = (u: AdminUser) =>
    canLock && u.id !== me?.id && u.status !== 'pending' && canLockRole(me?.role, u.role)

  const onResend = async (u: AdminUser) => {
    setResendError(null)
    try {
      await resend.mutateAsync(u.id)
      toast.show(t.resent)
    } catch (err) {
      // Lỗi cần đọc kỹ: hiện dải lỗi, không dùng toast (design-system §5).
      setResendError(err instanceof ApiError ? err.message : messages.errors.unknown)
    }
  }

  let content
  if (users.isError && !users.data)
    content = (
      <ErrorState
        title={t.loadError}
        errorRef={users.error instanceof ApiError ? users.error.code : undefined}
        onRetry={() => void users.refetch()}
      />
    )
  else if (!users.data) content = <TableSkeleton rows={8} />
  else if (users.data.total === 0)
    content = filtered ? (
      <EmptyState
        icon={Search}
        title={t.noMatchTitle}
        description={t.noMatchHint}
        actions={
          <Button variant="secondary" onClick={clearFilters}>
            {t.clearFilters}
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={Users}
        title={t.emptyTitle}
        description={t.emptyHint}
        actions={
          canManage && (
            <Button
              icon={<Plus size={16} strokeWidth={2} aria-hidden />}
              onClick={() => {
                open({ kind: 'create' })
              }}
            >
              {t.add}
            </Button>
          )
        }
      />
    )
  else
    content = (
      <>
        <DataTable
          label={t.tableLabel}
          head={[
            { label: t.colName },
            { label: t.colRole },
            { label: t.colDepartment },
            { label: t.colJobTitle },
            { label: t.colSkills },
            { label: t.colStatus },
            ...(canManage ? [{ label: t.colActions }] : []),
          ]}
        >
          {users.data.items.map((u) => (
            <tr key={u.id}>
              <td className={cellClass}>
                <div className="flex items-center gap-2">
                  <Avatar name={u.fullName} />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold text-ink">{u.fullName}</span>
                    <span className="truncate text-sm text-ink-muted">{u.email}</span>
                  </div>
                </div>
              </td>
              <td className={`${cellClass} whitespace-nowrap`}>{messages.roles[u.role]}</td>
              <td className={`${cellClass} whitespace-nowrap`}>{u.department?.name ?? t.none}</td>
              <td className={`${cellClass} whitespace-nowrap`}>{u.jobTitle?.name ?? t.none}</td>
              <td className={cellClass}>
                <SkillChips skills={u.skills} />
              </td>
              <td className={`${cellClass} whitespace-nowrap`}>
                <Badge tone={statusTone[u.status]}>{messages.admin.status[u.status]}</Badge>
              </td>
              {canManage && (
                <td className={cellClass}>
                  <div className="flex gap-1">
                    <RowAction
                      visible={canEdit(u)}
                      icon={Pencil}
                      label={`${t.edit} ${u.fullName}`}
                      onClick={() => {
                        open({ kind: 'edit', user: u })
                      }}
                    />
                    <RowAction
                      visible={canEdit(u)}
                      icon={BadgeCheck}
                      label={`${t.editSkills} ${u.fullName}`}
                      onClick={() => {
                        open({ kind: 'skills', user: u })
                      }}
                    />
                    <RowAction
                      visible={u.status === 'pending' && canEdit(u)}
                      icon={MailPlus}
                      label={`${t.resend} ${u.fullName}`}
                      onClick={() => void onResend(u)}
                    />
                    <RowAction
                      visible={canToggleLock(u)}
                      icon={u.status === 'disabled' ? LockOpen : Lock}
                      label={`${u.status === 'disabled' ? t.unlock : t.lock} ${u.fullName}`}
                      onClick={() => {
                        open({ kind: 'lock', user: u })
                      }}
                    />
                  </div>
                </td>
              )}
            </tr>
          ))}
        </DataTable>
        <div className="flex items-center justify-between">
          <span className="num text-sm text-ink-muted">
            {t.total(formatNumber(users.data.total))}
          </span>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={users.data.total}
            onChange={setPage}
          />
        </div>
      </>
    )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative w-72">
          <Search
            size={16}
            strokeWidth={2}
            aria-hidden
            className="pointer-events-none absolute top-3 left-3 text-ink-faint"
          />
          <input
            type="search"
            aria-label={t.searchLabel}
            placeholder={t.search}
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value)
            }}
            className="h-10 w-full rounded-md border border-line-strong bg-surface pr-3 pl-9 text-base text-ink placeholder:text-ink-faint focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>
        <div className="w-40">
          <Select
            label={t.filterRole}
            value={filters.role}
            options={[all, ...ROLES.map((r) => ({ value: r, label: messages.roles[r] }))]}
            onChange={(e) => {
              const v = ROLES.find((r) => r === e.target.value)
              setFilter('role', v ?? '')
            }}
          />
        </div>
        <div className="w-40">
          <Select
            label={t.filterStatus}
            value={filters.status}
            options={[all, ...STATUSES.map((s) => ({ value: s, label: messages.admin.status[s] }))]}
            onChange={(e) => {
              const v = STATUSES.find((s) => s === e.target.value)
              setFilter('status', v ?? '')
            }}
          />
        </div>
        <div className="w-48">
          <Select
            label={t.filterDepartment}
            value={filters.departmentId}
            options={deptOptions}
            onChange={(e) => {
              setFilter('departmentId', e.target.value)
            }}
          />
        </div>
        <div className="w-44">
          <Select
            label={t.filterJobTitle}
            value={filters.jobTitleId}
            options={[all, ...(jobTitles.data ?? []).map((j) => ({ value: j.id, label: j.name }))]}
            onChange={(e) => {
              setFilter('jobTitleId', e.target.value)
            }}
          />
        </div>
        {filtered && (
          <Button variant="ghost" onClick={clearFilters}>
            {t.clearFilters}
          </Button>
        )}
        {canManage && (
          <Button
            className="ml-auto"
            icon={<Plus size={16} strokeWidth={2} aria-hidden />}
            onClick={() => {
              open({ kind: 'create' })
            }}
          >
            {t.add}
          </Button>
        )}
      </div>
      <FormAlert message={resendError} />
      {content}
      {dialog?.kind === 'create' && (
        <UserFormDialog
          key={dialogKey}
          onClose={() => {
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'edit' && (
        <UserFormDialog
          key={dialogKey}
          user={dialog.user}
          onClose={() => {
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'lock' && (
        <LockUserDialog
          key={dialogKey}
          user={dialog.user}
          onClose={() => {
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'skills' && (
        <SkillsDialog
          key={dialogKey}
          user={dialog.user}
          onClose={() => {
            setDialog(null)
          }}
        />
      )}
    </div>
  )
}

type UserSkill = AdminUser['skills'][number]

const skillText = (s: UserSkill) => `${s.name} · ${messages.admin.levels[s.level]}`

/** Tối đa SHOWN_SKILLS chip; chip "+N" có title liệt kê đủ mọi kỹ năng. */
function SkillChips({ skills }: { skills: UserSkill[] }) {
  if (skills.length === 0) {
    return <span className="text-sm text-ink-muted">{t.none}</span>
  }
  const rest = skills.length - SHOWN_SKILLS
  return (
    <div className="flex flex-wrap gap-1">
      {skills.slice(0, SHOWN_SKILLS).map((s) => (
        <Badge key={s.skillId}>{skillText(s)}</Badge>
      ))}
      {rest > 0 && (
        <Badge title={skills.map(skillText).join(', ')}>{t.moreSkills(formatNumber(rest))}</Badge>
      )}
    </div>
  )
}
