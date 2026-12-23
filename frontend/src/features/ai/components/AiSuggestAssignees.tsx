import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { formatMinutesAsHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { FormAlert } from '@/shared/ui'
import { useSuggestAssignees } from '../api/queries'
import type { AssigneeSuggestion } from '../model/types'
import { AiButton, AiChip, AiElapsed, AiLoading, AiSuggestionBlock } from './AiBlock'
import { aiErrorMessage } from '../model/errors'

const t = messages.ai
const ts = messages.ai.suggest

export interface AiSuggestAssigneesProps {
  taskId: string
  /** Giao việc thật — chỉ chạy khi Manager bấm Chấp nhận cho một người (AI không tự giao). */
  onAccept: (s: AssigneeSuggestion) => Promise<unknown>
}

/** CF-12: gợi ý 3 người nhận kèm lý do và tải việc hiện tại, ngay trong hộp chi tiết công việc. */
export function AiSuggestAssignees({ taskId, onAccept }: AiSuggestAssigneesProps) {
  const suggest = useSuggestAssignees(taskId)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const start = () => {
    setSaveError(null)
    suggest.mutate(undefined)
  }

  const dismiss = () => {
    setSaveError(null)
    suggest.reset()
  }

  const accept = async (s: AssigneeSuggestion) => {
    setSaving(true)
    setSaveError(null)
    try {
      await onAccept(s)
      suggest.reset()
    } catch (e) {
      setSaveError(aiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  if (suggest.isPending) return <AiLoading text={ts.loading} onStop={suggest.stop} />

  if (suggest.data) {
    const { items, elapsedMs } = suggest.data
    return (
      <AiSuggestionBlock label={ts.title}>
        <div className="flex items-center gap-2">
          <AiChip />
          <h3 className="text-base font-semibold text-ink">{ts.title}</h3>
        </div>
        <p className="text-sm text-ink-muted">{ts.basis}</p>
        <ul aria-label={ts.listLabel} className="flex flex-col gap-2">
          {items.map((s) => (
            <li
              key={s.userId}
              className="flex items-start gap-3 rounded-md border border-line bg-surface px-3 py-2"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-base font-semibold text-ink">{s.fullName}</span>
                <span className="text-sm text-ink">{s.reason}</span>
                <span className="num text-sm text-ink-muted">
                  {ts.workload(formatNumber(s.activeTasks), formatMinutesAsHours(s.weekMinutes))}
                </span>
              </div>
              <AiButton
                variant="primary"
                aria-label={ts.acceptFor(s.fullName)}
                disabled={saving}
                onClick={() => void accept(s)}
              >
                {t.accept}
              </AiButton>
            </li>
          ))}
        </ul>
        <AiElapsed ms={elapsedMs} />
        <p className="text-sm text-ink-muted">{t.previewNote}</p>
        <FormAlert message={saveError} />
        <div>
          <AiButton variant="ghost" onClick={dismiss} disabled={saving}>
            {t.dismiss}
          </AiButton>
        </div>
      </AiSuggestionBlock>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <AiButton onClick={start}>
          <Sparkles size={14} strokeWidth={2} aria-hidden className="text-ai-fg" />
          {ts.open}
        </AiButton>
      </div>
      <FormAlert message={aiErrorMessage(suggest.error)} />
    </div>
  )
}
