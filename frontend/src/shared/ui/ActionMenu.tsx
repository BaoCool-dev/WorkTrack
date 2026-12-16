import { MoreHorizontal, type LucideIcon } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { FloatingPanel } from './FloatingPanel'
import { IconButton } from './IconButton'

export interface ActionMenuItem {
  label: string
  icon: LucideIcon
  onSelect: () => void
}

export interface ActionMenuProps {
  /** Tên đầy đủ của nút và menu, ví dụ "Thao tác khác Nguyễn Văn An". */
  label: string
  tooltip: string
  items: ActionMenuItem[]
}

/** Nút "⋯" mở menu thả xuống; đi giữa các mục bằng phím mũi tên, Home, End. */
export function ActionMenu({ label, tooltip, items }: ActionMenuProps) {
  const id = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const nodes = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    const current = nodes.findIndex((n) => n === document.activeElement)
    let next: number
    if (e.key === 'ArrowDown') next = (current + 1) % nodes.length
    else if (e.key === 'ArrowUp') next = current <= 0 ? nodes.length - 1 : current - 1
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = nodes.length - 1
    else return
    e.preventDefault()
    nodes[next]?.focus()
  }

  const select = (item: ActionMenuItem) => {
    // Về nút "⋯" trước khi chạy: hộp thoại mở ra sẽ nhớ nút này để trả focus khi đóng.
    buttonRef.current?.focus()
    setOpen(false)
    item.onSelect()
  }

  return (
    <>
      <IconButton
        ref={buttonRef}
        icon={MoreHorizontal}
        label={label}
        tooltip={tooltip}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          setOpen((o) => !o)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown') return
          e.preventDefault()
          setOpen(true)
        }}
      />
      {open && (
        <FloatingPanel
          id={id}
          anchorRef={buttonRef}
          role="menu"
          label={label}
          align="end"
          className="min-w-48 py-1"
          onClose={() => {
            setOpen(false)
          }}
          onKeyDown={onMenuKeyDown}
        >
          {items.map(({ label: text, icon: Icon, ...item }) => (
            <button
              key={text}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                select({ label: text, icon: Icon, ...item })
              }}
              className="flex h-9 w-full items-center gap-2 px-3 text-left text-base whitespace-nowrap text-ink outline-none hover:bg-subtle focus:bg-subtle"
            >
              <Icon size={16} strokeWidth={2} aria-hidden className="text-ink-muted" />
              {text}
            </button>
          ))}
        </FloatingPanel>
      )}
    </>
  )
}
