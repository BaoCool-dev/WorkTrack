import { messages } from '@/shared/lib/messages'
import { Button, Input } from '@/shared/ui'
import type { ReportPeriod } from '../model/types'

const t = messages.reports.period

interface Props {
  period: ReportPeriod
  onChange: (p: ReportPeriod) => void
  /** Sai ở giao diện hoặc server trả PERIOD_INVALID — cùng một câu, đặt dưới ô "Đến ngày". */
  invalid: boolean
}

export function PeriodFilter({ period, onChange, invalid }: Props) {
  const empty = period.from === '' && period.to === ''
  return (
    <fieldset className="flex items-start gap-3">
      <legend className="sr-only">{t.label}</legend>
      <div className="w-44">
        <Input
          type="date"
          label={t.from}
          value={period.from}
          max={period.to === '' ? undefined : period.to}
          onChange={(e) => {
            onChange({ ...period, from: e.target.value })
          }}
        />
      </div>
      <div className="w-44">
        <Input
          type="date"
          label={t.to}
          value={period.to}
          min={period.from === '' ? undefined : period.from}
          error={invalid ? t.invalid : undefined}
          onChange={(e) => {
            onChange({ ...period, to: e.target.value })
          }}
        />
      </div>
      {!empty && (
        <div className="pt-6">
          <Button
            variant="ghost"
            onClick={() => {
              onChange({ from: '', to: '' })
            }}
          >
            {t.clear}
          </Button>
        </div>
      )}
    </fieldset>
  )
}
