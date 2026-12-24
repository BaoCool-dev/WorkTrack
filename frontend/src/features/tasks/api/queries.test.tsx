import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { API, server } from '@/test/server'
import { makeSubtask, makeTask } from '../test-data'
import {
  COMMENT_POLL_MS,
  taskKeys,
  useApproveTask,
  useComments,
  useCreateSubtask,
  useUpdateTask,
} from './queries'

// Backend đổi người nhận việc con theo việc cha: không làm mới thì danh sách con vẫn hiện tên người cũ.
it('sửa việc cha xong làm mới danh sách việc con của nó (CF-07)', async () => {
  server.use(mock.put(`${API}/api/v1/tasks/t-1`, () => HttpResponse.json(makeTask())))
  const qc = new QueryClient()
  const own = taskKeys.subtasks('t-1')
  const other = taskKeys.subtasks('t-2')
  for (const key of [own, other]) qc.setQueryData(key, [])

  const { result } = renderHook(() => useUpdateTask('t-1'), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  })
  result.current.mutate({} as Parameters<typeof result.current.mutate>[0])
  await waitFor(() => {
    expect(result.current.isSuccess).toBe(true)
  })
  expect(qc.getQueryState(own)?.isInvalidated).toBe(true)
  expect(qc.getQueryState(other)?.isInvalidated).toBe(false)
})

// Giả lập setInterval làm MSW/fetch không chạy trong jsdom → kiểm cấu hình observer thay vì đếm giờ.
// Hành vi "tab ẩn thì không tải" là của TanStack Query khi refetchIntervalInBackground = false.
it('bình luận tự tải lại mỗi 30 giây, chỉ khi tab đang hiện, gỡ hộp thì dừng (CF-07)', async () => {
  server.use(
    mock.get(`${API}/api/v1/tasks/t-1/comments`, () =>
      HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 20 }),
    ),
  )
  const qc = new QueryClient()
  const { unmount } = renderHook(() => useComments('t-1', 1), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  })
  const query = qc.getQueryCache().find({ queryKey: taskKeys.commentPage('t-1', 1) })
  await waitFor(() => {
    expect(query?.state.status).toBe('success')
  })
  const options = query?.observers[0]?.options
  expect(COMMENT_POLL_MS).toBe(30_000)
  expect(options?.refetchInterval).toBe(COMMENT_POLL_MS)
  expect(options?.refetchIntervalInBackground).toBe(false)
  unmount()
  expect(query?.observers).toHaveLength(0)
})

// L4: báo cáo đã xem trước đó giữ số cũ tới 30 giây sau khi nghiệm thu.
it('duyệt nghiệm thu xong thì báo cáo tính lại (CF-09, CF-10)', async () => {
  server.use(
    mock.post(`${API}/api/v1/tasks/t-1/review/approve`, () => HttpResponse.json(makeTask())),
  )
  const qc = new QueryClient()
  const report = ['reports', 'project', 'p-1']
  qc.setQueryData(report, {})
  const { result } = renderHook(() => useApproveTask(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  })
  await result.current.mutateAsync(makeTask())
  expect(qc.getQueryState(report)?.isInvalidated).toBe(true)
})

it('thêm việc con xong: thẻ Kanban, chi tiết việc cha và Công việc của tôi đếm lại số con (CF-07)', async () => {
  server.use(
    mock.post(`${API}/api/v1/tasks/t-1/subtasks`, () =>
      HttpResponse.json(makeSubtask(), { status: 201 }),
    ),
  )
  const qc = new QueryClient()
  const keys = [
    taskKeys.subtasks('t-1'),
    taskKeys.detail('t-1'),
    taskKeys.board('p-1'),
    taskKeys.mineList({ search: '', statusGroup: '', page: 1, pageSize: 20 }),
  ]
  for (const key of keys) qc.setQueryData(key, {})
  const { result } = renderHook(() => useCreateSubtask(makeTask()), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  })
  await result.current.mutateAsync({ title: 'Viết test', description: '' })
  for (const key of keys) expect(qc.getQueryState(key)?.isInvalidated).toBe(true)
})
