import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { API, server } from '@/test/server'
import { makeBoard, makeProject, makeSprint } from '../test-data'
import type { ProjectInput } from '../model/types'
import { useCloseSprint, useUpdateColumn, useUpdateProject } from './queries'

// L4: ghi ở dự án thì dữ liệu công việc và báo cáo đã xem trước đó không được giữ bản cũ 30 giây.
const TASK_LIST = ['tasks', 'project', 'p-1', { page: 1 }]
const TASK_DETAIL = ['tasks', 'detail', 't-1']
const REPORT = ['reports', 'project', 'p-1', { from: '', to: '' }]

async function run<V>(useHook: () => { mutateAsync: (v: V) => Promise<unknown> }, vars: V) {
  const qc = new QueryClient()
  for (const key of [TASK_LIST, TASK_DETAIL, REPORT]) qc.setQueryData(key, {})
  const { result } = renderHook(useHook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  })
  await result.current.mutateAsync(vars)
  return (key: unknown[]) => qc.getQueryState(key)?.isInvalidated
}

it('đổi tên cột → danh sách và chi tiết công việc tải lại tên mới (CF-03)', async () => {
  server.use(
    mock.put(`${API}/api/v1/projects/p-1/columns/c-1`, () => HttpResponse.json(makeBoard())),
  )
  const stale = await run(() => useUpdateColumn('p-1'), {
    columnId: 'c-1',
    name: 'Việc mới',
    statusGroup: 'todo' as const,
  })
  expect(stale(TASK_LIST)).toBe(true)
  expect(stale(TASK_DETAIL)).toBe(true)
  expect(stale(REPORT)).toBe(true)
})

it('đóng dự án → chi tiết công việc tải lại để khóa nút, báo cáo tính lại (CF-03)', async () => {
  server.use(
    mock.put(`${API}/api/v1/projects/p-1`, () =>
      HttpResponse.json(makeProject({ status: 'completed' })),
    ),
  )
  const stale = await run(() => useUpdateProject('p-1'), {} as ProjectInput)
  expect(stale(TASK_DETAIL)).toBe(true)
  expect(stale(REPORT)).toBe(true)
})

it('kết thúc chu kỳ → báo cáo tính lại (CF-13)', async () => {
  server.use(
    mock.post(`${API}/api/v1/projects/p-1/sprints/s-1/close`, () =>
      HttpResponse.json(makeSprint({ status: 'closed' })),
    ),
  )
  const stale = await run(() => useCloseSprint('p-1'), 's-1')
  expect(stale(REPORT)).toBe(true)
})
