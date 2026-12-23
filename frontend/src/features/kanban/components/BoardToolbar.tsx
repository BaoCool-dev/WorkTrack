import { ChevronDown, UserRound } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import type { Ref, Task } from '@/features/tasks'
import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'
import { Avatar, dotClass, FloatingPanel, hashTone, HoursLegend } from '@/shared/ui'

import { filterOptions, UNASSIGNED, type BoardFilters } from '../model/boardState'
import type { SocketStatus } from '../model/types'

const t = messages.kanban

const MAX_FACES = 4

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-sm border px-2 text-sm font-semibold',
        pressed
          ? 'border-accent-border bg-accent-subtle text-accent-hover'
          : 'border-line-strong bg-surface text-ink-muted hover:bg-subtle',
      )}
    >
      {children}
    </button>
  )
}

interface FilterBarProps {
  tasks: readonly Task[]
  filters: BoardFilters
  onChange: (f: BoardFilters) => void
  /** Member: hiện chip "Việc của tôi" thay vì danh sách người nhận. */
  mineId?: string
  /** Màu nhãn theo thứ tự (cùng màu với chip trên thẻ). */
  tones?: ReadonlyMap<string, number>
}

/** Ô tìm tên chỉ hiện khi danh sách người nhận dài hơn số này. */
const SEARCH_FROM = 8

/**
 * Hàng lọc (19/12): nhãn là chip có chấm màu; người nhận gom vào một nút mở danh sách tích chọn,
 * để dự án 15–20 người không đẩy bộ lọc thành 2–3 hàng chip.
 */
export function FilterBar({ tasks, filters, onChange, mineId, tones }: FilterBarProps) {
  const { labels, people } = filterOptions(tasks)
  const active = filters.labelIds.length + filters.assigneeIds.length > 0
  return (
    <div role="group" aria-label={t.filters.label} className="flex flex-wrap items-center gap-1.5">
      {mineId !== undefined && (
        <Chip
          pressed={filters.assigneeIds.length === 1 && filters.assigneeIds[0] === mineId}
          onClick={() => {
            const on = filters.assigneeIds.length === 1 && filters.assigneeIds[0] === mineId
            onChange({ ...filters, assigneeIds: on ? [] : [mineId] })
          }}
        >
          {t.filters.mine}
        </Chip>
      )}
      {mineId === undefined && people.length > 0 && (
        <AssigneePicker
          people={people}
          selected={filters.assigneeIds}
          onChange={(assigneeIds) => {
            onChange({ ...filters, assigneeIds })
          }}
        />
      )}
      {labels.length > 0 && (
        <>
          <span aria-hidden className="mx-1 h-5 w-px bg-line" />
          <span className="text-sm text-ink-faint">{t.filters.labels}</span>
        </>
      )}
      {labels.map((l) => (
        <Chip
          key={l.id}
          pressed={filters.labelIds.includes(l.id)}
          onClick={() => {
            onChange({ ...filters, labelIds: toggle(filters.labelIds, l.id) })
          }}
        >
          <span
            aria-hidden
            className={cn(
              'size-2 shrink-0 rounded-full',
              dotClass(tones?.get(l.id) ?? hashTone(l.name)),
            )}
          />
          {l.name}
        </Chip>
      ))}
      {active && (
        <button
          type="button"
          onClick={() => {
            onChange({ labelIds: [], assigneeIds: [] })
          }}
          className="h-7 px-1.5 text-sm font-semibold text-accent hover:underline"
        >
          {t.filters.clear}
        </button>
      )}
    </div>
  )
}

function AssigneePicker({
  people,
  selected,
  onChange,
}: {
  people: readonly Ref[]
  selected: readonly string[]
  onChange: (ids: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const count = selected.length
  const q = query.trim().toLocaleLowerCase('vi')
  const list = q === '' ? people : people.filter((p) => p.name.toLocaleLowerCase('vi').includes(q))

  // Mũi tên lên/xuống đi giữa các ô tích (Tab đóng danh sách, theo FloatingPanel).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const boxes = [...e.currentTarget.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
    if (boxes.length === 0) return
    e.preventDefault()
    const at = boxes.indexOf(document.activeElement as HTMLInputElement)
    const next = e.key === 'ArrowDown' ? at + 1 : at - 1
    boxes[(next + boxes.length) % boxes.length]?.focus()
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setOpen((v) => !v)
        }}
        className={cn(
          'inline-flex h-7 items-center gap-1 rounded-sm border px-2 text-sm font-semibold',
          count > 0
            ? 'border-accent-border bg-accent-subtle text-accent-hover'
            : 'border-line-strong bg-surface text-ink-muted hover:bg-subtle',
        )}
      >
        {count > 0 ? t.filters.assigneesCount(count) : t.filters.assignees}
        <ChevronDown size={14} strokeWidth={2} aria-hidden />
      </button>
      {open && (
        <FloatingPanel
          id={panelId}
          anchorRef={btnRef}
          role="dialog"
          label={t.filters.assignees}
          onClose={() => {
            setOpen(false)
            setQuery('')
          }}
          onKeyDown={onKeyDown}
          className="w-64 p-1.5"
        >
          {people.length > SEARCH_FROM && (
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
              }}
              placeholder={t.filters.searchPerson}
              aria-label={t.filters.searchPerson}
              className="mb-1 h-8 w-full rounded-sm border border-line-strong px-2 text-sm outline-none focus-visible:border-accent"
            />
          )}
          <ul className="flex flex-col">
            {list.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-ink hover:bg-subtle">
                  <input
                    type="checkbox"
                    checked={selected.includes(p.id)}
                    onChange={() => {
                      onChange(toggle([...selected], p.id))
                    }}
                    className="size-4 accent-accent"
                  />
                  {p.id === UNASSIGNED ? (
                    <span
                      className="size-6 shrink-0 rounded-full border border-dashed border-line-strong"
                      aria-hidden
                    />
                  ) : (
                    <span aria-hidden className="inline-flex">
                      <Avatar name={p.name} size={24} />
                    </span>
                  )}
                  <span className="truncate">{p.name}</span>
                </label>
              </li>
            ))}
            {list.length === 0 && (
              <li className="px-2 py-1.5 text-sm text-ink-faint">{t.filters.noPerson}</li>
            )}
          </ul>
        </FloatingPanel>
      )}
    </>
  )
}

/** Chip WIP của người xem: viền line-strong; đủ giới hạn chuyển màu bad (design-system §6). */
export function WipChip({ current, limit }: { current: number; limit: number }) {
  const full = current >= limit
  return (
    <span
      title={t.wip.chipTitle}
      className={cn(
        'num inline-flex h-7 items-center rounded-sm border px-2 text-sm font-semibold',
        full ? 'border-bad-border bg-bad-bg text-bad' : 'border-line-strong text-ink-muted',
      )}
    >
      {t.wip.chip(current, limit)}
    </span>
  )
}

/** Người đang xem nhưng không tra được tên: hình người trung tính thay cho chữ viết tắt. */
function OutsiderFace() {
  return (
    <span
      role="img"
      aria-label={t.realtime.outsider}
      className="inline-flex size-6 items-center justify-center rounded-full bg-subtle text-ink-muted ring-1 ring-line"
    >
      <UserRound size={14} strokeWidth={2} aria-hidden />
    </span>
  )
}

/** Chấm trạng thái realtime + chồng avatar người đang xem (24px, chồng −7px). */
export function LiveIndicator({
  status,
  viewers,
}: {
  status: SocketStatus
  /** Tên người đang xem; null khi không tra được tên. */
  viewers: readonly (string | null)[]
}) {
  const shown = viewers.slice(0, MAX_FACES)
  const extra = viewers.length - shown.length
  return (
    <div className="flex items-center gap-2">
      {status !== 'lost' && (
        <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
          <span
            aria-hidden
            className={cn('size-2 rounded-full', status === 'live' ? 'bg-ok' : 'bg-disabled')}
          />
          {status === 'live' ? t.realtime.live : t.realtime.connecting}
        </span>
      )}
      {viewers.length > 0 && (
        <div
          className="flex items-center"
          role="group"
          aria-label={t.realtime.presence(viewers.length)}
        >
          {shown.map((name, i) => (
            <span
              key={`${name ?? ''}-${String(i)}`}
              title={name ?? t.realtime.outsider}
              className={cn('inline-flex rounded-full ring-2 ring-surface', i > 0 && '-ml-1.75')}
            >
              {name === null ? <OutsiderFace /> : <Avatar name={name} size={24} />}
            </span>
          ))}
          {extra > 0 && (
            <span className="num -ml-1.75 inline-flex size-6 items-center justify-center rounded-full bg-subtle text-sm font-semibold text-ink-muted ring-2 ring-surface">
              {t.realtime.more(extra)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export { HoursLegend }
