import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { ApiError } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'
import {
  Button,
  Dialog,
  DiscardButtons,
  FormAlert,
  Input,
  Select,
  useDiscardGuard,
  useToast,
} from '@/shared/ui'
import { projectFormSchema, type ProjectFormInput, type ProjectFormValues } from '../model/schemas'
import { isProjectClosed } from '../model/status'
import { PROJECT_STATUSES, type Project, type ProjectInput } from '../model/types'

const t = messages.projects

const NAME_ERRORS = new Set(['PROJECT_NAME_TAKEN', 'PROJECT_NAME_INVALID'])

export interface ProjectFormDialogProps {
  /** Có thì là sửa; không thì tạo mới. */
  project?: Project
  save: (body: ProjectInput) => Promise<unknown>
  onClose: () => void
}

/** Tạo/sửa dự án (CF-03). Tạo mới luôn ở trạng thái "Mới tạo" nên không hiện ô trạng thái. */
export function ProjectFormDialog({ project, save, onClose }: ProjectFormDialogProps) {
  const formId = useId()
  const descId = useId()
  const toast = useToast()
  const isEdit = project !== undefined
  const [serverError, setServerError] = useState<string | null>(null)
  // H5: dự án đã đóng chỉ được đổi trạng thái để mở lại; backend giữ nguyên các trường khác.
  const wasClosed = isEdit && isProjectClosed(project.status)
  // H4/H7: giá trị đang chờ người dùng xác nhận đóng / mở lại dự án (null = đang ở form).
  const [confirming, setConfirming] = useState<ProjectFormValues | null>(null)
  const [confirmPending, setConfirmPending] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProjectFormInput, unknown, ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: {
      name: project?.name ?? '',
      description: project?.description ?? '',
      status: project?.status ?? 'new',
      startDate: project?.startDate ?? '',
      endDate: project?.endDate ?? '',
    },
  })
  // Đóng khi đã sửa → hỏi "Bỏ thay đổi chưa lưu?" (nguyên tắc 5).
  const guard = useDiscardGuard(isDirty, onClose)

  const status = useWatch({ control, name: 'status' })
  // Đã đóng mà vẫn chọn trạng thái đóng → backend chặn; khóa nút Lưu, lý do ở ghi chú trên form.
  const saveLocked = wasClosed && isProjectClosed(status)
  const closedNoteId = `${formId}-closed`

  const onSubmit = handleSubmit(async (v) => {
    // Đổi giữa nhóm mở và nhóm đóng là đổi cấu hình dùng chung (nguyên tắc 4) → hỏi lại trước khi lưu.
    if (isEdit && isProjectClosed(v.status) !== wasClosed) {
      setConfirming(v)
      return
    }
    await persist(v)
  })

  const confirmSave = async () => {
    if (!confirming) return
    setConfirmPending(true)
    await persist(confirming)
    setConfirmPending(false)
  }

  async function persist(v: ProjectFormValues) {
    setServerError(null)
    const body: ProjectInput = {
      name: v.name,
      description: v.description,
      startDate: v.startDate,
      endDate: v.endDate,
      ...(isEdit ? { status: v.status } : {}),
    }
    try {
      await save(body)
      toast.show(isEdit ? t.form.updated : t.form.created)
      onClose()
    } catch (err) {
      // Lỗi lúc đang ở bước xác nhận → quay về form để thấy lỗi nằm dưới đúng ô.
      setConfirming(null)
      if (!(err instanceof ApiError)) setServerError(messages.errors.unknown)
      else if (NAME_ERRORS.has(err.code))
        setError('name', { message: err.message }, { shouldFocus: true })
      else if (err.code === 'PROJECT_DATES_INVALID') setError('endDate', { message: err.message })
      else if (err.code === 'PROJECT_DESCRIPTION_INVALID')
        setError('description', { message: err.message })
      else setServerError(err.message)
    }
  }

  const descError = errors.description?.message
  const nextLabel = confirming ? t.status[confirming.status] : ''
  const closing = confirming !== null && isProjectClosed(confirming.status)
  // Dự án đã đóng: chỉ cho chọn trạng thái hiện tại hoặc một trạng thái mở (backend chặn đóng → đóng).
  const statusOptions = PROJECT_STATUSES.filter(
    (s) => !wasClosed || s === project.status || !isProjectClosed(s),
  )
  return (
    <Dialog
      open
      onClose={guard.requestClose}
      size="lg"
      title={
        guard.asking
          ? messages.common.discardTitle
          : confirming
            ? closing
              ? t.form.confirmCloseTitle(nextLabel)
              : t.form.confirmReopenTitle(nextLabel)
            : isEdit
              ? t.form.editTitle
              : t.form.createTitle
      }
      description={
        guard.asking
          ? messages.common.discardHint
          : confirming
            ? closing
              ? t.form.confirmCloseHint
              : t.form.confirmReopenHint
            : isEdit
              ? undefined
              : t.form.createHint
      }
      body={
        // Form giữ trong DOM (ẩn) khi đang hỏi, để "Tiếp tục sửa" còn nguyên dữ liệu.
        <form
          id={formId}
          hidden={guard.asking || confirming !== null}
          noValidate
          onSubmit={(e) => void onSubmit(e)}
          className="flex flex-col gap-3"
        >
          <FormAlert message={serverError} />
          {wasClosed && (
            // Backend (domain.CheckStatusUpdate) chỉ cho dự án đã đóng đổi sang trạng thái mở,
            // mọi trường khác phải giữ nguyên — nên các ô chỉ đọc, báo trước lý do.
            <p
              id={closedNoteId}
              className="rounded-md border border-line bg-subtle px-3 py-2 text-sm text-ink-muted"
            >
              {t.form.closedOnlyStatus(t.status[project.status])}
            </p>
          )}
          <Input
            label={t.form.name}
            autoFocus
            readOnly={wasClosed}
            error={errors.name?.message}
            {...register('name')}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={descId} className="text-sm font-semibold text-ink-muted">
              {t.form.description}
            </label>
            <textarea
              id={descId}
              rows={4}
              readOnly={wasClosed}
              aria-invalid={descError ? true : false}
              aria-describedby={descError ? `${descId}-note` : undefined}
              className={cn(
                'rounded-md border bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-faint',
                'focus:ring-1 focus:outline-none',
                descError
                  ? 'border-bad focus:border-bad focus:ring-bad'
                  : 'border-line-strong focus:border-accent focus:ring-accent',
              )}
              {...register('description')}
            />
            {descError && (
              <p id={`${descId}-note`} className="text-sm text-bad">
                {descError}
              </p>
            )}
          </div>
          {isEdit && (
            <Select
              label={t.form.status}
              options={statusOptions.map((s) => ({ value: s, label: t.status[s] }))}
              error={errors.status?.message}
              {...register('status')}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label={t.form.startDate}
              readOnly={wasClosed}
              error={errors.startDate?.message}
              {...register('startDate')}
            />
            <Input
              type="date"
              label={t.form.endDate}
              readOnly={wasClosed}
              error={errors.endDate?.message}
              {...register('endDate')}
            />
          </div>
        </form>
      }
    >
      {guard.asking ? (
        <DiscardButtons onKeep={guard.keepEditing} onDiscard={guard.discard} />
      ) : confirming ? (
        // Bước hỏi lại khi đóng/mở lại dự án (nguyên tắc 4: đổi cấu hình dùng chung).
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setConfirming(null)
            }}
          >
            {t.form.backToForm}
          </Button>
          <Button
            variant={closing ? 'bad' : 'primary'}
            loading={confirmPending}
            onClick={() => void confirmSave()}
          >
            {closing ? t.form.confirmClose(nextLabel) : t.form.confirmReopen}
          </Button>
        </>
      ) : (
        <>
          <Button variant="secondary" onClick={guard.requestClose}>
            {messages.common.cancel}
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={isSubmitting}
            disabled={saveLocked}
            aria-describedby={wasClosed ? closedNoteId : undefined}
          >
            {isEdit ? t.form.save : t.form.create}
          </Button>
        </>
      )}
    </Dialog>
  )
}
