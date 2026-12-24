import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { makeSession } from '@/test/fixtures'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'

let current: Session | undefined
function setup(...args: Parameters<typeof renderApp>) {
  const r = renderApp(...args)
  current = r.session
  return r
}
afterEach(() => {
  current?.dispose()
  current = undefined
})

const sidebarLinks = async () => {
  const nav = await screen.findByRole('navigation', { name: 'Điều hướng chính' })
  return within(nav)
    .getAllByRole('link')
    .map((a) => a.textContent)
}

describe('Route guard [CF-01]', () => {
  it('chưa đăng nhập vào trang trong → chuyển /login kèm next', async () => {
    const { router } = setup('/reports?tab=sp', 'anonymous')
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe(`?next=${encodeURIComponent('/reports?tab=sp')}`)
  })

  it('đang kiểm tra phiên → hiện skeleton có nhãn, không nháy trang đăng nhập', () => {
    setup('/', 'manager')
    expect(
      screen.getByRole('status', { name: 'Đang kiểm tra phiên đăng nhập…' }),
    ).toBeInTheDocument()
  })

  it('Manager gõ thẳng /admin/users → trạng thái không có quyền, câu chung', async () => {
    const user = userEvent.setup()
    const { router } = setup('/admin/users', 'manager')
    expect(
      await screen.findByRole('heading', { name: 'Bạn không có quyền xem trang này' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Trang này không dành cho vai trò của bạn.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Về trang của tôi' }))
    expect(router.state.location.pathname).toBe('/')
  })

  it.each(['admin', 'member'] as const)(
    '%s gõ thẳng /reports → trạng thái không có quyền',
    async (role) => {
      setup('/reports', role)
      expect(
        await screen.findByRole('heading', { name: messages.access.forbiddenTitle }),
      ).toBeInTheDocument()
    },
  )

  it.each(['ceo', 'manager'] as const)(
    '%s vào /reports → thấy màn Báo cáo hiệu suất',
    async (role) => {
      setup('/reports', role)
      expect(
        await screen.findByRole('heading', { level: 1, name: messages.reports.title }),
      ).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: messages.access.forbiddenTitle })).toBeNull()
    },
  )

  it('Admin vào /admin/users → được vào', async () => {
    setup('/admin/users', 'admin')
    expect(await screen.findByRole('heading', { level: 1, name: 'Nhân sự' })).toBeInTheDocument()
  })

  it('đường dẫn không tồn tại → trang không tìm thấy trong app shell', async () => {
    setup('/khong-co', 'member')
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy trang' })).toBeInTheDocument()
  })
})

// Nhóm "Nhân sự" là nút mở/đóng: con ẩn khi nhóm đóng nên không nằm trong danh sách link.
// "Cấu hình" là nút nhóm (không phải link) nên không nằm trong danh sách link.
const ADMIN_ITEMS: string[] = []
const PEOPLE_CHILDREN = ['Danh sách', 'Phòng ban', 'Chức danh', 'Kỹ năng']

describe('Sidebar theo vai trò [CF-01]', () => {
  afterEach(() => {
    localStorage.clear()
  })

  it.each([
    ['admin', ['Trang của tôi', ...ADMIN_ITEMS]],
    ['ceo', ['Trang của tôi', 'Dự án', 'Báo cáo hiệu suất', 'Dashboard', ...ADMIN_ITEMS]],
    ['manager', ['Trang của tôi', 'Dự án', 'Công việc của tôi', 'Báo cáo hiệu suất']],
    ['member', ['Trang của tôi', 'Dự án', 'Công việc của tôi']],
  ] as const)('%s thấy đúng các mục', async (role, expected) => {
    setup('/', role)
    expect(await sidebarLinks()).toEqual(expected)
  })

  it('menu là một danh sách phẳng: không tiêu đề nhóm, mục cấp 1 đúng thứ tự', async () => {
    setup('/', 'admin')
    const nav = await screen.findByRole('navigation', { name: messages.shell.mainNav })
    expect(within(nav).queryByRole('heading', { name: 'Làm việc' })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('heading', { name: 'Quản trị' })).not.toBeInTheDocument()

    // Danh sách đầu tiên là menu cấp 1; phần tử đầu của mỗi <li> là liên kết hoặc nút nhóm.
    const [topList] = within(nav).getAllByRole('list')
    const labels = Array.from(topList?.children ?? []).map(
      (li) => li.firstElementChild?.textContent,
    )
    expect(labels).toEqual(['Trang của tôi', 'Nhân sự', 'Cấu hình'])
  })

  it('bấm "Nhân sự" mở/đóng nhóm, aria-expanded đổi theo', async () => {
    const user = userEvent.setup()
    setup('/', 'admin')
    const toggle = await screen.findByRole('button', { name: 'Nhân sự' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(await sidebarLinks()).toEqual(['Trang của tôi', ...PEOPLE_CHILDREN, ...ADMIN_ITEMS])
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('đang ở trang con (/admin/departments) → nhóm Nhân sự tự mở', async () => {
    setup('/admin/departments', 'admin')
    expect(await screen.findByRole('button', { name: 'Nhân sự' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByRole('link', { name: 'Phòng ban' })).toHaveAttribute('aria-current', 'page')
  })

  it('nhóm Nhân sự ẩn mục con không có quyền (chỉ org.manage → không có Danh sách)', async () => {
    const user = userEvent.setup()
    const base = makeSession('admin')
    const session = {
      ...base,
      user: {
        ...base.user,
        permissions: base.user.permissions.filter((p) => p !== 'users.manage'),
      },
    }
    const r = renderApp('/', 'admin', session)
    current = r.session
    await user.click(await screen.findByRole('button', { name: 'Nhân sự' }))
    const links = await sidebarLinks()
    expect(links).toEqual(expect.arrayContaining(['Phòng ban', 'Chức danh', 'Kỹ năng']))
    expect(links).not.toContain('Danh sách')
  })

  it('thu gọn thanh bên → lưu "true" vào localStorage, mở lại → "false"', async () => {
    const user = userEvent.setup()
    setup('/', 'admin')
    await user.click(await screen.findByRole('button', { name: 'Thu gọn thanh bên' }))
    expect(localStorage.getItem('wt.sidebar.collapsed')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Mở rộng thanh bên' }))
    expect(localStorage.getItem('wt.sidebar.collapsed')).toBe('false')
  })

  it('đọc trạng thái thu gọn đã lưu khi tải lại; icon Nhân sự dẫn tới /admin/users', async () => {
    const user = userEvent.setup()
    localStorage.setItem('wt.sidebar.collapsed', 'true')
    const { router } = setup('/', 'admin')
    expect(await screen.findByRole('button', { name: 'Mở rộng thanh bên' })).toBeInTheDocument()
    // Trang của tôi (admin) cũng có lối tắt "Nhân sự" → chỉ tìm trong menu điều hướng.
    const nav = screen.getByRole('navigation', { name: messages.shell.mainNav })
    await user.click(within(nav).getByRole('link', { name: 'Nhân sự' }))
    expect(router.state.location.pathname).toBe('/admin/users')
  })

  it('/admin/labels là trang Nhãn riêng, không chuyển hướng', async () => {
    const { router } = setup('/admin/labels', 'admin')
    expect(await screen.findByRole('heading', { level: 1, name: 'Nhãn' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin/labels')
  })

  it('/admin/settings là trang Story Point', async () => {
    setup('/admin/settings', 'admin')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Story Point' }),
    ).toBeInTheDocument()
  })

  it.each<Role>(['admin', 'ceo'])(
    '%s: nhóm Cấu hình mở ra Story Point, Nhãn, Trợ lý AI đúng thứ tự',
    async (role) => {
      const user = userEvent.setup()
      setup('/', role)
      const toggle = await screen.findByRole('button', { name: 'Cấu hình' })
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await user.click(toggle)
      const names = ['Story Point', 'Nhãn', 'Trợ lý AI']
      const links = await sidebarLinks()
      expect(links.filter((l) => names.includes(l))).toEqual(names)
    },
  )

  it.each<Role>(['manager', 'member'])('%s không có nhóm Cấu hình và Trợ lý AI', async (role) => {
    setup('/', role)
    const links = await sidebarLinks()
    expect(links).not.toContain('Trợ lý AI')
    expect(screen.queryByRole('button', { name: 'Cấu hình' })).not.toBeInTheDocument()
  })

  it('ở /admin/settings/ai chỉ mục Trợ lý AI sáng, Story Point thì không', async () => {
    setup('/admin/settings/ai', 'admin')
    expect(await screen.findByRole('link', { name: 'Trợ lý AI' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Story Point' })).not.toHaveAttribute('aria-current')
  })

  it('nhóm Cấu hình ẩn mục con không có quyền (chỉ org.manage → không có Story Point)', async () => {
    const user = userEvent.setup()
    const base = makeSession('admin')
    const session = {
      ...base,
      user: {
        ...base.user,
        permissions: base.user.permissions.filter((p) => p !== 'settings.manage'),
      },
    }
    const r = renderApp('/', 'admin', session)
    current = r.session
    await user.click(await screen.findByRole('button', { name: 'Cấu hình' }))
    const links = await sidebarLinks()
    expect(links).toContain('Nhãn')
    expect(links).not.toContain('Story Point')
    expect(links).not.toContain('Trợ lý AI')
  })

  it('nút thu gọn nổi ở mép phải thanh bên, nhãn đổi theo trạng thái', async () => {
    const user = userEvent.setup()
    setup('/', 'admin')
    const btn = await screen.findByRole('button', { name: messages.shell.collapse })
    expect(btn).toHaveClass('absolute', 'top-1/2', '-translate-y-1/2', 'rounded-full')
    // Nằm ngoài <aside> (aside cắt tràn) nhưng cạnh nó, trong cùng khung bọc.
    expect(btn.closest('aside')).toBeNull()
    await user.click(btn)
    expect(screen.getByRole('button', { name: messages.shell.expand })).toBe(btn)
  })

  it('mục đang chọn có aria-current, breadcrumb hiện tên mục', async () => {
    setup('/projects', 'manager')
    const link = await screen.findByRole('link', { name: 'Dự án' })
    expect(link).toHaveAttribute('aria-current', 'page')
    const crumb = screen.getByRole('navigation', { name: 'Vị trí hiện tại' })
    expect(within(crumb).getByText('Dự án')).toHaveAttribute('aria-current', 'page')
  })

  it('trang chủ chào theo buổi trong ngày, tên và vai trò', async () => {
    setup('/', 'member')
    expect(
      await screen.findByRole('heading', { name: /^Chào buổi (sáng|chiều|tối), Đỗ Thu Hà$/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('Bạn đang đăng nhập với vai trò Thành viên.')).toBeInTheDocument()
  })
})

describe('Đăng nhập [CF-01][UC01]', () => {
  it('câu "Chưa có tài khoản?" chỉ hiện một lần', async () => {
    setup('/login')
    await screen.findByRole('button', { name: 'Đăng nhập' })
    expect(screen.getAllByText(/Chưa có tài khoản\?/)).toHaveLength(1)
  })

  it('bỏ trống → báo lỗi dưới ô, không gọi API', async () => {
    const user = userEvent.setup()
    const login = vi.fn()
    server.use(mock.post(`${API}/api/v1/auth/login`, login))
    setup('/login')
    await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }))
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Vui lòng nhập email.')
    expect(screen.getByLabelText('Mật khẩu')).toHaveAccessibleDescription('Vui lòng nhập mật khẩu.')
    expect(login).not.toHaveBeenCalled()
  })

  it('sai mật khẩu → hiện thông báo của máy chủ, ở lại trang', async () => {
    const user = userEvent.setup()
    server.use(
      mock.post(`${API}/api/v1/auth/login`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'AUTH_INVALID_CREDENTIALS',
              message: 'Email hoặc mật khẩu không đúng',
            },
          },
          { status: 401 },
        ),
      ),
    )
    setup('/login')
    await user.type(await screen.findByLabelText('Email'), 'manager@worktrack.local')
    await user.type(screen.getByLabelText('Mật khẩu'), 'sai-mat-khau1')
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không đúng')
  })

  it('đúng → về trang next và sidebar theo vai trò', async () => {
    const user = userEvent.setup()
    server.use(
      mock.post(`${API}/api/v1/auth/login`, () => HttpResponse.json(makeSession('manager'))),
    )
    const { router } = setup(`/login?next=${encodeURIComponent('/reports')}`)
    await user.type(await screen.findByLabelText('Email'), 'manager@worktrack.local')
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123')
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/reports')
    })
    expect(await sidebarLinks()).toContain('Báo cáo hiệu suất')
  })

  it('next trỏ ra ngoài (//evil) → bị bỏ qua, về trang của tôi', async () => {
    const user = userEvent.setup()
    server.use(
      mock.post(`${API}/api/v1/auth/login`, () => HttpResponse.json(makeSession('member'))),
    )
    const { router } = setup(`/login?next=${encodeURIComponent('//evil.example')}`)
    await user.type(await screen.findByLabelText('Email'), 'member@worktrack.local')
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123')
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
  })

  it('đã đăng nhập mở /login → chuyển về trang của tôi', async () => {
    const { router } = setup('/login', 'ceo')
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
  })
})

describe('Đăng xuất [CF-01]', () => {
  it('đang đăng xuất → ẩn khung trang ngay, bấm dồn dập vẫn chỉ gọi API một lần', async () => {
    const user = userEvent.setup()
    let release: () => void = () => undefined
    const logout = vi.fn(
      () =>
        new Promise<HttpResponse<null>>((resolve) => {
          release = () => {
            resolve(new HttpResponse(null, { status: 204 }))
          }
        }),
    )
    server.use(mock.post(`${API}/api/v1/auth/logout`, logout))
    const { router } = setup('/', 'member')
    const button = await screen.findByRole('button', { name: 'Đăng xuất' })
    await user.dblClick(button)
    expect(await screen.findByRole('heading', { name: 'Đang đăng xuất' })).toBeInTheDocument()
    expect(button).not.toBeInTheDocument()
    expect(screen.queryByText('Đã đăng xuất')).not.toBeInTheDocument()
    await waitFor(() => {
      expect(logout).toHaveBeenCalled()
    })
    release()
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(logout).toHaveBeenCalledTimes(1)
  })

  it('bấm Đăng xuất → gọi API, toast, về /login', async () => {
    const user = userEvent.setup()
    const logout = vi.fn(() => new HttpResponse(null, { status: 204 }))
    server.use(mock.post(`${API}/api/v1/auth/logout`, logout))
    const { router } = setup('/', 'member')
    await user.click(await screen.findByRole('button', { name: 'Đăng xuất' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(logout).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Đã đăng xuất')).toBeInTheDocument()
  })
})

describe('Kích hoạt tài khoản [CF-01][UC02]', () => {
  it('chỉ có một tiêu đề trang (không lồng khung)', async () => {
    setup('/activate')
    await screen.findByRole('heading', { name: 'Thiếu liên kết đặt mật khẩu' })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('lỗi mạng khi kiểm tra liên kết → báo lỗi tải và cho thử lại', async () => {
    const user = userEvent.setup()
    let calls = 0
    server.use(
      mock.post(`${API}/api/v1/auth/activation/verify`, () => {
        calls++
        return calls === 1
          ? HttpResponse.error()
          : HttpResponse.json({
              email: 'ha.do@worktrack.local',
              fullName: 'Đỗ Thu Hà',
              purpose: 'activation',
            })
      }),
    )
    setup('/activate?token=tok-abc')
    await user.click(await screen.findByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Đỗ Thu Hà')).toBeInTheDocument()
  })

  it('thiếu token → báo thiếu liên kết, có nút về đăng nhập', async () => {
    setup('/activate')
    expect(
      await screen.findByRole('heading', { name: 'Thiếu liên kết đặt mật khẩu' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Về trang đăng nhập' })).toBeInTheDocument()
  })

  it('token hết hạn → hiện thông báo của máy chủ', async () => {
    server.use(
      mock.post(`${API}/api/v1/auth/activation/verify`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'AUTH_ACTIVATION_INVALID',
              message: 'Liên kết không hợp lệ hoặc đã hết hạn',
            },
          },
          { status: 400 },
        ),
      ),
    )
    setup('/activate?token=cu')
    expect(
      await screen.findByRole('heading', { name: 'Liên kết không dùng được' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Liên kết không hợp lệ hoặc đã hết hạn')).toBeInTheDocument()
  })

  it('token hợp lệ → xóa token khỏi URL, đặt mật khẩu, toast và về /login', async () => {
    const user = userEvent.setup()
    const activate = vi.fn<(body: unknown) => void>()
    server.use(
      mock.post(`${API}/api/v1/auth/activation/verify`, () =>
        HttpResponse.json({
          email: 'ha.do@worktrack.local',
          fullName: 'Đỗ Thu Hà',
          purpose: 'activation',
        }),
      ),
      mock.post(`${API}/api/v1/auth/activation`, async ({ request }) => {
        activate(await request.json())
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { router } = setup('/activate?token=tok-abc')
    expect(await screen.findByText('Đỗ Thu Hà')).toBeInTheDocument()
    expect(screen.getByText(/Tài khoản:/)).toHaveTextContent(
      'Tài khoản: Đỗ Thu Hà · ha.do@worktrack.local',
    )
    expect(router.state.location.search).toBe('')

    await user.type(screen.getByLabelText('Mật khẩu mới'), 'matkhau123')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'matkhau124')
    await user.click(screen.getByRole('button', { name: 'Kích hoạt tài khoản' }))
    expect(screen.getByLabelText('Nhập lại mật khẩu')).toHaveAccessibleDescription(
      'Hai mật khẩu chưa khớp.',
    )
    expect(activate).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Nhập lại mật khẩu'))
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'matkhau123')
    await user.click(screen.getByRole('button', { name: 'Kích hoạt tài khoản' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(activate).toHaveBeenCalledWith({ token: 'tok-abc', password: 'matkhau123' })
    expect(screen.getByText('Đã kích hoạt tài khoản. Vui lòng đăng nhập.')).toBeInTheDocument()
  })

  it('link đặt lại mật khẩu → chữ của màn đặt lại, không nhắc kích hoạt', async () => {
    const user = userEvent.setup()
    const submit = vi.fn<(body: unknown) => void>()
    server.use(
      mock.post(`${API}/api/v1/auth/activation/verify`, () =>
        HttpResponse.json({
          email: 'ha.do@worktrack.local',
          fullName: 'Đỗ Thu Hà',
          purpose: 'password_reset',
        }),
      ),
      mock.post(`${API}/api/v1/auth/activation`, async ({ request }) => {
        submit(await request.json())
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { router } = setup('/activate?token=tok-reset')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Đặt lại mật khẩu' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/kích hoạt/i)).not.toBeInTheDocument()
    expect(router.state.location.search).toBe('')

    await user.type(screen.getByLabelText('Mật khẩu mới'), 'matkhaumoi9')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'matkhaumoi9')
    await user.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(submit).toHaveBeenCalledWith({ token: 'tok-reset', password: 'matkhaumoi9' })
    expect(
      screen.getByText('Đã đặt lại mật khẩu. Vui lòng đăng nhập bằng mật khẩu mới.'),
    ).toBeInTheDocument()
  })
})
