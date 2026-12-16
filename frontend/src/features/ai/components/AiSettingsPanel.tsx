import { zodResolver } from '@hookform/resolvers/zod'
import { CircleCheck, Info, PowerOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ApiError } from '@/shared/api/http'
import { formatTimestampDate } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import {
  Button,
  Dialog,
  ErrorState,
  FormAlert,
  Input,
  Select,
  Skeleton,
  Switch,
  useToast,
} from '@/shared/ui'
import { useAiSettings, useUpdateAiSettings } from '../api/queries'
import {
  aiSettingsFormSchema,
  type AiSettingsFormInput,
  type AiSettingsFormOutput,
} from '../model/schemas'
import { AI_TIMEOUT_MAX, AI_TIMEOUT_MIN, type AiSettings } from '../model/types'

const t = messages.ai.settings

/** Trang Cấu hình → Trợ lý AI (CF-12, UC16): bật/tắt, mô hình, thời gian chờ. */
export function AiSettingsPanel() {
  const query = useAiSettings()
  if (query.isPending)
    return (
      <div className="flex max-w-md flex-col gap-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    )
  if (query.isError)
    return (
      <ErrorState
        title={t.loadError}
        errorRef={query.error instanceof ApiError ? query.error.code : undefined}
        onRetry={() => void query.refetch()}
      />
    )
  return <AiSettingsForm settings={query.data} />
}

const toForm = (s: AiSettings): AiSettingsFormInput => ({
  enabled: s.enabled,
  model: s.model,
  timeoutSeconds: String(s.timeoutSeconds),
})

function AiSettingsForm({ settings }: { settings: AiSettings }) {
  const update = useUpdateAiSettings()
  const toast = useToast()
  const [serverError, setServerError] = useState<string | null>(null)
  /** Giá trị đang chờ xác nhận tắt AI; null = không hỏi. */
  const [pendingDisable, setPendingDisable] = useState<AiSettingsFormOutput | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AiSettingsFormInput, unknown, AiSettingsFormOutput>({
    resolver: zodResolver(aiSettingsFormSchema),
    defaultValues: toForm(settings),
  })

  const save = async (v: AiSettingsFormOutput) => {
    setServerError(null)
    setPendingDisable(null)
    try {
      reset(toForm(await update.mutateAsync(v)))
      toast.show(t.saved)
    } catch (err) {
      if (!(err instanceof ApiError)) setServerError(messages.errors.unknown)
      else if (err.code === 'AI_MODEL_INVALID')
        setError('model', { message: err.message }, { shouldFocus: true })
      else if (err.code === 'AI_TIMEOUT_INVALID')
        setError('timeoutSeconds', { message: err.message }, { shouldFocus: true })
      else setServerError(err.message)
    }
  }

  // Tắt AI là đổi cấu hình dùng chung cho cả công ty → hỏi lại (nguyên tắc 16/12/2026).
  // Đổi mô hình/thời gian chờ không làm mất chức năng của ai nên lưu thẳng.
  const onSubmit = handleSubmit(async (v) => {
    if (settings.enabled && !v.enabled) {
      setPendingDisable(v)
      return
    }
    await save(v)
  })

  return (
    <>
      {pendingDisable && (
        <Dialog
          open
          onClose={() => {
            setPendingDisable(null)
          }}
          title={t.disableTitle}
          description={t.disableHint}
          icon={<PowerOff size={16} strokeWidth={2} aria-hidden className="text-bad" />}
        >
          <Button
            variant="secondary"
            onClick={() => {
              setPendingDisable(null)
            }}
          >
            {messages.common.cancel}
          </Button>
          <Button
            variant="danger"
            loading={update.isPending}
            onClick={() => void save(pendingDisable)}
          >
            {t.disableConfirm}
          </Button>
        </Dialog>
      )}
      <form
        aria-label={t.form}
        noValidate
        onSubmit={(e) => void onSubmit(e)}
        className="flex max-w-md flex-col gap-4"
      >
        <p className="text-base text-ink-muted">{t.intro}</p>
        <FormAlert message={serverError} />
        <Switch label={t.enabled} hint={t.enabledHint} {...register('enabled')} />
        <Select
          label={t.model}
          options={settings.models.map((m) => ({ value: m, label: m }))}
          error={errors.model?.message}
          {...register('model')}
        />
        <Input
          type="number"
          inputMode="numeric"
          min={AI_TIMEOUT_MIN}
          max={AI_TIMEOUT_MAX}
          step={1}
          label={t.timeout}
          hint={t.timeoutHint}
          error={errors.timeoutSeconds?.message}
          {...register('timeoutSeconds')}
        />
        <KeyStatus configured={settings.apiKeyConfigured} />
        <p className="num text-sm text-ink-faint">
          {t.updatedAt(formatTimestampDate(settings.updatedAt))}
        </p>
        <div>
          <Button type="submit" loading={isSubmitting}>
            {t.save}
          </Button>
        </div>
      </form>
    </>
  )
}

/** Chỉ đọc: key nằm trong biến môi trường của server, không hiện và không sửa ở đây. */
function KeyStatus({ configured }: { configured: boolean }) {
  const Icon = configured ? CircleCheck : Info
  return (
    <p className="flex items-center gap-2 text-base text-ink">
      <Icon
        size={16}
        strokeWidth={2}
        aria-hidden
        className={configured ? 'shrink-0 text-ok' : 'shrink-0 text-warn'}
      />
      {configured ? t.keyConfigured : t.keyMissing}
    </p>
  )
}
