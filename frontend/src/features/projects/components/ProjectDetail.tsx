import { ArrowLeft, FolderX, Pencil } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '@/features/auth'
import { ApiError } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatDate, formatNumber, formatTimestampDate } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '@/shared/ui'
import { useProject, useUpdateProject } from '../api/queries'
import { isProjectClosed, projectStatusTone } from '../model/status'
import type { Project } from '../model/types'
import { ColumnsPanel } from './ColumnsPanel'
import { MembersPanel } from './MembersPanel'
import { ProjectFormDialog } from './ProjectFormDialog'
import { SprintsPanel } from './SprintsPanel'
import { TransitionsPanel } from './TransitionsPanel'

const t = messages.projects

const TABS = [
  { value: 'info', label: t.detail.tabs.info },
  { value: 'board', label: messages.kanban.tab },
  { value: 'tasks', label: t.detail.tabs.tasks },
  { value: 'sprints', label: t.detail.tabs.sprints },
  { value: 'members', label: t.detail.tabs.members },
  { value: 'columns', label: t.detail.tabs.columns },
  { value: 'transitions', label: t.detail.tabs.transitions },
  { value: 'labels', label: t.detail.tabs.labels },
] as const
type Tab = (typeof TABS)[number]['value']

type SlotTab = 'tasks' | 'board' | 'labels'
/** Các tab cấu hình bị khóa khi dự án đã đóng (H5). */
const CONFIG_TABS = new Set<Tab>(['members', 'columns', 'transitions', 'labels'])
const isSlot = (v: Tab): v is SlotTab => v === 'tasks' || v === 'board' || v === 'labels'

/** Tab do trang ghép vào (board, tasks, labels) chỉ hợp lệ khi có nội dung truyền vào. */
function parseTab(v: string | null, slots: Partial<Record<SlotTab, unknown>>): Tab {
  const found = TABS.find((x) => x.value === v)?.value ?? 'info'
  return isSlot(found) && !slots[found] ? 'info' : found
}

/** Chỉ Manager phụ trách được sửa — chỉ để ẩn nút; server kiểm lại (R: server là nguồn sự thật). */
function useCanManage(p: Project | undefined): boolean {
  const { user } = useAuth()
  return !!p && !!user && user.role === 'manager' && user.id === p.manager.id
}

/** Chi tiết + cấu hình dự án (CF-03). Tab lưu trong ?tab để quay lại đúng chỗ. */
export interface ProjectDetailProps {
  projectId: string
  /** Tab Công việc do trang ghép vào (features/tasks) — tránh phụ thuộc vòng projects ↔ tasks. */
  renderTasks?: (project: Project, canManage: boolean) => ReactNode
  /** Tab Kanban do trang ghép vào (features/kanban) — cùng lý do như renderTasks. */
  renderBoard?: (project: Project, canManage: boolean) => ReactNode
  /** Tab Nhãn riêng của dự án (features/tasks) — chỉ hiện với Manager phụ trách. */
  /** canConfigure = false khi dự án đã đóng (H5): panel phải khóa nút thêm/sửa/xóa. */
  renderLabels?: (project: Project, canConfigure: boolean) => ReactNode
}

export function ProjectDetail({
  projectId,
  renderTasks,
  renderBoard,
  renderLabels,
}: ProjectDetailProps) {
  const project = useProject(projectId)
  const update = useUpdateProject(projectId)
  const canManage = useCanManage(project.data)
  const [params, setParams] = useSearchParams()
  // Nhãn riêng chỉ Manager phụ trách quản lý: người khác không thấy tab (server vẫn chặn 403).
  const slots = {
    tasks: renderTasks,
    board: renderBoard,
    labels: canManage ? renderLabels : undefined,
  }
  const tab = parseTab(params.get('tab'), slots)
  const baseId = useId()
  const [editing, setEditing] = useState(false)

  const back = (
    <Link
      to="/projects"
      className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-accent"
    >
      <ArrowLeft size={16} strokeWidth={2} aria-hidden />
      {t.detail.back}
    </Link>
  )

  if (project.isError && !project.data) {
    const notFound =
      project.error instanceof ApiError &&
      (project.error.status === 404 || project.error.code === 'PROJECT_ID_INVALID')
    return (
      <div className="flex flex-col gap-3">
        {back}
        {notFound ? (
          <EmptyState
            icon={FolderX}
            title={t.detail.notFoundTitle}
            description={t.detail.notFoundHint}
          />
        ) : (
          <ErrorState
            title={t.detail.loadError}
            errorRef={project.error instanceof ApiError ? project.error.code : undefined}
            onRetry={() => void project.refetch()}
          />
        )}
      </div>
    )
  }
  if (!project.data)
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        {back}
        <Skeleton className="h-7 w-80" />
        <Skeleton className="h-40 w-full" />
      </div>
    )

  const p = project.data
  // H5: dự án đã hoàn thành/hủy thì server khóa cấu hình (PROJECT_CLOSED) → giao diện khóa trước,
  // nêu lý do ngay trên các tab cấu hình. Tab Thông tin vẫn cho "Sửa thông tin" để đổi trạng thái.
  const closed = isProjectClosed(p.status)
  const canConfigure = canManage && !closed
  const configLockedNote = canManage && closed && CONFIG_TABS.has(tab) && (
    <p className="mb-3 rounded-md border border-line bg-subtle px-3 py-2 text-sm text-ink-muted">
      {t.detail.configLocked(t.status[p.status])}
    </p>
  )
  const select = (next: Tab) => {
    setParams(
      (cur) => {
        const q = new URLSearchParams(cur)
        if (next === 'info') q.delete('tab')
        else q.set('tab', next)
        return q
      },
      { replace: true },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {back}
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold text-ink">{p.name}</h1>
        <Badge tone={projectStatusTone[p.status]}>{t.status[p.status]}</Badge>
      </header>
      {!canManage && <p className="text-sm text-ink-muted">{t.detail.readOnly}</p>}
      <div
        role="tablist"
        aria-label={t.detail.tabsLabel}
        className="flex gap-1 border-b border-line"
      >
        {TABS.filter((x) => !isSlot(x.value) || slots[x.value]).map((x) => {
          const selected = x.value === tab
          return (
            <button
              key={x.value}
              type="button"
              role="tab"
              id={`${baseId}-${x.value}-tab`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              onClick={() => {
                select(x.value)
              }}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-accent',
                selected
                  ? 'border-accent font-semibold text-accent'
                  : 'border-transparent text-ink-muted hover:text-ink',
              )}
            >
              {x.label}
            </button>
          )
        })}
      </div>
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-${tab}-tab`}>
        {tab === 'info' && (
          <InfoPanel
            project={p}
            onEdit={
              canManage
                ? () => {
                    setEditing(true)
                  }
                : undefined
            }
          />
        )}
        {tab === 'board' && renderBoard?.(p, canManage)}
        {tab === 'tasks' && renderTasks?.(p, canManage)}
        {/* CF-13: ai xem được dự án đều thấy; panel tự nêu lý do khóa khi dự án đã đóng. */}
        {tab === 'sprints' && (
          <SprintsPanel projectId={p.id} canManage={canManage} projectClosed={closed} />
        )}
        {configLockedNote}
        {tab === 'members' && <MembersPanel project={p} canManage={canConfigure} />}
        {tab === 'columns' && <ColumnsPanel projectId={p.id} canManage={canConfigure} />}
        {tab === 'transitions' && <TransitionsPanel projectId={p.id} canManage={canConfigure} />}
        {tab === 'labels' && slots.labels?.(p, canConfigure)}
      </div>
      {editing && (
        <ProjectFormDialog
          project={p}
          save={(body) => update.mutateAsync(body)}
          onClose={() => {
            setEditing(false)
          }}
        />
      )}
    </div>
  )
}

interface InfoPanelProps {
  project: Project
  /** Chỉ truyền khi người xem là Manager phụ trách; dự án đã đóng vẫn sửa được để đổi trạng thái. */
  onEdit?: () => void
}

function InfoPanel({ project: p, onEdit }: InfoPanelProps) {
  const rows: [string, string][] = [
    [t.detail.manager, p.manager.name],
    [t.detail.memberCount, formatNumber(p.memberCount)],
    [t.detail.startDate, formatDate(p.startDate) ?? t.list.none],
    [t.detail.endDate, formatDate(p.endDate) ?? t.list.none],
    [t.detail.createdAt, formatTimestampDate(p.createdAt)],
  ]
  return (
    <div className="flex flex-col gap-3">
      <section
        aria-label={t.detail.tabs.info}
        className="flex items-start gap-4 rounded-md border border-line bg-surface p-4"
      >
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {rows.map(([k, v]) => (
            <div key={k} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-sm font-semibold text-ink-faint">{k}</dt>
              <dd className="num text-base break-words text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {onEdit && (
          <div className="shrink-0">
            <Button
              variant="secondary"
              icon={<Pencil size={16} strokeWidth={2} aria-hidden />}
              onClick={onEdit}
            >
              {t.detail.edit}
            </Button>
          </div>
        )}
      </section>
      <section className="flex flex-col gap-1 rounded-md border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold text-ink-faint">{t.form.description}</h2>
        {/* Khoảng 80 ký tự mỗi dòng (1ch = bề rộng số 0, rộng hơn chữ thường nên 62ch ≈ 80 ký tự). */}
        <p className="max-w-[62ch] text-base break-words whitespace-pre-line text-ink">
          {p.description || <span className="text-ink-muted">{t.detail.noDescription}</span>}
        </p>
      </section>
    </div>
  )
}
