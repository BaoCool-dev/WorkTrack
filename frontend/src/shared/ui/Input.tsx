import { useId, useState, type InputHTMLAttributes, type Ref } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
  ref?: Ref<HTMLInputElement>
}

/**
 * §5: nhãn 12/600 ở trên, ô cao 40px, focus viền 2px accent, lỗi viền bad + dòng lỗi 12px.
 * type="password" → thêm nút con mắt để người dùng hiện/ẩn mật khẩu, kiểm tra lại trước khi gửi.
 */
export function Input({ label, error, hint, id, className, type, ...rest }: InputProps) {
  const autoId = useId()
  const [shown, setShown] = useState(false)
  const inputId = id ?? autoId
  const noteId = `${inputId}-note`
  const note = error ?? hint
  const isPassword = type === 'password'

  const field = (
    <input
      id={inputId}
      type={isPassword && shown ? 'text' : type}
      aria-invalid={error ? true : false}
      aria-describedby={note ? noteId : undefined}
      className={cn(
        'h-10 rounded-md border bg-surface px-3 text-base text-ink placeholder:text-ink-faint',
        'focus:outline-none focus:ring-1',
        error
          ? 'border-bad focus:border-bad focus:ring-bad'
          : 'border-line-strong focus:border-accent focus:ring-accent',
        'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-disabled',
        isPassword && 'w-full pr-10',
        className,
      )}
      {...rest}
    />
  )

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-semibold text-ink-muted">
        {label}
      </label>
      {isPassword ? (
        <div className="relative">
          {field}
          <button
            type="button"
            onClick={() => {
              setShown((v) => !v)
            }}
            aria-label={shown ? messages.common.hidePassword : messages.common.showPassword}
            aria-pressed={shown}
            aria-controls={inputId}
            disabled={rest.disabled}
            className={cn(
              'absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-ink-faint',
              'hover:text-ink focus:outline-none focus-visible:ring-1 focus-visible:ring-accent',
              'disabled:cursor-not-allowed',
            )}
          >
            {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </div>
      ) : (
        field
      )}
      {note && (
        <p id={noteId} className={cn('text-sm', error ? 'text-bad' : 'text-ink-faint')}>
          {note}
        </p>
      )}
    </div>
  )
}
