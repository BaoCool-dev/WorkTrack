import {
  MutationObserver as WriteObserver,
  onlineManager,
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http as mock, HttpResponse } from 'msw'
import { AuthProvider, createSession, type Session } from '@/features/auth'
import { makeBoard, makeProject, MEMBERS } from '@/features/projects/test-data'
import { http } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { guideStorageKey, ToastProvider, useToast } from '@/shared/ui'
import { makeSession } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { pause, relayStorage, resetTabs } from '@/test/tabs'
import { boardTasks, FakeSocket } from '../test-data'

// Đang mở bảng Kanban bằng tài khoản A (Quản lý) thì B (Thành viên) đăng nhập ở tab khác.
const P = `${API}/api/v1/projects/p-1`
const A = makeSession('manager', 'tok-a')
const B = makeSession('member', 'tok-b')
const SECRET = 'Việc chỉ A thấy'

let opened: Session[] = []
let cookie = A
beforeEach(() => {
  localStorage.clear()
  for (const u of [A.user, B.user]) localStorage.setItem(guideStorageKey('kanban', u.id), '1')
  cookie = A
  relayStorage()
  vi.stubGlobal('WebSocket', FakeSocket)
  FakeSocket.reset()
})
afterEach(() => {
  opened.forEach((s) => {
    s.dispose()
  })
  opened = []
  resetTabs()
})

async function openAsA() {
  const [first, ...rest] = boardTasks()
  if (!first) throw new Error('thiếu dữ liệu mẫu')
  const mine = [{ ...first, title: SECRET }, ...rest]
  const r = renderApp('/projects/p-1?tab=board', 'manager')
  opened.push(r.session)
  server.use(
    mock.get(P, () => HttpResponse.json(makeProject())),
    mock.get(`${P}/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${P}/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${P}/board/tasks`, ({ request }) =>
      HttpResponse.json({
        items: request.headers.get('Authorization') === 'Bearer tok-a' ? mine : rest,
      }),
    ),
    mock.post(`${API}/api/v1/auth/refresh`, () => HttpResponse.json(cookie)),
    mock.post(`${API}/api/v1/auth/login`, () => {
      cookie = B
      return HttpResponse.json(B)
    }),
  )
  await screen.findByText(SECRET)
  return r
}
async function loginBElsewhere() {
  const other = createSession()
  opened.push(other)
  await other.login('member@worktrack.local', 'Matkhau123')
}
const nameShown = (name: string) => screen.queryByTitle(name)

describe('B đăng nhập ở tab khác khi A đang mở bảng [CF-01][CF-04]', () => {
  it('xóa dữ liệu của A trước khi hiện tên B, đóng hộp thoại, nối lại WebSocket bằng phiên của B', async () => {
    const { queryClient } = await openAsA()
    const old = FakeSocket.last()
    expect(old.url).toContain('tok-a')
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: messages.kanban.addTask('Backlog') }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.setup().type(within(dialog).getAllByRole('textbox')[0] as HTMLElement, 'dở')

    // Soi từng lần giao diện đổi: không lúc nào tên B đứng cạnh dữ liệu của A.
    let mixed = false
    const observer = new MutationObserver(() => {
      if (
        nameShown(B.user.fullName) &&
        (screen.queryByText(SECRET) ?? screen.queryByRole('dialog'))
      )
        mixed = true
    })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    await loginBElsewhere()
    await waitFor(() => {
      expect(nameShown(B.user.fullName)).toBeInTheDocument()
    })
    await screen.findByText('Viết trang hồ sơ')
    observer.disconnect()
    expect(mixed).toBe(false)
    expect(screen.queryByText(SECRET)).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.state.data),
      ),
    ).not.toContain(SECRET)
    expect(old.closed).toBe(true)
    await waitFor(() => {
      expect(FakeSocket.last().url).toContain('tok-b')
    })
  })

  it('lệnh tải và lệnh ghi của A trả lời muộn: không ghi gì vào bộ nhớ của B', async () => {
    const { queryClient, session } = await openAsA()
    server.use(
      mock.get(`${API}/api/v1/cham`, async () => {
        await delay(150)
        return HttpResponse.json({ of: SECRET })
      }),
      mock.patch(`${API}/api/v1/cham`, async () => {
        await delay(150)
        return HttpResponse.json({ of: SECRET })
      }),
    )
    const stop = new QueryObserver(queryClient, {
      queryKey: ['cham'],
      queryFn: () => http('/api/v1/cham'),
    }).subscribe(() => undefined)
    const saved = vi.fn()
    void http('/api/v1/cham', { method: 'PATCH', json: {} }).then(saved, saved)
    await loginBElsewhere()
    await waitFor(() => {
      expect(session.getSnapshot().user?.role).toBe('member')
    })
    await pause(250)
    stop()
    expect(queryClient.getQueryData(['cham'])).toBeUndefined()
    expect(saved).not.toHaveBeenCalled()
  })

  it('lệnh ghi của A gặp 401 đúng lúc đổi người: không gửi lại bằng phiên của B', async () => {
    const { session } = await openAsA()
    const sentAs: (string | null)[] = []
    server.use(
      mock.post(`${API}/api/v1/ghi`, async ({ request }) => {
        sentAs.push(request.headers.get('Authorization'))
        await delay(80)
        return HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status: 401 })
      }),
    )
    void http('/api/v1/ghi', { method: 'POST', json: {} }).catch(() => undefined)
    await pause(20)
    await loginBElsewhere()
    await waitFor(() => {
      expect(session.getSnapshot().user?.role).toBe('member')
    })
    await pause(150)
    expect(sentAs).toEqual(['Bearer tok-a'])
  })

  it('lệnh ghi của A đang xếp hàng vì mất mạng: có mạng lại cũng không gửi bằng phiên của B', async () => {
    const { queryClient, session } = await openAsA()
    const write = vi.fn(() => http('/api/v1/ghi', { method: 'POST', json: {} }))
    onlineManager.setOnline(false)
    void new WriteObserver(queryClient, { mutationFn: write }).mutate().catch(() => undefined)
    await loginBElsewhere()
    await waitFor(() => {
      expect(session.getSnapshot().user?.role).toBe('member')
    })
    onlineManager.setOnline(true)
    await pause(50)
    expect(write).not.toHaveBeenCalled()
  })

  it('chính A được làm mới phiên hoặc đăng nhập lại ở tab khác: giữ nguyên form đang gõ', async () => {
    const { session } = await openAsA()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: messages.kanban.addTask('Backlog') }))
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getAllByRole('textbox')[0] as HTMLElement
    await userEvent.setup().type(input, 'Nội dung đang gõ')
    await session.refresh()
    server.use(mock.post(`${API}/api/v1/auth/login`, () => HttpResponse.json(A)))
    await loginBElsewhere()
    await pause(50)
    expect(input).toBeInTheDocument()
    expect(input).toHaveValue('Nội dung đang gõ')
    expect(FakeSocket.instances).toHaveLength(1)
  })

  it('nút Hoàn tác trong thông báo của A mất theo A: B không bấm được', async () => {
    server.use(mock.post(`${API}/api/v1/auth/refresh`, () => HttpResponse.json(cookie)))
    const session = createSession()
    opened.push(session)
    function Trigger() {
      const toast = useToast()
      return (
        <button
          onClick={() => {
            toast.show('Đã chuyển thẻ', { label: 'Hoàn tác', onClick: () => undefined })
          }}
        >
          kéo thẻ
        </button>
      )
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <AuthProvider session={session}>
            <Trigger />
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>,
    )
    await waitFor(() => {
      expect(session.getSnapshot().status).toBe('authenticated')
    })
    await userEvent.setup().click(screen.getByRole('button', { name: 'kéo thẻ' }))
    expect(screen.getByRole('button', { name: 'Hoàn tác' })).toBeInTheDocument()
    cookie = B
    await session.refresh()
    expect(session.getSnapshot().user?.role).toBe('member')
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Hoàn tác' })).not.toBeInTheDocument()
    })
  })
})
