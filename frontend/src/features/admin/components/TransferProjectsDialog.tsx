import { ArrowRightLeft, Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { projectStatusTone } from '@/features/projects'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { Badge, Button, Dialog, ErrorState, FormAlert, Select, Skeleton } from '@/shared/ui'
import { useTransferManager, useUserImpact, useUsers } from '../api/queries'
import { emptyFilters, type AdminUser, type ManagedProject } from '../model/types'

const t = messages.admin.transfer

/** Mức tối đa API cho phép; đủ cho số Quản lý của một SME. */
const RECIPIENT_LIMIT = 100

/** Đổi mã lỗi nghiệp vụ sang câu tiếng Việt; mã khác dùng câu server trả về. */
function transferErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return messages.errors.unknown
  return t.errors[err.code] ?? err.message
}

interface TransferredProject extends ManagedProject {
  toName: string
}

/**
 * Chuyển từng dự án một người đang phụ trách (cả dự án đã đóng) cho Manager khác (CF-02, CF-03).
 * Dự án đã chuyển không còn trong số liệu tải lại nên được giữ riêng để vẫn hiện "Đã chuyển cho…".
 */
export function TransferProjectsDialog({
  user,
  onClose,
}: {
  user: AdminUser
  onClose: () => void
}) {
  const impact = useUserImpact(user.id, true)
  const managers = useUsers({
    ...emptyFilters,
    role: 'manager',
    status: 'active',
    page: 1,
    pageSize: RECIPIENT_LIMIT,
  })
  const [transferred, setTransferred] = useState<TransferredProject[]>([])

  let body
  if (impact.isError && !impact.data)
    body = (
      <ErrorState
        title={t.loadError}
        errorRef={impact.error instanceof ApiError ? impact.error.code : undefined}
        onRetry={() => void impact.refetch()}
      />
    )
  else if (managers.isError && !managers.data)
    body = (
      <ErrorState
        title={t.recipientsError}
        errorRef={managers.error instanceof ApiError ? managers.error.code : undefined}
        onRetry={() => void managers.refetch()}
      />
    )
  else if (!impact.data || !managers.data)
    body = (
      <div role="status" aria-label={t.loading} className="flex flex-col gap-2">
        <Skeleton className="h-11" />
        <Skeleton className="h-11 bg-subtle" />
      </div>
    )
  else {
    const doneIds = new Set(transferred.map((p) => p.id))
    const remaining = impact.data.managedProjects.filter((p) => !doneIds.has(p.id))
    // Xếp lại theo tên để dòng vừa chuyển đứng yên tại chỗ.
    const rows: (ManagedProject & { toName?: string })[] = [...remaining, ...transferred].sort(
      (a, b) => a.name.localeCompare(b.name, 'vi') || a.id.localeCompare(b.id),
    )
    const recipients = managers.data.items.filter((m) => m.id !== user.id)
    body =
      rows.length === 0 ? (
        <p className="text-base text-ink-muted">{t.empty}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {remaining.length > 0 && recipients.length === 0 && (
            <p className="text-sm text-warn">{t.noRecipients}</p>
          )}
          {/* Chỉ danh sách cuộn để nút "Đóng" luôn hiện. relative: giữ nhãn sr-only trong vùng cuộn;
              -mx-1 px-1: chừa chỗ cho viền focus của ô chọn không bị cắt. */}
          <ul
            aria-label={t.listLabel}
            className="relative -mx-1 flex max-h-96 flex-col divide-y divide-line overflow-y-auto px-1"
          >
            {rows.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-ink">{p.name}</span>
                  <Badge tone={projectStatusTone[p.status]}>
                    {messages.projects.status[p.status]}
                  </Badge>
                </div>
                {p.toName === undefined ? (
                  <TransferRow
                    project={p}
                    from={user}
                    recipients={recipients}
                    onDone={(toName) => {
                      setTransferred((prev) => [...prev, { ...p, toName }])
                    }}
                  />
                ) : (
                  <p role="status" className="flex items-center gap-1 text-sm text-ok">
                    <Check size={14} strokeWidth={2} aria-hidden />
                    {t.done(p.toName)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={t.title(user.fullName)}
      description={t.hint}
      icon={
        <ArrowRightLeft size={16} strokeWidth={2} aria-hidden className="shrink-0 text-ink-muted" />
      }
      body={body}
    >
      <Button variant="secondary" onClick={onClose}>
        {messages.common.close}
      </Button>
    </Dialog>
  )
}

/** Một dự án: chọn người nhận → "Chuyển" → hỏi lại ngay tại dòng rồi mới gọi API. */
function TransferRow({
  project,
  from,
  recipients,
  onDone,
}: {
  project: ManagedProject
  from: AdminUser
  recipients: AdminUser[]
  onDone: (toName: string) => void
}) {
  const transfer = useTransferManager(from.id)
  const [managerId, setManagerId] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmRef = useRef<HTMLDivElement>(null)
  const to = recipients.find((m) => m.id === managerId)

  // Nút "Chuyển" biến mất khi hỏi lại → đưa focus vào câu hỏi để bàn phím không bị lạc.
  useEffect(() => {
    if (confirming) confirmRef.current?.focus()
  }, [confirming])

  const submit = async (target: AdminUser) => {
    setError(null)
    try {
      await transfer.mutateAsync({ projectId: project.id, managerId: target.id })
      onDone(target.fullName)
    } catch (err) {
      setError(transferErrorMessage(err))
      setConfirming(false)
    }
  }

  if (confirming && to) {
    const question = t.confirm(project.name, to.fullName, from.fullName)
    return (
      <div
        ref={confirmRef}
        role="group"
        aria-label={question}
        tabIndex={-1}
        className="flex flex-col gap-2 rounded-md border border-line bg-subtle p-3 focus:outline-none"
      >
        <p className="text-sm text-ink">{question}</p>
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={transfer.isPending}
            onClick={() => {
              setConfirming(false)
            }}
          >
            {messages.common.cancel}
          </Button>
          <Button loading={transfer.isPending} onClick={() => void submit(to)}>
            {t.confirmSubmit}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Select
            label={t.recipientLabel(project.name)}
            hideLabel
            value={managerId}
            disabled={recipients.length === 0}
            options={[
              { value: '', label: t.choose },
              ...recipients.map((m) => ({ value: m.id, label: `${m.fullName} (${m.email})` })),
            ]}
            onChange={(e) => {
              setManagerId(e.target.value)
              setError(null)
            }}
          />
        </div>
        <Button
          variant="secondary"
          aria-label={t.submitLabel(project.name)}
          disabled={!to}
          onClick={() => {
            setError(null)
            setConfirming(true)
          }}
        >
          {t.submit}
        </Button>
      </div>
      <FormAlert message={error} />
    </>
  )
}
