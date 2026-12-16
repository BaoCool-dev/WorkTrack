import { useId, type InputHTMLAttributes, type Ref } from 'react'
import { cn } from '@/shared/lib/cn'

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'> {
  label: string
  hint?: string
  ref?: Ref<HTMLInputElement>
}

/**
 * Công tắc bật/tắt. Là checkbox gốc (role="switch") được vẽ lại bằng CSS,
 * nên phím Space, focus và register() của react-hook-form hoạt động sẵn.
 */
export function Switch({ label, hint, id, className, ...rest }: SwitchProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const hintId = `${inputId}-hint`
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <input
          id={inputId}
          type="checkbox"
          role="switch"
          aria-describedby={hint ? hintId : undefined}
          className={cn(
            'relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-ink-faint transition-colors',
            'before:absolute before:top-0.5 before:left-0.5 before:size-4 before:rounded-full before:bg-surface before:transition-transform',
            'checked:bg-accent checked:before:translate-x-4',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
            'disabled:cursor-not-allowed disabled:bg-disabled',
            className,
          )}
          {...rest}
        />
        <label htmlFor={inputId} className="cursor-pointer text-base font-medium text-ink">
          {label}
        </label>
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-ink-faint">
          {hint}
        </p>
      )}
    </div>
  )
}
