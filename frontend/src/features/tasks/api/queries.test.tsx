import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { API, server } from '@/test/server'
import { makeTask } from '../test-data'
import { taskKeys, useUpdateTask } from './queries'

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
