import { http } from '@/shared/api/http'
import type {
  Board,
  Page,
  Project,
  ProjectFilters,
  ProjectInput,
  ProjectMember,
  Sprint,
  SprintInput,
  StatusGroup,
  Transition,
} from '../model/types'

const BASE = '/api/v1/projects'
const id = encodeURIComponent

export interface ProjectListParams extends Omit<ProjectFilters, 'archived'> {
  /** Bỏ trống = không lọc lưu trữ (vd. Trang của tôi, chọn dự án ở báo cáo). */
  archived?: boolean
  page: number
  pageSize: number
}

function query(p: ProjectListParams): string {
  const q = new URLSearchParams({ page: String(p.page), pageSize: String(p.pageSize) })
  const search = p.search.trim()
  if (search) q.set('search', search)
  if (p.status) q.set('status', p.status)
  // Mặc định ẩn dự án hoàn thành/đã hủy; chọn trạng thái cụ thể thì để server lọc theo trạng thái đó.
  if (p.archived === true) q.set('archived', 'true')
  else if (p.archived === false && !p.status) q.set('archived', 'false')
  return q.toString()
}

export interface ColumnInput {
  name: string
  statusGroup: StatusGroup
}

export const projectsApi = {
  list: (p: ProjectListParams) => http<Page<Project>>(`${BASE}?${query(p)}`),
  get: (projectId: string) => http<Project>(`${BASE}/${id(projectId)}`),
  create: (body: ProjectInput) => http<Project>(BASE, { method: 'POST', json: body }),
  update: (projectId: string, body: ProjectInput) =>
    http<Project>(`${BASE}/${id(projectId)}`, { method: 'PUT', json: body }),

  members: (projectId: string) =>
    http<{ items: ProjectMember[] }>(`${BASE}/${id(projectId)}/members`),
  candidates: (projectId: string, search: string) => {
    const q = search.trim() ? `?${new URLSearchParams({ search: search.trim() }).toString()}` : ''
    return http<{ items: ProjectMember[] }>(`${BASE}/${id(projectId)}/member-candidates${q}`)
  },
  addMember: (projectId: string, userId: string) =>
    http<undefined>(`${BASE}/${id(projectId)}/members`, { method: 'POST', json: { userId } }),
  removeMember: (projectId: string, userId: string) =>
    http<undefined>(`${BASE}/${id(projectId)}/members/${id(userId)}`, { method: 'DELETE' }),

  setWipLimit: (projectId: string, wipLimit: number) =>
    http<Project>(`${BASE}/${id(projectId)}/wip-limit`, { method: 'PUT', json: { wipLimit } }),

  board: (projectId: string) => http<Board>(`${BASE}/${id(projectId)}/board`),
  addColumn: (projectId: string, body: ColumnInput) =>
    http<Board>(`${BASE}/${id(projectId)}/columns`, { method: 'POST', json: body }),
  updateColumn: (projectId: string, columnId: string, body: ColumnInput) =>
    http<Board>(`${BASE}/${id(projectId)}/columns/${id(columnId)}`, { method: 'PUT', json: body }),
  deleteColumn: (projectId: string, columnId: string) =>
    http<Board>(`${BASE}/${id(projectId)}/columns/${id(columnId)}`, { method: 'DELETE' }),
  reorderColumns: (projectId: string, columnIds: string[]) =>
    http<Board>(`${BASE}/${id(projectId)}/column-order`, {
      method: 'PUT',
      json: { columnIds },
    }),
  // CF-13: chu kỳ. Đọc: ai xem được dự án; ghi: Manager phụ trách (server kiểm).
  sprints: (projectId: string) => http<{ items: Sprint[] }>(`${BASE}/${id(projectId)}/sprints`),
  createSprint: (projectId: string, body: SprintInput) =>
    http<Sprint>(`${BASE}/${id(projectId)}/sprints`, { method: 'POST', json: body }),
  activateSprint: (projectId: string, sprintId: string) =>
    http<Sprint>(`${BASE}/${id(projectId)}/sprints/${id(sprintId)}/activate`, { method: 'POST' }),
  closeSprint: (projectId: string, sprintId: string) =>
    http<Sprint>(`${BASE}/${id(projectId)}/sprints/${id(sprintId)}/close`, { method: 'POST' }),
  replaceTransitions: (projectId: string, transitions: Transition[]) =>
    http<Board>(`${BASE}/${id(projectId)}/transitions`, {
      method: 'PUT',
      json: { transitions },
    }),
}
