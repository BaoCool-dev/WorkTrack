import {
  CalendarClock,
  CircleCheck,
  CircleDashed,
  FolderKanban,
  LoaderCircle,
  Timer,
  TriangleAlert,
  UserRoundPlus,
  Users,
} from 'lucide-react'
import { Link } from 'react-router'
import { useUsers } from '@/features/admin'
import { useAuth } from '@/features/auth'
import { projectStatusTone, useProjects } from '@/features/projects'
import { useCompanyReport, useWeekHours } from '@/features/reports'
import { useMyTasks } from '@/features/tasks'
import { formatDate, formatMinutesAsHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Badge, Skeleton } from '@/shared/ui'
import { Panel, StatTile } from './HomeWidgets'
import { dayPart, formatToday, isPastDay, useNow } from './useNow'

const t = messages.home

/**
 * S03 "Trang làm việc" (mục 4.3.3): điểm xuất phát của mọi vai trò — mở ra là biết hôm nay cần làm gì
 * và đi tiếp tới đâu. Chỉ dùng các API đã có; mỗi khối tự tải và tự báo lỗi, không chặn cả trang.
 */
export function HomeView() {
  const { user } = useAuth()
  const now = useNow()
  if (!user) return null
  const today = formatToday(now)
  const worker = user.role === 'member' || user.role === 'manager'

  return (
    <div className="flex flex-col gap-5 px-5 py-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-ink">
            {t.greetingAt(dayPart(now), user.fullName)}
          </h1>
          <p className="text-sm text-ink-faint">{t.roleMeta(messages.roles[user.role])}</p>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2">
          <CalendarClock size={16} strokeWidth={2} aria-hidden className="text-ink-muted" />
          <span className="text-sm text-ink-muted">{today.date}</span>
          <span className="num text-base font-semibold text-ink">{today.time}</span>
        </div>
      </header>

      {worker && <MyWork />}
      {user.role === 'ceo' && <CompanyOverview />}
      {(user.role === 'admin' || user.role === 'ceo') && <PeopleOverview />}
      {(user.role === 'manager' || user.role === 'ceo') && (
        <ProjectsPanel title={user.role === 'ceo' ? t.companyProjects : t.myProjects} />
      )}
    </div>
  )
}

const MINE = { search: '', page: 1 } as const

function MyWork() {
  const now = useNow()
  const todo = useMyTasks({ ...MINE, statusGroup: 'todo', pageSize: 1 })
  const doing = useMyTasks({ ...MINE, statusGroup: 'in_progress', pageSize: 5 })
  const done = useMyTasks({ ...MINE, statusGroup: 'done', pageSize: 1 })
  const week = useWeekHours()

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.todo}
          icon={CircleDashed}
          value={todo.data?.total ?? '—'}
          loading={todo.isPending}
          to="/my-tasks"
        />
        <StatTile
          label={t.doing}
          icon={LoaderCircle}
          tone="accent"
          value={doing.data?.total ?? '—'}
          loading={doing.isPending}
          to="/my-tasks"
        />
        <StatTile
          label={t.done}
          icon={CircleCheck}
          tone="ok"
          value={done.data?.total ?? '—'}
          loading={done.isPending}
          to="/my-tasks"
        />
        <StatTile
          label={t.weekHours}
          icon={Timer}
          loading={week.isPending}
          value={week.data ? formatMinutesAsHours(week.data.loggedMinutes) : '—'}
          note={
            week.data ? t.weekHoursNote(formatMinutesAsHours(week.data.targetMinutes)) : undefined
          }
        />
      </div>

      <Panel title={t.doingTitle} action={{ label: t.viewAllMine, to: '/my-tasks' }}>
        {doing.isPending ? (
          <Skeleton className="h-24" />
        ) : doing.isError ? (
          <p className="text-sm text-bad">{t.loadError}</p>
        ) : doing.data.items.length === 0 ? (
          <p className="text-sm text-ink-muted">{t.doingEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {doing.data.items.map((task) => {
              const late = isPastDay(task.dueDate, now)
              const due = formatDate(task.dueDate)
              return (
                <li key={task.id}>
                  <Link
                    to={`/projects/${task.projectId}?tab=board`}
                    className="flex items-center gap-3 py-2.5 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-base font-semibold text-ink">
                        {task.title}
                      </span>
                      <span className="truncate text-sm text-ink-faint">
                        {task.projectName} · {task.column.name}
                      </span>
                    </span>
                    {late ? (
                      <Badge tone="bad">{t.overdue}</Badge>
                    ) : (
                      due && <span className="num text-sm text-ink-muted">{t.due(due)}</span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </>
  )
}

function CompanyOverview() {
  const q = useCompanyReport()
  const s = q.data?.summary
  const pct = s?.compliance.percent
  return (
    <section aria-label={t.company} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold text-ink">{t.company}</h2>
        <Link
          to="/company"
          className="ml-auto text-sm font-semibold text-accent hover:text-accent-hover"
        >
          {t.openDashboard}
        </Link>
      </div>
      {q.isError ? (
        <p className="text-sm text-bad">{t.loadError}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label={t.runningProjects}
            icon={FolderKanban}
            tone="accent"
            loading={q.isPending}
            value={q.data?.statusCounts.in_progress ?? 0}
            to="/projects"
          />
          <StatTile
            label={t.openTasks}
            icon={LoaderCircle}
            loading={q.isPending}
            value={s ? formatNumber(s.counts.inProgress) : '—'}
            to="/company"
          />
          <StatTile
            label={t.overdueTasks}
            icon={TriangleAlert}
            tone={s && s.overdue > 0 ? 'bad' : 'default'}
            loading={q.isPending}
            value={s ? formatNumber(s.overdue) : '—'}
            to="/company"
          />
          <StatTile
            label={t.compliance}
            icon={CircleCheck}
            tone="ok"
            loading={q.isPending}
            value={pct === null || pct === undefined ? '—' : `${String(Math.round(pct))}%`}
            to="/company"
          />
        </div>
      )}
    </section>
  )
}

const NO_USER_FILTER = {
  search: '',
  role: '',
  departmentId: '',
  jobTitleId: '',
  page: 1,
  pageSize: 1,
} as const

function PeopleOverview() {
  const all = useUsers({ ...NO_USER_FILTER, status: '' })
  const pending = useUsers({ ...NO_USER_FILTER, status: 'pending' })
  return (
    <section aria-label={t.people} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold text-ink">{t.people}</h2>
        <Link
          to="/admin/users"
          className="ml-auto text-sm font-semibold text-accent hover:text-accent-hover"
        >
          {t.manageUsers}
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.people}
          icon={Users}
          loading={all.isPending}
          value={all.data?.total ?? '—'}
          to="/admin/users"
        />
        <StatTile
          label={t.pendingAccounts}
          icon={UserRoundPlus}
          tone={(pending.data?.total ?? 0) > 0 ? 'accent' : 'default'}
          loading={pending.isPending}
          value={pending.data?.total ?? '—'}
          note={t.pendingNote}
          to="/admin/users"
        />
      </div>
    </section>
  )
}

function ProjectsPanel({ title }: { title: string }) {
  const q = useProjects({ search: '', status: '', page: 1, pageSize: 5 })
  return (
    <Panel title={title} action={{ label: t.viewAllProjects, to: '/projects' }}>
      {q.isPending ? (
        <Skeleton className="h-24" />
      ) : q.isError ? (
        <p className="text-sm text-bad">{t.loadError}</p>
      ) : q.data.items.length === 0 ? (
        <p className="text-sm text-ink-muted">{t.projectsEmpty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {q.data.items.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <Link
                  to={`/projects/${p.id}`}
                  className="truncate text-base font-semibold text-ink hover:text-accent-hover"
                >
                  {p.name}
                </Link>
                <span className="truncate text-sm text-ink-faint">{p.manager.name}</span>
              </span>
              <Badge tone={projectStatusTone[p.status]}>{messages.projects.status[p.status]}</Badge>
              <Link
                to={`/projects/${p.id}?tab=board`}
                className="text-sm font-semibold text-accent hover:text-accent-hover"
              >
                {t.openBoard}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
