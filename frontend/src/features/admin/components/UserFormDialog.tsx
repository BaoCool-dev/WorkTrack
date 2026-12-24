import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { type Role, useAuth, useCan } from '@/features/auth'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import {
  Button,
  Dialog,
  DiscardButtons,
  FormAlert,
  Input,
  Select,
  Skeleton,
  useDiscardGuard,
  useToast,
} from '@/shared/ui'
import {
  useCatalog,
  useCreateUser,
  useDepartments,
  useFetchUserImpact,
  useUpdateUser,
} from '../api/queries'
import { departmentOptions, flattenDepartments } from '../model/departmentTree'
import { openManagedProjects } from '../model/managedProjects'
import { userFormSchema, type UserFormInput, type UserFormValues } from '../model/schemas'
import {
  ROLES,
  type AdminUser,
  type CatalogItem,
  type Department,
  type UserImpact,
} from '../model/types'
import { ManagedProjectsNotice } from './ManagedProjectsNotice'

const t = messages.admin.userForm

/** Bước xác nhận đổi vai trò: giữ giá trị form đã hợp lệ + số liệu ảnh hưởng (null = không tải được). */
interface RoleConfirm {
  values: UserFormValues
  impact: UserImpact | null
}

const FIELD_ERRORS = {
  DEPARTMENT_NOT_FOUND: 'departmentId',
  JOB_TITLE_NOT_FOUND: 'jobTitleId',
  USER_CANNOT_CHANGE_OWN_ROLE: 'role',
} as const satisfies Record<string, keyof UserFormInput>

function fieldFor(code: string): keyof UserFormInput | undefined {
  return code in FIELD_ERRORS ? FIELD_ERRORS[code as keyof typeof FIELD_ERRORS] : undefined
}

export interface UserFormDialogProps {
  /** Không có = thêm mới. */
  user?: AdminUser
  /** Thêm mới xong thì mở hồ sơ kỹ năng của người vừa tạo; có thì form hiện nút "Tạo và gắn kỹ năng". */
  onCreatedAddSkills?: (user: AdminUser) => void
  onClose: () => void
}

/** Thêm/sửa nhân sự (CF-02). Chờ tải danh mục để giá trị mặc định của ô chọn khớp. */
export function UserFormDialog({ user, onCreatedAddSkills, onClose }: UserFormDialogProps) {
  const departments = useDepartments()
  const jobTitles = useCatalog('job-titles')
  if (departments.data && jobTitles.data)
    return (
      <UserForm
        user={user}
        departments={departments.data}
        jobTitles={jobTitles.data}
        onCreatedAddSkills={onCreatedAddSkills}
        onClose={onClose}
      />
    )
  return (
    <Dialog
      open
      onClose={onClose}
      title={user ? t.editTitle : t.createTitle}
      body={
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      }
    >
      <Button variant="secondary" onClick={onClose}>
        {messages.common.cancel}
      </Button>
    </Dialog>
  )
}

function UserForm({
  user,
  departments,
  jobTitles,
  onCreatedAddSkills,
  onClose,
}: {
  user?: AdminUser
  departments: Department[]
  jobTitles: CatalogItem[]
  onCreatedAddSkills?: (user: AdminUser) => void
  onClose: () => void
}) {
  const formId = useId()
  const toast = useToast()
  const me = useAuth().user
  const canAssignCeo = useCan('users.assign_ceo')
  const create = useCreateUser()
  const update = useUpdateUser()
  const fetchImpact = useFetchUserImpact()
  const [serverError, setServerError] = useState<string | null>(null)
  const [roleConfirm, setRoleConfirm] = useState<RoleConfirm | null>(null)
  const isSelf = user !== undefined && me?.id === user.id

  const deptOptions = useMemo(
    () => [
      { value: '', label: t.noneOption },
      ...departmentOptions(flattenDepartments(departments)),
    ],
    [departments],
  )
  const jobOptions = [
    { value: '', label: t.noneOption },
    ...jobTitles.map((j) => ({ value: j.id, label: j.name })),
  ]
  const roleOptions = ROLES.filter((r) => r !== 'ceo' || canAssignCeo || user?.role === 'ceo').map(
    (r) => ({ value: r, label: messages.roles[r] }),
  )

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<UserFormInput, unknown, UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      email: user?.email ?? '',
      fullName: user?.fullName ?? '',
      role: user?.role ?? 'member',
      departmentId: user?.department?.id ?? '',
      jobTitleId: user?.jobTitle?.id ?? '',
    },
  })
  const guard = useDiscardGuard(isDirty, onClose)

  const save = async (values: UserFormValues, addSkills = false) => {
    setServerError(null)
    // Lỗi server hiện trong form, nên rời bước xác nhận (nếu đang ở đó) để người dùng thấy.
    setRoleConfirm(null)
    try {
      if (user) {
        await update.mutateAsync({
          id: user.id,
          fullName: values.fullName,
          role: values.role,
          departmentId: values.departmentId,
          jobTitleId: values.jobTitleId,
        })
        toast.show(t.updated)
      } else {
        const res = await create.mutateAsync(values)
        toast.show(res.emailSent ? t.created : t.createdNoEmail)
        if (addSkills && onCreatedAddSkills) {
          onCreatedAddSkills(res.user)
          return
        }
      }
      onClose()
    } catch (err) {
      if (!(err instanceof ApiError)) {
        setServerError(messages.errors.unknown)
        return
      }
      // Mã backend là USER_EMAIL_TAKEN (bản cũ so 'EMAIL_TAKEN' nên lỗi không hiện dưới ô email).
      if (err.code === 'USER_EMAIL_TAKEN' && !user) {
        setError('email', { message: t.emailTaken }, { shouldFocus: true })
        return
      }
      const field = fieldFor(err.code)
      if (field) setError(field, { message: err.message })
      else setServerError(err.message)
    }
  }

  /**
   * Đổi vai trò người khác là đổi quyền → hỏi lại, nhưng chỉ khi người đó còn ở dự án đang chạy
   * (nguyên tắc 16/12/2026). Không tải được số liệu thì vẫn hỏi (an toàn hơn lưu thẳng).
   */
  const onSubmit = handleSubmit(async (values) => {
    setServerError(null)
    if (user && !isSelf && values.role !== user.role) {
      const impact = await fetchImpact(user.id).catch(() => null)
      if (!impact || impact.memberProjectCount > 0 || openManagedProjects(impact).length > 0) {
        setRoleConfirm({ values, impact })
        return
      }
    }
    await save(values)
  })

  const closeOrBack = () => {
    if (roleConfirm) setRoleConfirm(null)
    else guard.requestClose()
  }

  return (
    <Dialog
      open
      // Ba nút khi tạo mới: rộng hơn để chữ trên nút không xuống dòng.
      size={!user && onCreatedAddSkills ? 'lg' : 'md'}
      onClose={closeOrBack}
      title={
        roleConfirm && user
          ? t.roleChangeTitle(
              user.fullName,
              messages.roles[user.role],
              messages.roles[roleConfirm.values.role],
            )
          : guard.asking
            ? messages.common.discardTitle
            : user
              ? t.editTitle
              : t.createTitle
      }
      description={
        roleConfirm && user ? (
          <RoleChangeDetails from={user.role} impact={roleConfirm.impact} />
        ) : guard.asking ? (
          messages.common.discardHint
        ) : undefined
      }
      body={
        <form
          id={formId}
          noValidate
          hidden={guard.asking || roleConfirm !== null}
          onSubmit={(e) => void onSubmit(e)}
          className="flex flex-col gap-3"
        >
          <FormAlert message={serverError} />
          {user ? (
            <Input label={t.email} value={user.email} disabled readOnly hint={t.emailReadonly} />
          ) : (
            <Input
              label={t.email}
              type="email"
              autoComplete="off"
              autoFocus
              error={errors.email?.message}
              {...register('email')}
            />
          )}
          <Input label={t.fullName} error={errors.fullName?.message} {...register('fullName')} />
          <Select
            label={t.role}
            options={roleOptions}
            disabled={isSelf}
            hint={isSelf ? t.selfRoleHint : undefined}
            error={errors.role?.message}
            {...register('role')}
          />
          <Select
            label={t.department}
            options={deptOptions}
            error={errors.departmentId?.message}
            {...register('departmentId')}
          />
          <Select
            label={t.jobTitle}
            options={jobOptions}
            error={errors.jobTitleId?.message}
            {...register('jobTitleId')}
          />
        </form>
      }
    >
      {roleConfirm && user ? (
        <>
          <Button
            variant="secondary"
            autoFocus
            onClick={() => {
              setRoleConfirm(null)
            }}
          >
            {t.roleChangeBack}
          </Button>
          <Button
            variant={isDemotion(user.role, roleConfirm.values.role) ? 'danger' : 'primary'}
            loading={update.isPending}
            onClick={() => void save(roleConfirm.values)}
          >
            {t.roleChangeConfirm}
          </Button>
        </>
      ) : guard.asking ? (
        <DiscardButtons onKeep={guard.keepEditing} onDiscard={guard.discard} />
      ) : (
        <>
          <Button variant="secondary" onClick={guard.requestClose}>
            {messages.common.cancel}
          </Button>
          {!user && onCreatedAddSkills && (
            <Button
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => void handleSubmit((values) => save(values, true))()}
            >
              {t.submitCreateSkills}
            </Button>
          )}
          <Button type="submit" form={formId} loading={isSubmitting}>
            {user ? t.submitEdit : t.submitCreate}
          </Button>
        </>
      )}
    </Dialog>
  )
}

/**
 * Thứ bậc quyền ghi để quyết định nút xác nhận có tô màu nguy hiểm không.
 * CEO chỉ xem nên ngang Member; Admin > Manager > Member/CEO.
 */
const ROLE_RANK: Record<Role, number> = { admin: 3, manager: 2, member: 1, ceo: 1 }

function isDemotion(from: Role, to: Role): boolean {
  return ROLE_RANK[to] < ROLE_RANK[from]
}

function RoleChangeDetails({ from, impact }: { from: Role; impact: UserImpact | null }) {
  if (!impact) return null
  const managed = from === 'manager' ? openManagedProjects(impact) : []
  return (
    <>
      {impact.memberProjectCount > 0 && (
        <span className="block">
          {t.roleChangeProjects(formatNumber(impact.memberProjectCount))}
        </span>
      )}
      <ManagedProjectsNotice projects={managed} action={t.roleChangeManagedAction} />
    </>
  )
}
