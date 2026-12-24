import { useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  BellOff,
  CircleCheck,
  MessageSquare,
  Undo2,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { ApiError } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatNumber, formatRelativeTime, formatTimestampFull } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { TaskDetailById, taskKeys } from '@/features/tasks'
import { EmptyState, ErrorState, Skeleton, useToast } from '@/shared/ui'
import { useMarkAllRead, useMarkRead, useNotifications, useUnreadCount } from '../api/queries'
import { notificationKind, type AppNotification, type NotificationType } from '../model/types'

const n = messages.notifications

const TYPE_ICON: Record<NotificationType | 'other', LucideIcon> = {
  task_assigned: UserRoundCheck,
  task_commented: MessageSquare,
  review_rejected: Undo2,
  review_approved: CircleCheck,
  other: Bell,
}

/** Câu đầy đủ cho trình đọc màn hình, dựng từ loại + người làm + tên việc; server chỉ gửi dữ liệu, không gửi câu. */
function describe(item: AppNotification): string {
  return n.text[notificationKind(item.type)](item.actor?.name ?? n.someone, item.task.name)
}

/**
 * §4: nút chuông 34px ở Topbar, chấm đỏ 6px khi có thông báo chưa đọc (CF-07).
 * Bấm mở bảng thông báo ngay dưới; Escape hoặc bấm ra ngoài để đóng. Bấm một thông báo: đánh dấu
 * đã đọc (nếu chưa) và mở chi tiết công việc; đóng chi tiết thì focus về chuông.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<AppNotification | null>(null)
  const bellRef = useRef<HTMLButtonElement>(null)
  const qc = useQueryClient()
  const unread = useUnreadCount()
  const count = unread.data ?? 0
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [open])

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={bellRef}
        type="button"
        aria-label={count > 0 ? n.bellUnread(formatNumber(count)) : n.bell}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setOpen((v) => !v)
        }}
        className={cn(
          'relative inline-flex size-[34px] items-center justify-center rounded-md border border-line text-ink-muted',
          'hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        )}
      >
        <Bell size={16} strokeWidth={2} aria-hidden />
        {count > 0 && (
          <span aria-hidden className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-bad" />
        )}
      </button>
      {open && (
        <NotificationPanel
          id={panelId}
          hasUnread={count > 0}
          onOpen={(item) => {
            // Focus về chuông trước khi bảng đóng: hộp chi tiết trả focus về đúng chỗ này.
            bellRef.current?.focus()
            setOpen(false)
            // Thông báo nghĩa là việc vừa đổi: không dùng lại chi tiết và lịch sử nghiệm thu còn trong cache 30 giây.
            void qc.invalidateQueries({ queryKey: taskKeys.detail(item.task.id) })
            setTarget(item)
          }}
        />
      )}
      {target && (
        <TaskDetailById
          taskId={target.task.id}
          title={target.task.name}
          latestComments={target.type === 'task_commented'}
          onClose={() => {
            setTarget(null)
          }}
        />
      )}
    </div>
  )
}

interface PanelProps {
  id: string
  hasUnread: boolean
  onOpen: (item: AppNotification) => void
}

function NotificationPanel({ id, hasUnread, onOpen }: PanelProps) {
  const query = useNotifications(true)
  const markAll = useMarkAllRead()
  const toast = useToast()
  const titleId = useId()
  // Bảng chỉ gắn khi mở nên mốc "bây giờ" lấy lúc mở là đủ, không cần đếm giây.
  const [now] = useState(() => new Date())

  let content
  if (query.isError)
    content = (
      <ErrorState
        title={n.loadError}
        errorRef={query.error instanceof ApiError ? query.error.code : undefined}
        onRetry={() => void query.refetch()}
      />
    )
  else if (!query.data)
    content = (
      <div className="flex flex-col gap-2 p-3">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  else if (query.data.items.length === 0)
    content = (
      <div className="p-3">
        <EmptyState icon={BellOff} title={n.emptyTitle} description={n.emptyHint} />
      </div>
    )
  else
    content = (
      <ul className="max-h-105 overflow-y-auto">
        {query.data.items.map((item) => (
          <NotificationRow key={item.id} item={item} now={now} onOpen={onOpen} />
        ))}
      </ul>
    )

  return (
    <section
      id={id}
      aria-labelledby={titleId}
      // Để hướng dẫn tự chạy ở Kanban biết đang mở bảng nổi mà không tô sáng đè lên.
      data-floating-panel
      className="absolute top-full right-0 z-30 mt-2 w-[380px] rounded-md border border-line bg-surface shadow-overlay"
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <h2 id={titleId} className="text-base font-semibold text-ink">
          {n.title}
        </h2>
        {hasUnread && (
          <button
            type="button"
            className="ml-auto rounded-sm py-1 text-sm text-ink-muted hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:text-disabled"
            disabled={markAll.isPending}
            onClick={() => {
              markAll.mutate(undefined, {
                onSuccess: () => {
                  toast.show(n.markedAll)
                },
              })
            }}
          >
            {n.markAll}
          </button>
        )}
      </div>
      {content}
    </section>
  )
}

/**
 * Đúng 2 dòng: tên công việc, rồi nội dung ngắn · thời gian. Dự án, lý do từ chối và trích bình luận
 * không hiện ở đây; bấm vào thì xem trong chi tiết công việc.
 */
function NotificationRow({
  item,
  now,
  onOpen,
}: {
  item: AppNotification
  now: Date
  onOpen: (item: AppNotification) => void
}) {
  const markRead = useMarkRead()
  const text = describe(item)
  const kind = notificationKind(item.type)
  const Icon = TYPE_ICON[kind]
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        aria-label={item.read ? n.openTask(text) : n.openUnread(text)}
        onClick={() => {
          if (!item.read) markRead.mutate(item.id)
          onOpen(item)
        }}
        className={cn(
          'flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-subtle',
          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
          !item.read && 'bg-accent-subtle',
        )}
      >
        <Icon size={16} strokeWidth={2} aria-hidden className="shrink-0 text-ink-muted" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span title={item.task.name} className="truncate text-base font-semibold text-ink">
            {item.task.name}
          </span>
          {/* Chỉ tên người được co lại và cắt "…"; hành động và thời gian luôn hiện đủ. */}
          <span className="flex min-w-0 text-sm whitespace-pre text-ink-muted">
            {kind === 'task_commented' && (
              <>
                <span className="truncate">{item.actor?.name ?? n.someone}</span>
                <span className="shrink-0"> </span>
              </>
            )}
            <span className="shrink-0">{n.short[kind]} · </span>
            <time
              dateTime={item.createdAt}
              title={formatTimestampFull(item.createdAt)}
              className="num shrink-0"
            >
              {formatRelativeTime(item.createdAt, now)}
            </time>
          </span>
        </span>
        {!item.read && (
          <span
            aria-hidden
            data-testid="unread-dot"
            className="size-[8px] shrink-0 rounded-full bg-accent"
          />
        )}
      </button>
    </li>
  )
}
