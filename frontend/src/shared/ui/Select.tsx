import { ChevronDown } from 'lucide-react'
import { useId, type ReactNode, type Ref, type SelectHTMLAttributes } from 'react'
import { cn } from '@/shared/lib/cn'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  options: readonly SelectOption[]
  error?: string
  hint?: string
  /** Ẩn nhãn khỏi giao diện nhưng giữ cho trình đọc màn hình (ô trong bảng). */
  hideLabel?: boolean
  /** Ô lọc đang có giá trị khác mặc định: viền accent nhạt, nền accent-subtle. */
  active?: boolean
  /**
   * Cách hiện giá trị đang chọn khi ô đóng, thay cho chữ gốc của <select> (vốn chỉ cắt được ở cuối).
   * Chỉ là lớp vẽ đè lên: bàn phím, trình đọc màn hình và danh sách mở ra vẫn dùng <select> thật.
   */
  valueDisplay?: ReactNode
  ref?: Ref<HTMLSelectElement>
}

/** §5: cùng khung với Input — nhãn 12/600, cao 40px, viền line-strong, focus accent. */
export function Select({
  label,
  options,
  error,
  hint,
  hideLabel = false,
  active = false,
  valueDisplay,
  id,
  className,
  ...rest
}: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const noteId = `${selectId}-note`
  const note = error ?? hint
  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={selectId}
        className={cn('text-sm font-semibold text-ink-muted', hideLabel && 'sr-only')}
      >
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : false}
          aria-describedby={note ? noteId : undefined}
          className={cn(
            'w-full appearance-none rounded-md border pr-8 pl-3',
            valueDisplay ? 'text-transparent' : 'text-ink',
            active ? 'bg-accent-subtle' : 'bg-surface',
            'h-10 text-base',
            'focus:outline-none focus:ring-1',
            error
              ? 'border-bad focus:border-bad focus:ring-bad'
              : 'focus:border-accent focus:ring-accent',
            !error && (active ? 'border-accent/60' : 'border-line-strong'),
            'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-disabled',
            className,
          )}
          {...rest}
        >
          {options.map((o) => (
            <option
              key={o.value}
              value={o.value}
              disabled={o.disabled}
              // Windows cho option kế thừa màu của select: ô đang trong suốt thì phải đặt lại màu chữ.
              className={valueDisplay ? 'bg-surface text-ink' : undefined}
            >
              {o.label}
            </option>
          ))}
        </select>
        {valueDisplay && (
          // Chế độ tương phản cao ép chữ của select hiện lại → ẩn lớp này để không chồng chữ.
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-y-0 right-8 left-3 flex items-center text-base forced-colors:hidden',
              rest.disabled ? 'text-disabled' : 'text-ink',
            )}
          >
            {valueDisplay}
          </span>
        )}
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-faint"
        />
      </div>
      {note && (
        <p id={noteId} className={cn('text-sm', error ? 'text-bad' : 'text-ink-faint')}>
          {note}
        </p>
      )}
    </div>
  )
}
