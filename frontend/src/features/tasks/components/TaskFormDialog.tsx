import { zodResolver } from '@hookform/resolvers/zod'
import { Fragment, useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useProject, useProjectMembers } from '@/features/projects'
import { ApiError } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatDate, formatHours } from '@/shared/lib/format'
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
  type SelectOption,
} from '@/shared/ui'
import { useFetchLatestTask, useProjectLabels, useSettings } from '../api/queries'
import { taskFormSchema, type TaskFormInput, type TaskFormOutput } from '../model/schemas'
import {
  fieldLabel,
  findConflict,
  mergeEdits,
  taskFieldValues,
  type TaskConflict,
} from '../model/taskConflict'
import { todayValue } from '../model/timeLogForm'
import { STORY_POINTS, type Task, type TaskInput } from '../model/types'
import { TaskConflictNotice } from './TaskConflictNotice'

const t = messages.tasks.form
const tl = messages.tasks.labels

type FieldName = keyof TaskFormInput

/** Mã lỗi server → ô cần gắn lỗi; mã khác hiện ở FormAlert. */
const FIELD_ERRORS: Record<string, FieldName> = {
  TASK_TITLE_INVALID: 'title',
  TASK_DESCRIPTION_INVALID: 'description',
  TASK_STORY_POINT_INVALID: 'storyPoint',
  TASK_STORY_POINT_LOCKED: 'storyPoint',
  TASK_TOO_MANY_LABELS: 'labelIds',
  LABEL_NOT_FOUND: 'labelIds',
  TASK_ASSIGNEE_INVALID: 'assigneeId',
  TASK_DUE_DATE_REASON_REQUIRED: 'dueDateReason',
  TASK_ASSIGNEE_LOCKED: 'assigneeId',
  TASK_DUE_DATE_LOCKED: 'dueDate',
}

export interface TaskFormDialogProps {
  projectId: string
  /** Có thì là sửa; không thì tạo mới. */
  task?: Task
  save: (body: TaskInput) => Promise<unknown>
  onClose: () => void
}

/** Tạo/sửa công việc cha (CF-06) — chỉ Manager phụ trách dự án (server kiểm lại). */
export function TaskFormDialog({ projectId, task, save, onClose }: TaskFormDialogProps) {
  const formId = useId()
  const descId = useId()
  const reasonId = useId()
  const labelsId = useId()
  const toast = useToast()
  const isEdit = task !== undefined
  // Bản đang được sửa = bản lúc mở form. Giữ riêng vì prop task đổi theo cache khi có sự kiện
  // realtime, còn các ô thì không: so với prop sẽ bỏ sót thay đổi của người khác (L1).
  const [base, setBase] = useState(task)
  const [conflict, setConflict] = useState<TaskConflict | null>(null)
  const [reloadedNote, setReloadedNote] = useState<string | null>(null)
  const fetchLatest = useFetchLatestTask()
  const [serverError, setServerError] = useState<string | null>(null)
  const members = useProjectMembers(projectId)
  // Nhãn khả dụng của dự án = nhãn chung + nhãn riêng của dự án này.
  const labels = useProjectLabels(projectId)
  const settings = useSettings()
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    reset,
    control,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<TaskFormInput, unknown, TaskFormOutput>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      ...taskFieldValues(task),
      dueDateReason: '',
    },
  })
  const guard = useDiscardGuard(isDirty, onClose)

  const onSubmit = handleSubmit(async (v) => {
    setServerError(null)
    // Gia hạn = có hạn cũ và hạn mới muộn hơn hoặc bỏ hạn (khớp domain.IsDeadlineExtension).
    // Chuỗi ngày dạng YYYY-MM-DD nên so sánh chuỗi đúng thứ tự thời gian. Server vẫn kiểm lại.
    const { dueDateReason, ...rest } = v
    const ext = isDeadlineExtension(base?.dueDate ?? null, v.dueDate)
    if (ext && dueDateReason === '') {
      setError('dueDateReason', { message: t.dueDateReasonRequired }, { shouldFocus: true })
      return
    }
    try {
      // PUT thay toàn bộ công việc và không nhận version: tải bản mới nhất, có người đổi thì hỏi.
      if (base) {
        const found = findConflict(base, await fetchLatest(base.id), getValues())
        if (found) {
          setConflict(found)
          return
        }
      }
      await save(ext ? { ...rest, dueDateReason } : rest)
      toast.show(isEdit ? t.updated : t.created)
      onClose()
    } catch (err) {
      if (!(err instanceof ApiError)) {
        setServerError(messages.errors.unknown)
        return
      }
      const field = FIELD_ERRORS[err.code]
      if (field) setError(field, { message: err.message }, { shouldFocus: true })
      else setServerError(err.message)
    }
  })

  const loadLatest = () => {
    if (!base || !conflict) return
    const { latest, alsoEdited } = conflict
    const mine = getValues()
    const { values, kept } = mergeEdits(base, latest, mine)
    // Mốc so sánh mới là bản vừa tải; phần người dùng tự nhập vẫn tính là chưa lưu.
    reset({ ...taskFieldValues(latest), dueDateReason: '' })
    reset({ ...values, dueDateReason: mine.dueDateReason }, { keepDefaultValues: true })
    const both = alsoEdited.filter((f) => kept.includes(f)).map(fieldLabel)
    setReloadedNote(both.length > 0 ? t.conflict.kept(both.join(', ')) : t.conflict.loaded)
    setBase(latest)
    setConflict(null)
  }

  // Người nhận: thành viên đang hoạt động (Manager/Member); giữ người đang nhận nếu đã rời dự án.
  const assigneeOptions: SelectOption[] = [{ value: '', label: t.noAssignee }]
  for (const m of members.data ?? []) {
    if (m.status === 'active' && (m.role === 'manager' || m.role === 'member'))
      assigneeOptions.push({ value: m.userId, label: m.fullName })
  }
  if (base?.assignee && !assigneeOptions.some((o) => o.value === base.assignee?.id))
    assigneeOptions.push({ value: base.assignee.id, label: base.assignee.name })

  const sp = useWatch({ control, name: 'storyPoint' })
  const newDue = useWatch({ control, name: 'dueDate' })
  const showReason = isDeadlineExtension(base?.dueDate ?? null, newDue === '' ? null : newDue)
  const perSp = settings.data?.storyPointHours
  let estimateHint: string | undefined
  if (perSp !== undefined)
    estimateHint =
      sp === ''
        ? t.estimateHintEmpty(formatHours(perSp))
        : t.estimateHint(formatHours(Number(sp) * perSp), formatHours(perSp))

  // Story Point sửa được ở mọi cột trước Done; việc đã hoàn thành thì khóa (server cũng chặn — CF-06).
  // Việc có thể đổi cột trong lúc form đang mở: khóa theo bản mới hơn giữa cache và bản đang sửa.
  const newest = task && base && task.version > base.version ? task : base
  const spLocked = newest?.column.statusGroup === 'done'
  if (spLocked) estimateHint = t.storyPointLocked
  // GV7/GV8: cùng lý do, người nhận và hạn chót cũng khóa khi Done (server trả 409 *_LOCKED).
  const doneLocked = spLocked

  // H2/H3: hạn bất thường chỉ cảnh báo, không chặn (Manager có thể nhập việc đã trễ để theo dõi;
  // dự án có thể gia hạn sau). Chỉ cảnh báo khi người dùng đổi hạn, không làm phiền với hạn cũ.
  const project = useProject(projectId)
  const dueChanged = newDue !== '' && newDue !== (base?.dueDate ?? '')
  const projectEnd = project.data?.endDate ?? null
  const today = todayValue()
  let dueWarning: string | undefined
  if (dueChanged && newDue < today) dueWarning = t.duePast(formatDate(today) ?? today)
  else if (dueChanged && projectEnd !== null && newDue > projectEnd)
    dueWarning = t.dueAfterProjectEnd(formatDate(projectEnd) ?? projectEnd)

  const selected = useWatch({ control, name: 'labelIds' })
  const toggleLabel = (id: string, on: boolean) => {
    setValue('labelIds', on ? [...selected, id] : selected.filter((x) => x !== id), {
      shouldValidate: true,
      // Để isDirty biết đã đổi nhãn → đóng form sẽ hỏi "Bỏ thay đổi chưa lưu?".
      shouldDirty: true,
    })
  }

  const descError = errors.description?.message
  const labelsError = errors.labelIds?.message
  let title: string = isEdit ? t.editTitle : t.createTitle
  let description: string | undefined = isEdit ? undefined : t.createHint
  if (guard.asking) {
    title = messages.common.discardTitle
    description = messages.common.discardHint
  } else if (conflict) {
    title = t.conflict.title
    description = t.conflict.hint
  }
  return (
    <Dialog
      open
      onClose={guard.requestClose}
      size="lg"
      title={title}
      description={description}
      body={
        <>
          {conflict && !guard.asking && <TaskConflictNotice conflict={conflict} />}
          <form
            id={formId}
            hidden={guard.asking || conflict !== null}
            noValidate
            onSubmit={(e) => void onSubmit(e)}
            className="flex flex-col gap-3"
          >
            <FormAlert message={serverError} />
            {reloadedNote && (
              <p
                role="status"
                className="rounded-md border border-line bg-subtle px-3 py-2 text-sm text-ink"
              >
                {reloadedNote}
              </p>
            )}
            <Input label={t.title} autoFocus error={errors.title?.message} {...register('title')} />
            <div className="flex flex-col gap-1">
              <label htmlFor={descId} className="text-sm font-semibold text-ink-muted">
                {t.description}
              </label>
              <textarea
                id={descId}
                rows={4}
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
            <div className="grid grid-cols-2 gap-3">
              <Select
                label={t.storyPoint}
                options={[
                  { value: '', label: t.noStoryPoint },
                  ...STORY_POINTS.map((n) => ({ value: String(n), label: String(n) })),
                ]}
                error={errors.storyPoint?.message}
                hint={estimateHint}
                disabled={spLocked}
                {...register('storyPoint')}
              />
              <Input
                type="date"
                label={t.dueDate}
                error={errors.dueDate?.message}
                hint={doneLocked ? t.dueDateLocked : dueWarning}
                readOnly={doneLocked}
                {...register('dueDate')}
              />
            </div>
            {showReason && (
              <div className="flex flex-col gap-1">
                <label htmlFor={reasonId} className="text-sm font-semibold text-ink-muted">
                  {t.dueDateReason}
                </label>
                <textarea
                  id={reasonId}
                  rows={2}
                  aria-invalid={errors.dueDateReason ? true : undefined}
                  aria-describedby={`${reasonId}-msg`}
                  className={cn(
                    'rounded-md border bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-faint focus:ring-1 focus:outline-none',
                    errors.dueDateReason
                      ? 'border-bad focus:border-bad focus:ring-bad'
                      : 'border-line-strong focus:border-accent focus:ring-accent',
                  )}
                  {...register('dueDateReason')}
                />
                <p
                  id={`${reasonId}-msg`}
                  className={cn('text-sm', errors.dueDateReason ? 'text-bad' : 'text-ink-faint')}
                >
                  {errors.dueDateReason?.message ?? t.dueDateReasonHint}
                </p>
              </div>
            )}
            <Select
              label={t.assignee}
              options={assigneeOptions}
              error={errors.assigneeId?.message}
              hint={
                doneLocked
                  ? t.assigneeLocked
                  : members.isPending
                    ? t.membersLoading
                    : members.isError
                      ? t.membersError
                      : undefined
              }
              disabled={doneLocked}
              {...register('assigneeId')}
            />
            <fieldset
              className="flex flex-col gap-1"
              aria-describedby={`${labelsId}-note`}
              aria-invalid={labelsError ? true : false}
            >
              <legend className="mb-1 text-sm font-semibold text-ink-muted">{t.labels}</legend>
              {labels.isPending ? (
                <p className="text-sm text-ink-faint">{t.labelsLoading}</p>
              ) : labels.isError ? (
                <p className="text-sm text-bad">{t.labelsError}</p>
              ) : labels.data.length === 0 ? (
                <p className="text-sm text-ink-faint">{t.noLabels}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {(
                    [
                      ['company', tl.groupCompany],
                      ['project', tl.groupProject],
                    ] as const
                  ).map(([scope, title]) => {
                    const items = labels.data.filter((l) => l.scope === scope)
                    if (items.length === 0) return null
                    return (
                      <div key={scope} role="group" aria-label={title}>
                        <p className="text-sm font-semibold text-ink-faint">{title}</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-2">
                          {items.map((l) => (
                            <label
                              key={l.id}
                              className="flex min-h-10 items-center gap-2 text-base text-ink"
                            >
                              <input
                                type="checkbox"
                                className="size-4 accent-accent"
                                checked={selected.includes(l.id)}
                                onChange={(e) => {
                                  toggleLabel(l.id, e.target.checked)
                                }}
                              />
                              {l.name}
                            </label>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
              <p
                id={`${labelsId}-note`}
                className={cn('text-sm', labelsError ? 'text-bad' : 'text-ink-faint')}
              >
                {labelsError ?? t.labelsHint}
              </p>
            </fieldset>
          </form>
        </>
      }
    >
      {guard.asking ? (
        <DiscardButtons onKeep={guard.keepEditing} onDiscard={guard.discard} />
      ) : conflict ? (
        // key riêng: không cho React đổi nút này thành nút Lưu (type=submit) ngay giữa lúc bấm.
        <Fragment key="conflict">
          <Button
            variant="secondary"
            onClick={() => {
              setConflict(null)
            }}
          >
            {t.conflict.back}
          </Button>
          <Button onClick={loadLatest}>{t.conflict.reload}</Button>
        </Fragment>
      ) : (
        <Fragment key="form">
          <Button variant="secondary" onClick={guard.requestClose}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" form={formId} loading={isSubmitting}>
            {isEdit ? t.save : t.create}
          </Button>
        </Fragment>
      )}
    </Dialog>
  )
}

/** Hạn mới muộn hơn hạn cũ, hoặc bỏ hạn đang có (ngày dạng YYYY-MM-DD). */
function isDeadlineExtension(old: string | null, next: string | null): boolean {
  if (old === null || old === '') return false
  return next === null || next === '' || next > old
}
