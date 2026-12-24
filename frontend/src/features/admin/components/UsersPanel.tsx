import {
  ArrowRightLeft,
  BadgeCheck,
  KeyRound,
  Lock,
  LockOpen,
  MailPlus,
  Pencil,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth, useCan } from '@/features/auth'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { cn } from '@/shared/lib/cn'
import {
  ActionMenu,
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
  FloatingPanel,
  FormAlert,
  IconButton,
  useToast,
  type ActionMenuItem,
  type BadgeTone,
  type SelectOption,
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
import { ResetPasswordDialog } from './ResetPasswordDialog'
import { SkillsDialog } from './SkillsDialog'
import { TransferProjectsDialog } from './TransferProjectsDialog'
import { UserFormDialog } from './UserFormDialog'

const t = messages.admin.users
const SEARCH_DEBOUNCE_MS = 300
/** Ô Kỹ năng chỉ hiện 1 chip để bảng vừa màn hình; phần còn lại gom vào chip "+N". */
const SHOWN_SKILLS = 1

// Dưới 1280px: ẩn cột Vai trò, giữ cột Họ tên và Thao tác đứng yên khi bảng cuộn ngang.
const roleColClass = 'hidden xl:table-cell'
const stickyNameClass = 'max-xl:sticky max-xl:left-0'
const stickyActionsClass = 'max-xl:sticky max-xl:right-0'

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
  | { kind: 'reset'; user: AdminUser }
  | { kind: 'transfer'; user: AdminUser }

/** Số bộ lọc đang khác mặc định (rỗng = "Tất cả"), tính cả ô tìm kiếm. */
function countFilters(f: UserFilters): number {
  return Object.values(f).filter((v) => v !== '').length
}

/** Ô lọc 160px; chữ dài bị cắt thì rê chuột xem đủ qua `title`. Thiếu chỗ thì các ô co đều. */
function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: readonly SelectOption[]
  onChange: (value: string) => void
}) {
  return (
    // px tường minh vì cỡ chữ gốc là 14px (`w-40` chỉ rộng 140px); min-w-0 để co lại khi hàng chật.
    <div className="w-[160px] min-w-0">
      <Select
        label={label}
        value={value}
        options={options}
        active={value !== ''}
        // trim: nhãn phòng ban con có khoảng trắng thụt lề ở đầu.
        title={options.find((o) => o.value === value)?.label.trim()}
        className="min-h-[40px] truncate"
        onChange={(e) => {
          onChange(e.target.value)
        }}
      />
    </div>
  )
}

function initialFilters(status: string | null): UserFilters {
  const valid = STATUSES.find((s) => s === status)
  return valid ? { ...emptyFilters, status: valid } : emptyFilters
}

/** Ô trống cùng cỡ nút icon, thay cho nút không hiện để các nút thẳng cột giữa các hàng. */
function ActionSlot() {
  return <span aria-hidden className="size-[32px] shrink-0" />
}

/** Danh sách nhân sự: tìm kiếm, lọc, phân trang (B9), thêm/sửa, hồ sơ kỹ năng (CF-02). */
export function UsersPanel() {
  const canManage = useCan('users.manage')
  const canAssignCeo = useCan('users.assign_ceo')
  const canLock = useCan('users.lock')
  const canTransfer = useCan('projects.transfer')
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
  const filtered = countFilters(filters) > 0
  // Đếm theo chữ đang gõ, không chờ debounce, để nút "Xóa lọc" hiện và ẩn ngay.
  const activeFilters = countFilters({ ...filters, search: searchInput })
  const canEdit = (u: AdminUser) => canManage && (u.role !== 'ceo' || canAssignCeo)
  // Không tự khóa mình; tài khoản pending chưa có gì để khóa nên mục Khóa hiện mờ kèm lý do;
  // chỉ khóa vai trò thấp hơn mình (canLockRole). Backend vẫn kiểm tra lại
  // (USER_CANNOT_LOCK_SELF, USER_LAST_ACTIVE_ADMIN, 403 khi vai trò đích không hợp lệ).
  const canToggleLock = (u: AdminUser) =>
    canLock && u.id !== me?.id && canLockRole(me?.role, u.role)
  // Cùng luật vai trò với khóa tài khoản; chỉ tài khoản đang hoạt động mới có mật khẩu để đặt lại.
  const canResetPassword = (u: AdminUser) =>
    canManage && u.status === 'active' && canLockRole(me?.role, u.role)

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

  /** Các mục trong menu "⋯" của một hàng; rỗng thì hàng đó không có nút "⋯". */
  const menuItems = (u: AdminUser): ActionMenuItem[] => {
    const items: ActionMenuItem[] = []
    if (canEdit(u)) {
      items.push({
        label: t.editSkills,
        icon: BadgeCheck,
        onSelect: () => {
          open({ kind: 'skills', user: u })
        },
      })
    }
    if (u.status === 'pending' && canEdit(u)) {
      items.push({ label: t.resend, icon: MailPlus, onSelect: () => void onResend(u) })
    }
    if (canResetPassword(u)) {
      items.push({
        label: t.resetPassword,
        icon: KeyRound,
        onSelect: () => {
          open({ kind: 'reset', user: u })
        },
      })
    }
    // Luôn có ở hàng Manager, kể cả đã khóa; số dự án chỉ tải khi mở hộp thoại.
    if (canTransfer && u.role === 'manager') {
      items.push({
        label: t.transfer,
        icon: ArrowRightLeft,
        onSelect: () => {
          open({ kind: 'transfer', user: u })
        },
      })
    }
    if (canToggleLock(u)) {
      const disabled = u.status === 'disabled'
      items.push({
        label: disabled ? t.unlock : t.lock,
        icon: disabled ? LockOpen : Lock,
        disabledReason: u.status === 'pending' ? t.lockPending : undefined,
        onSelect: () => {
          open({ kind: 'lock', user: u })
        },
      })
    }
    return items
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
            { label: t.colName, className: cn(stickyNameClass, 'max-xl:bg-subtle') },
            { label: t.colRole, className: roleColClass },
            { label: t.colDepartment },
            { label: t.colSkills },
            { label: t.colStatus, className: 'whitespace-nowrap' },
            ...(canManage
              ? [
                  {
                    label: t.colActions,
                    className: cn(stickyActionsClass, 'whitespace-nowrap max-xl:bg-subtle'),
                  },
                ]
              : []),
          ]}
        >
          {users.data.items.map((u) => (
            <tr key={u.id}>
              <td className={cn(cellClass, stickyNameClass, 'max-xl:bg-surface')}>
                <div className="flex max-w-[260px] items-center gap-2">
                  <Avatar name={u.fullName} />
                  <div className="flex min-w-0 flex-col">
                    <span title={u.fullName} className="line-clamp-2 font-semibold text-ink">
                      {u.fullName}
                    </span>
                    <span title={u.email} className="truncate text-sm text-ink-muted">
                      {u.email}
                    </span>
                  </div>
                </div>
              </td>
              <td className={cn(cellClass, roleColClass, 'whitespace-nowrap')}>
                {messages.roles[u.role]}
              </td>
              <td className={cellClass}>
                {/* Giữ bề rộng tối thiểu: màn hẹp thì bảng cuộn ngang, không ép chữ thành cột dọc. */}
                <div className="flex flex-col max-xl:min-w-[180px]">
                  <span>{u.department?.name ?? t.none}</span>
                  {u.jobTitle && <span className="text-sm text-ink-faint">{u.jobTitle.name}</span>}
                </div>
              </td>
              <td className={cellClass}>
                <SkillChips skills={u.skills} userName={u.fullName} />
              </td>
              <td className={`${cellClass} whitespace-nowrap`}>
                <Badge tone={statusTone[u.status]}>{messages.admin.status[u.status]}</Badge>
              </td>
              {canManage && (
                <td className={cn(cellClass, stickyActionsClass, 'max-xl:bg-surface')}>
                  <div className="flex gap-1">
                    {canEdit(u) ? (
                      <IconButton
                        icon={Pencil}
                        label={`${t.edit} ${u.fullName}`}
                        tooltip={t.edit}
                        onClick={() => {
                          open({ kind: 'edit', user: u })
                        }}
                      />
                    ) : (
                      <ActionSlot />
                    )}
                    {menuItems(u).length > 0 ? (
                      <ActionMenu
                        label={`${t.moreActions} ${u.fullName}`}
                        tooltip={t.moreActions}
                        items={menuItems(u)}
                      />
                    ) : (
                      <ActionSlot />
                    )}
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
      <div
        role="group"
        aria-label={t.toolbarLabel}
        className="flex flex-wrap items-end gap-2 xl:flex-nowrap"
      >
        <div className="relative max-w-[320px] min-w-[200px] flex-1">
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
            className="h-[40px] w-full rounded-md border border-line-strong bg-surface pr-3 pl-9 text-base text-ink placeholder:text-ink-faint focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>
        {/* Dưới 1280px: ô lọc và nút xuống dòng cùng nhau (basis-full), nút Thêm không đứng riêng.
            Từ 1280px: `contents` đưa tất cả lên cùng một hàng với ô tìm kiếm. */}
        <div className="flex min-w-0 basis-full items-end gap-2 xl:contents">
          <FilterSelect
            label={t.filterRole}
            value={filters.role}
            options={[all, ...ROLES.map((r) => ({ value: r, label: messages.roles[r] }))]}
            onChange={(value) => {
              setFilter('role', ROLES.find((r) => r === value) ?? '')
            }}
          />
          <FilterSelect
            label={t.filterStatus}
            value={filters.status}
            options={[all, ...STATUSES.map((s) => ({ value: s, label: messages.admin.status[s] }))]}
            onChange={(value) => {
              setFilter('status', STATUSES.find((s) => s === value) ?? '')
            }}
          />
          <FilterSelect
            label={t.filterDepartment}
            value={filters.departmentId}
            options={deptOptions}
            onChange={(value) => {
              setFilter('departmentId', value)
            }}
          />
          <FilterSelect
            label={t.filterJobTitle}
            value={filters.jobTitleId}
            options={[all, ...(jobTitles.data ?? []).map((j) => ({ value: j.id, label: j.name }))]}
            onChange={(value) => {
              setFilter('jobTitleId', value)
            }}
          />
          {activeFilters > 0 && (
            <Button
              variant="secondary"
              className="h-[40px] shrink-0 whitespace-nowrap"
              icon={<X size={16} strokeWidth={2} aria-hidden />}
              onClick={clearFilters}
            >
              {t.clearFiltersCount(formatNumber(activeFilters))}
            </Button>
          )}
          {canManage && (
            <Button
              className="ml-auto h-[40px] shrink-0 whitespace-nowrap"
              icon={<Plus size={16} strokeWidth={2} aria-hidden />}
              onClick={() => {
                open({ kind: 'create' })
              }}
            >
              {t.add}
            </Button>
          )}
        </div>
      </div>
      <FormAlert message={resendError} />
      {content}
      {dialog?.kind === 'create' && (
        <UserFormDialog
          key={dialogKey}
          onCreatedAddSkills={(user) => {
            open({ kind: 'skills', user })
          }}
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
      {dialog?.kind === 'reset' && (
        <ResetPasswordDialog
          key={dialogKey}
          user={dialog.user}
          onClose={() => {
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'transfer' && (
        <TransferProjectsDialog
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

/** Tối đa SHOWN_SKILLS chip trên một dòng; bấm "+N" mở popover liệt kê đủ mọi kỹ năng. */
function SkillChips({ skills, userName }: { skills: UserSkill[]; userName: string }) {
  const [opened, setOpened] = useState(false)
  const moreRef = useRef<HTMLButtonElement>(null)
  const popoverId = useId()
  if (skills.length === 0) {
    return <span className="text-sm text-ink-muted">{t.none}</span>
  }
  const rest = skills.length - SHOWN_SKILLS
  return (
    <div className="flex items-center gap-1 whitespace-nowrap">
      {skills.slice(0, SHOWN_SKILLS).map((s) => (
        <Badge key={s.skillId}>{skillText(s)}</Badge>
      ))}
      {rest > 0 && (
        <button
          ref={moreRef}
          type="button"
          aria-label={t.moreSkillsLabel(formatNumber(rest), userName)}
          aria-haspopup="dialog"
          aria-expanded={opened}
          aria-controls={opened ? popoverId : undefined}
          onClick={() => {
            setOpened((v) => !v)
          }}
          className="rounded-sm border border-line-strong bg-surface px-2 py-0.5 text-sm font-semibold text-ink-muted outline-none hover:bg-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-accent"
        >
          {t.moreSkills(formatNumber(rest))}
        </button>
      )}
      {opened && (
        <FloatingPanel
          id={popoverId}
          anchorRef={moreRef}
          role="dialog"
          label={t.skillsOf(userName)}
          onClose={() => {
            setOpened(false)
          }}
          className="max-w-80 p-3"
        >
          <ul className="flex flex-col gap-1 text-base text-ink">
            {skills.map((s) => (
              <li key={s.skillId}>{skillText(s)}</li>
            ))}
          </ul>
        </FloatingPanel>
      )}
    </div>
  )
}
