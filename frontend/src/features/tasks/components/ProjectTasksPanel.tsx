import { ListTodo, Plus, Search, Sparkles } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { AiDecomposeDialog } from '@/features/ai'
import { useCan } from '@/features/auth'
import {
  isProjectClosed,
  PAGE_SIZE,
  STATUS_GROUPS,
  useProjectMembers,
  type Project,
} from '@/features/projects'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Button, EmptyState, ErrorState, Pagination, Select, TableSkeleton } from '@/shared/ui'
import { useCreateTask, useProjectLabels, useProjectTasks, useSettings } from '../api/queries'
import type { Task, TaskFilters } from '../model/types'
import { ProjectClosedNote } from './ProjectClosedNote'
import { TaskDetailDialog } from './TaskDetailDialog'
import { TaskFormDialog } from './TaskFormDialog'
import { TaskSearchInput } from './TaskSearchInput'
import { TaskTable } from './TaskTable'

const t = messages.tasks.list
const groupLabels = messages.projects.groups
const emptyFilters: TaskFilters = { search: '', statusGroup: '', assignee: '', labelId: '' }

export interface ProjectTasksPanelProps {
  project: Project
  /** Manager phụ trách dự án: tạo/sửa/giao việc (server kiểm lại). */
  canManage: boolean
}

/** Tab "Công việc" của dự án (CF-06): bảng công việc cha có lọc + phân trang. Không phải Kanban. */
export function ProjectTasksPanel({ project, canManage: canManagePerm }: ProjectTasksPanelProps) {
  // Dự án đã hoàn thành/hủy: server chặn tạo việc (kể cả phân rã AI) → ẩn nút, nêu lý do.
  const closed = isProjectClosed(project.status)
  const canManage = canManagePerm && !closed
  const [filters, setFilters] = useState<TaskFilters>(emptyFilters)
  const [page, setPage] = useState(1)
  const [resetKey, setResetKey] = useState(0)
  const [creating, setCreating] = useState(false)
  const [decomposing, setDecomposing] = useState(false)
  const [open, setOpen] = useState<Task | null>(null)
  const tasks = useProjectTasks(project.id, { ...filters, page, pageSize: PAGE_SIZE })
  const members = useProjectMembers(project.id)
  // Lọc được theo cả nhãn chung lẫn nhãn riêng của dự án.
  const labels = useProjectLabels(project.id)
  const create = useCreateTask(project.id)
  const settings = useSettings()

  const patch = useCallback((next: Partial<TaskFilters>) => {
    setFilters((f) => {
      const merged = { ...f, ...next }
      return (Object.keys(next) as (keyof TaskFilters)[]).every((k) => f[k] === merged[k])
        ? f
        : merged
    })
    setPage(1)
  }, [])
  const onSearch = useCallback(
    (search: string) => {
      patch({ search })
    },
    [patch],
  )

  const filtered =
    filters.search !== '' ||
    filters.statusGroup !== '' ||
    filters.assignee !== '' ||
    filters.labelId !== ''
  const clearFilters = () => {
    setFilters(emptyFilters)
    setResetKey((k) => k + 1)
    setPage(1)
  }

  const isMember = useCan('tasks.claim')
  const addButton = canManage && (
    <Button
      icon={<Plus size={16} strokeWidth={2} aria-hidden />}
      onClick={() => {
        setCreating(true)
      }}
    >
      {t.add}
    </Button>
  )

  let content
  if (tasks.isError && !tasks.data)
    content = (
      <ErrorState
        title={t.loadError}
        errorRef={tasks.error instanceof ApiError ? tasks.error.code : undefined}
        onRetry={() => void tasks.refetch()}
      />
    )
  else if (!tasks.data) content = <TableSkeleton rows={6} />
  else if (tasks.data.total === 0)
    content = filtered ? (
      <EmptyState
        icon={Search}
        title={t.noMatchTitle}
        description={t.noMatchHint}
        actions={
          <Button variant="secondary" onClick={clearFilters}>
            {t.clearFilters}
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={ListTodo}
        title={t.emptyTitle}
        description={canManage ? t.emptyHintManager : t.emptyHint}
        actions={
          canManage ? (
            addButton
          ) : isMember ? (
            <Link
              to="/my-tasks"
              className="inline-flex h-10 items-center rounded-md border border-line-strong bg-surface px-4 text-base font-semibold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-accent"
            >
              {t.viewMine}
            </Link>
          ) : undefined
        }
      />
    )
  else
    content = (
      <>
        <TaskTable tasks={tasks.data.items} onOpen={setOpen} />
        <div className="flex items-center justify-between">
          <span className="num text-sm text-ink-muted">
            {t.total(formatNumber(tasks.data.total))}
          </span>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={tasks.data.total}
            onChange={setPage}
          />
        </div>
      </>
    )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <TaskSearchInput onSearch={onSearch} resetKey={resetKey} />
        <div className="w-40">
          <Select
            label={t.filterGroup}
            value={filters.statusGroup}
            options={[
              { value: '', label: t.all },
              ...STATUS_GROUPS.map((g) => ({ value: g, label: groupLabels[g] })),
            ]}
            onChange={(e) => {
              patch({ statusGroup: STATUS_GROUPS.find((g) => g === e.target.value) ?? '' })
            }}
          />
        </div>
        <div className="w-48">
          <Select
            label={t.filterAssignee}
            value={filters.assignee}
            options={[
              { value: '', label: t.all },
              { value: 'none', label: t.unassigned },
              ...(members.data ?? [])
                .filter((m) => m.role !== 'ceo' && m.role !== 'admin')
                .map((m) => ({ value: m.userId, label: m.fullName })),
            ]}
            onChange={(e) => {
              patch({ assignee: e.target.value })
            }}
          />
        </div>
        <div className="w-40">
          <Select
            label={t.filterLabel}
            value={filters.labelId}
            options={[
              { value: '', label: t.all },
              ...(labels.data ?? []).map((l) => ({ value: l.id, label: l.name })),
            ]}
            onChange={(e) => {
              patch({ labelId: e.target.value })
            }}
          />
        </div>
        {filtered && (
          <Button variant="ghost" onClick={clearFilters}>
            {t.clearFilters}
          </Button>
        )}
        {addButton && (
          <div className="ml-auto flex gap-2">
            {/* CF-12: chỉ Manager phụ trách (canManage) — backend vẫn kiểm tra quyền thật. */}
            <Button
              variant="secondary"
              icon={<Sparkles size={16} strokeWidth={2} aria-hidden />}
              onClick={() => {
                setDecomposing(true)
              }}
            >
              {messages.ai.decompose.open}
            </Button>
            {addButton}
          </div>
        )}
      </div>
      {closed && <ProjectClosedNote status={project.status} />}
      {content}
      {creating && (
        <TaskFormDialog
          projectId={project.id}
          save={(body) => create.mutateAsync(body)}
          onClose={() => {
            setCreating(false)
          }}
        />
      )}
      {decomposing && (
        <AiDecomposeDialog
          projectId={project.id}
          storyPointHours={settings.data?.storyPointHours}
          onCreate={(item) =>
            create.mutateAsync({
              title: item.title,
              description: item.description,
              storyPoint: item.storyPoint,
              assigneeId: null,
              dueDate: null,
              labelIds: [],
            })
          }
          onClose={() => {
            setDecomposing(false)
          }}
        />
      )}
      {open && (
        <TaskDetailDialog
          initial={open}
          canEdit={canManagePerm}
          projectStatus={project.status}
          onClose={() => {
            setOpen(null)
          }}
        />
      )}
    </div>
  )
}
