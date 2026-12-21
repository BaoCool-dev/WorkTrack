import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { ApiError } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'
import {
  Button,
  Dialog,
  DiscardButtons,
  FormAlert,
  Input,
  useDiscardGuard,
  useToast,
} from '@/shared/ui'
import { sprintFormSchema, type SprintFormInput, type SprintFormValues } from '../model/schemas'

const t = messages.projects.sprints

/** Tạo chu kỳ (CF-13). Theo mẫu ColumnFormDialog: lỗi server gắn đúng ô, hỏi lại khi bỏ dở (V5). */
export function SprintFormDialog({
  save,
  onClose,
}: {
  save: (v: SprintFormValues) => Promise<unknown>
  onClose: () => void
}) {
  const formId = useId()
  const goalId = useId()
  const toast = useToast()
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SprintFormInput, unknown, SprintFormValues>({
    resolver: zodResolver(sprintFormSchema),
    defaultValues: { name: '', goal: '', startDate: '', endDate: '' },
  })
  const guard = useDiscardGuard(isDirty, onClose)
  const goalError = errors.goal?.message

  const onSubmit = handleSubmit(async (v) => {
    setServerError(null)
    try {
      await save(v)
      toast.show(t.created)
      onClose()
    } catch (err) {
      if (!(err instanceof ApiError)) setServerError(messages.errors.unknown)
      else if (err.code === 'SPRINT_NAME_INVALID')
        setError('name', { message: err.message }, { shouldFocus: true })
      else if (err.code === 'SPRINT_GOAL_TOO_LONG') setError('goal', { message: err.message })
      else if (err.code === 'SPRINT_DATES_INVALID') setError('endDate', { message: err.message })
      else setServerError(err.message)
    }
  })

  return (
    <Dialog
      open
      onClose={guard.requestClose}
      title={guard.asking ? messages.common.discardTitle : t.createTitle}
      description={guard.asking ? messages.common.discardHint : undefined}
      body={
        <form
          id={formId}
          hidden={guard.asking}
          noValidate
          onSubmit={(e) => void onSubmit(e)}
          className="flex flex-col gap-3"
        >
          <FormAlert message={serverError} />
          <Input label={t.name} autoFocus error={errors.name?.message} {...register('name')} />
          <div className="flex flex-col gap-1">
            <label htmlFor={goalId} className="text-sm font-semibold text-ink-muted">
              {t.goal}
            </label>
            <textarea
              id={goalId}
              rows={3}
              aria-invalid={goalError ? true : false}
              aria-describedby={goalError ? `${goalId}-note` : undefined}
              className={cn(
                'rounded-md border bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-faint',
                'focus:ring-1 focus:outline-none',
                goalError
                  ? 'border-bad focus:border-bad focus:ring-bad'
                  : 'border-line-strong focus:border-accent focus:ring-accent',
              )}
              {...register('goal')}
            />
            {goalError && (
              <p id={`${goalId}-note`} className="text-sm text-bad">
                {goalError}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label={t.startDate}
              error={errors.startDate?.message}
              {...register('startDate')}
            />
            <Input
              type="date"
              label={t.endDate}
              error={errors.endDate?.message}
              {...register('endDate')}
            />
          </div>
        </form>
      }
    >
      {guard.asking ? (
        <DiscardButtons onKeep={guard.keepEditing} onDiscard={guard.discard} />
      ) : (
        <>
          <Button variant="secondary" onClick={guard.requestClose}>
            {messages.common.cancel}
          </Button>
          <Button type="submit" form={formId} loading={isSubmitting}>
            {t.save}
          </Button>
        </>
      )}
    </Dialog>
  )
}
