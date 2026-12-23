import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { API, server } from '@/test/server'
import { makeTask } from '../test-data'
import { COMMENT_POLL_MS, taskKeys, useComments, useUpdateTask } from './queries'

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
