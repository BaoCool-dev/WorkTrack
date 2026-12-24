import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { taskKeys } from '@/features/tasks'
import { API, server } from '@/test/server'
import { boardTasks } from '../test-data'
import { useMoveTask } from './queries'

it('kéo thẻ xong: tab Công việc và báo cáo thành cũ, bảng thì không tải lại (CF-04, L4)', async () => {
  const tasks = boardTasks()
  const task = tasks[0]
  if (!task) throw new Error('thiếu dữ liệu mẫu')
  server.use(mock.post(`${API}/api/v1/tasks/${task.id}/move`, () => HttpResponse.json(task)))
  const qc = new QueryClient()
  const list = [...taskKeys.project('p-1'), { page: 1 }]
  const report = ['reports', 'project', 'p-1']
  qc.setQueryData(taskKeys.board('p-1'), tasks)
  qc.setQueryData(list, {})
  qc.setQueryData(report, {})
  const { result } = renderHook(() => useMoveTask('p-1'), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  })
  result.current.mutate({
    taskId: task.id,
    position: 0,
    version: task.version,
    column: task.column,
  } as Parameters<typeof result.current.mutate>[0])
  await waitFor(() => {
    expect(result.current.isSuccess).toBe(true)
  })
  expect(qc.getQueryState(list)?.isInvalidated).toBe(true)
  expect(qc.getQueryState(report)?.isInvalidated).toBe(true)
  expect(qc.getQueryState(taskKeys.board('p-1'))?.isInvalidated).toBe(false)
})
