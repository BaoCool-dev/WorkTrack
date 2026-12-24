import { Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { cn } from '@/shared/lib/cn'
import { formatHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { useAuth } from '@/features/auth'
import {
  Button,
  Dialog,
  FormAlert,
  GuideButton,
  GuidePanel,
  Select,
  useGuide,
  useToast,
} from '@/shared/ui'
import { useDecompose } from '../api/queries'
import {
  AI_DESCRIPTION_MAX,
  AI_STORY_POINTS,
  AI_TITLE_MAX,
  REQUIREMENT_MAX,
  REQUIREMENT_MIN,
  type DecomposeItem,
} from '../model/types'
import { AiButton, AiChip, AiElapsed, AiLoading, AiSuggestionBlock } from './AiBlock'
import { aiErrorMessage } from '../model/errors'

const t = messages.ai
const td = messages.ai.decompose
const SP_OPTIONS = AI_STORY_POINTS.map((sp) => ({ value: String(sp), label: String(sp) }))

/** aiStoryPoint: mức AI đề xuất, giữ lại để biết người dùng đã tự đổi hay chưa. */
type PreviewItem = DecomposeItem & { aiStoryPoint: number }

export interface AiDecomposeDialogProps {
  projectId: string
  /** Số giờ của 1 Story Point theo cấu hình; chưa có thì không hiện giờ quy đổi. */
  storyPointHours?: number
  /** Tạo một công việc cha thật — chỉ gọi khi người dùng bấm Chấp nhận (R: AI chỉ là bản xem trước). */
  onCreate: (item: DecomposeItem) => Promise<unknown>
  onClose: () => void
}

function validateRequirement(text: string): string | null {
  const n = text.trim().length
  if (n < REQUIREMENT_MIN) return td.tooShort
  if (n > REQUIREMENT_MAX) return td.tooLong
  return null
}

/** CF-12: Manager mô tả yêu cầu → AI đề xuất công việc cha + Story Point → duyệt/sửa → tạo. */
export function AiDecomposeDialog({
  projectId,
  storyPointHours,
  onCreate,
  onClose,
}: AiDecomposeDialogProps) {
  const inputId = useId()
  const noteId = useId()
  const toast = useToast()
  const decompose = useDecompose(projectId)
  const [requirement, setRequirement] = useState('')
  const [inputError, setInputError] = useState<string | null>(null)
  // Bản nháp người dùng đang duyệt; null = chưa có kết quả (đang nhập hoặc đang chờ AI).
  const [items, setItems] = useState<PreviewItem[] | null>(null)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Ô đang có chữ mà bấm "Dùng ví dụ mẫu" → hỏi trước, không tự ghi đè.
  const [askReplace, setAskReplace] = useState(false)
  const { user } = useAuth()
  const guide = useGuide('ai-decompose', user?.id ?? '')

  const fillSample = () => {
    setRequirement(td.sample)
    setInputError(null)
    setAskReplace(false)
  }
  const pickSample = () => {
    if (requirement.trim() === '') fillSample()
    else setAskReplace(true)
  }

  const submit = () => {
    const err = validateRequirement(requirement)
    setInputError(err)
    if (err) return
    decompose.mutate(requirement.trim(), {
      onSuccess: (r) => {
        setItems(r.items.map((it) => ({ ...it, aiStoryPoint: it.storyPoint })))
        setElapsedMs(r.elapsedMs)
        setEditing(false)
        setSaveError(null)
      },
    })
  }

  // Bỏ qua: quay về ô nhập, giữ nguyên yêu cầu để người dùng chỉnh rồi thử lại.
  const dismiss = () => {
    setItems(null)
    setEditing(false)
    setSaveError(null)
    decompose.reset()
  }

  const updateItem = (index: number, patch: Partial<DecomposeItem>) => {
    setItems((prev) => prev?.map((it, i) => (i === index ? { ...it, ...patch } : it)) ?? prev)
  }

  const removeItem = (index: number) => {
    setItems((prev) => prev?.filter((_, i) => i !== index) ?? prev)
  }

  // Tạo lần lượt (không song song) để lỗi giữa chừng biết chính xác việc nào đã tạo;
  // việc đã tạo rời khỏi bản xem trước, việc còn lại giữ nguyên để thử lại — không tạo trùng.
  const accept = async () => {
    if (!items || items.length === 0) return
    if (items.some((it) => it.title.trim() === '')) {
      setSaveError(td.titleRequired)
      return
    }
    setSaving(true)
    setSaveError(null)
    const total = items.length
    let done = 0
    try {
      for (const item of items) {
        await onCreate({ ...item, title: item.title.trim() })
        done++
      }
      toast.show(td.created(formatNumber(total)))
      onClose()
    } catch (e) {
      setItems(items.slice(done))
      setSaveError(
        done > 0
          ? `${td.partial(formatNumber(done), formatNumber(total))} ${aiErrorMessage(e) ?? ''}`
          : aiErrorMessage(e),
      )
    } finally {
      setSaving(false)
    }
  }

  const requestError = aiErrorMessage(decompose.error)
  const count = requirement.trim().length

  let body
  if (decompose.isPending) {
    body = <AiLoading text={td.loading} onStop={decompose.stop} />
  } else if (items) {
    body = (
      <AiSuggestionBlock label={td.previewTitle(formatNumber(items.length))}>
        <div className="flex items-center gap-2">
          <AiChip />
          <h3 className="text-base font-semibold text-ink">
            {td.previewTitle(formatNumber(items.length))}
          </h3>
        </div>
        {items.length > 0 && <p className="text-sm text-ink-muted">{td.reviewNote}</p>}
        {items.length === 0 ? (
          <p className="text-sm text-ink-muted">{td.empty}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {items.map((item, i) => (
              <PreviewRow
                // Danh sách chỉ thêm/bớt bằng thao tác của người dùng; index đủ ổn định.
                key={i}
                index={i}
                item={item}
                editing={editing}
                storyPointHours={storyPointHours}
                onChange={(patch) => {
                  updateItem(i, patch)
                }}
                onRemove={() => {
                  removeItem(i)
                }}
              />
            ))}
          </ol>
        )}
        <AiElapsed ms={elapsedMs} />
        <p className="text-sm text-ink-muted">{t.previewNote}</p>
        {/* Dính ở đáy phần cuộn: danh sách dài hay đang mở hướng dẫn vẫn thấy nút Chấp nhận (L8). */}
        <div
          data-sticky-actions
          className="sticky -bottom-px z-10 -mx-3 -mb-3 flex flex-col gap-2 rounded-b-md border-t border-ai-border bg-ai-bg p-3"
        >
          <FormAlert message={saveError} />
          <div className="flex gap-2">
            <AiButton
              variant="primary"
              onClick={() => void accept()}
              disabled={saving || items.length === 0}
            >
              {t.accept}
            </AiButton>
            <AiButton
              onClick={() => {
                setEditing((v) => !v)
              }}
              disabled={saving}
              aria-pressed={editing}
            >
              {t.edit}
            </AiButton>
            <AiButton variant="ghost" onClick={dismiss} disabled={saving}>
              {t.dismiss}
            </AiButton>
          </div>
        </div>
      </AiSuggestionBlock>
    )
  } else {
    body = (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={inputId} className="text-sm font-semibold text-ink-muted">
              {td.requirement}
            </label>
            <AiButton variant="ghost" onClick={pickSample}>
              {td.useSample}
            </AiButton>
          </div>
          {askReplace && (
            <div
              role="group"
              aria-label={td.replaceAsk}
              className="flex items-center gap-2 rounded-md border border-line bg-subtle px-3 py-2 text-sm text-ink"
            >
              <span className="flex-1">{td.replaceAsk}</span>
              <AiButton variant="primary" onClick={fillSample}>
                {td.replace}
              </AiButton>
              <AiButton
                onClick={() => {
                  setAskReplace(false)
                }}
              >
                {td.keep}
              </AiButton>
            </div>
          )}
          <textarea
            id={inputId}
            rows={6}
            value={requirement}
            placeholder={td.placeholder}
            aria-invalid={inputError ? true : false}
            aria-describedby={noteId}
            onChange={(e) => {
              setRequirement(e.target.value)
              if (inputError) setInputError(null)
            }}
            className={cn(
              'rounded-md border bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-faint focus:ring-1 focus:outline-none',
              inputError
                ? 'border-bad focus:border-bad focus:ring-bad'
                : 'border-line-strong focus:border-accent focus:ring-accent',
            )}
          />
          <div id={noteId} className="flex justify-between text-sm">
            <span className="text-bad">{inputError}</span>
            <span className={count > REQUIREMENT_MAX ? 'num text-bad' : 'num text-ink-muted'}>
              {td.counter(formatNumber(count), formatNumber(REQUIREMENT_MAX))}
            </span>
          </div>
        </div>
        <FormAlert message={requestError} />
      </div>
    )
  }

  const showSubmit = !decompose.isPending && !items
  return (
    <Dialog
      open
      onClose={saving ? () => {} : onClose}
      title={td.title}
      description={td.description}
      size="lg"
      scrollBody
      body={
        <div className="flex flex-col gap-3">
          {guide.open && (
            <GuidePanel
              id={guide.panelId}
              title={td.guide.title}
              steps={td.guide.steps}
              note={td.guide.note}
              onDismiss={guide.dismiss}
            />
          )}
          {body}
        </div>
      }
    >
      <GuideButton
        open={guide.open}
        panelId={guide.panelId}
        onToggle={guide.toggle}
        className="mr-auto"
      />
      <Button variant="secondary" onClick={onClose} disabled={saving}>
        {messages.common.close}
      </Button>
      {showSubmit && <Button onClick={submit}>{td.submit}</Button>}
    </Dialog>
  )
}

interface PreviewRowProps {
  index: number
  item: PreviewItem
  editing: boolean
  storyPointHours?: number
  onChange: (patch: Partial<DecomposeItem>) => void
  onRemove: () => void
}

/** Giờ quy đổi của mức đang chọn và lý do AI đưa ra; không có gì để nói thì không chiếm dòng. */
function StoryPointNote({
  item,
  storyPointHours,
}: Pick<PreviewRowProps, 'item' | 'storyPointHours'>) {
  const { storyPoint, aiStoryPoint, storyPointReason } = item
  if (storyPointHours === undefined && !storyPointReason) return null
  return (
    <p className="text-sm wrap-anywhere text-ink-muted">
      {storyPointHours !== undefined && (
        <span className="num">{td.estimate(formatHours(storyPoint * storyPointHours))}</span>
      )}{' '}
      {storyPointReason && (
        <span>
          {storyPoint === aiStoryPoint
            ? td.reason(storyPointReason)
            : td.reasonOriginal(formatNumber(aiStoryPoint), storyPointReason)}
        </span>
      )}
    </p>
  )
}

function PreviewRow({
  index,
  item,
  editing,
  storyPointHours,
  onChange,
  onRemove,
}: PreviewRowProps) {
  const n = formatNumber(index + 1)
  // useId: id duy nhất kể cả khi có hai hộp thoại cùng hiển thị dòng số n.
  const baseId = useId()
  if (!editing) {
    return (
      <li className="flex items-start gap-3 rounded-md border border-line bg-surface px-3 py-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-base font-semibold text-ink">{item.title}</span>
          {item.description && <span className="text-sm text-ink">{item.description}</span>}
          <StoryPointNote item={item} storyPointHours={storyPointHours} />
        </div>
        <span className="shrink-0 num rounded-sm bg-subtle px-1.5 py-0.5 text-sm font-semibold text-ink-muted">
          {item.storyPoint} SP
        </span>
      </li>
    )
  }
  return (
    <li className="flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label className="sr-only" htmlFor={`${baseId}-title`}>
          {td.itemTitle(n)}
        </label>
        <input
          id={`${baseId}-title`}
          value={item.title}
          maxLength={AI_TITLE_MAX}
          onChange={(e) => {
            onChange({ title: e.target.value })
          }}
          className="h-10 rounded-md border border-line-strong bg-surface px-3 text-base text-ink focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
        />
        {/* Mô tả cũng được gửi khi Chấp nhận nên phải sửa được, không gửi ngầm. */}
        <label className="sr-only" htmlFor={`${baseId}-desc`}>
          {td.itemDescription(n)}
        </label>
        <textarea
          id={`${baseId}-desc`}
          value={item.description}
          rows={2}
          maxLength={AI_DESCRIPTION_MAX}
          onChange={(e) => {
            onChange({ description: e.target.value })
          }}
          className="rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
        />
        <StoryPointNote item={item} storyPointHours={storyPointHours} />
      </div>
      <div className="w-20">
        <Select
          label={td.itemStoryPoint(n)}
          hideLabel
          options={SP_OPTIONS}
          value={String(item.storyPoint)}
          onChange={(e) => {
            onChange({ storyPoint: Number(e.target.value) })
          }}
        />
      </div>
      <AiButton
        variant="ghost"
        className="h-10"
        aria-label={td.removeItem(item.title)}
        onClick={onRemove}
      >
        <Trash2 size={14} strokeWidth={2} aria-hidden />
      </AiButton>
    </li>
  )
}
