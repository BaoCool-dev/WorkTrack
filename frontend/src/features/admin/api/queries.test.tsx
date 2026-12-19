import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { projectKeys } from '@/features/projects'
import { reportKeys } from '@/features/reports'
import { API, server } from '@/test/server'
import { adminKeys, useTransferManager } from './queries'

// Dashboard công ty giữ cache 30 giây: không làm mới thì vẫn hiện tên người phụ trách cũ.
it('chuyển dự án xong làm mới số liệu người cũ, danh sách dự án và báo cáo (CF-03)', async () => {
  server.use(
    mock.put(`${API}/api/v1/projects/:id/manager`, ({ params }) =>
      HttpResponse.json({ id: params.id }),
    ),
  )
  const qc = new QueryClient()
  const company = reportKeys.companyPeriod({ from: '2026-12-01', to: '2026-12-19' })
  const stale = [adminKeys.userImpact('m-an'), projectKeys.all, company]
  const untouched = adminKeys.userImpact('m-binh')
  for (const key of [...stale, untouched]) qc.setQueryData(key, {})

  const { result } = renderHook(() => useTransferManager('m-an'), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  })
  result.current.mutate({ projectId: 'p-1', managerId: 'm-binh' })
  await waitFor(() => {
    expect(result.current.isSuccess).toBe(true)
  })
  for (const key of stale) expect(qc.getQueryState(key)?.isInvalidated).toBe(true)
  expect(qc.getQueryState(untouched)?.isInvalidated).toBe(false)
})
