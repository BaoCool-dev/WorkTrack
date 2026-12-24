import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { AdminUser, CatalogItem, Department } from '../model/types'

const org = messages.admin.org
const common = messages.common

let current: Session | undefined
function setup(path: string, role: Role = 'admin') {
  const r = renderApp(path, role)
  current = r.session
  return r
}
afterEach(() => {
  current?.dispose()
  current = undefined
})

const DEPARTMENTS: Department[] = [
  { id: 'd-1', name: 'Khối Kỹ thuật', parentId: null, memberCount: 3 },
  { id: 'd-2', name: 'Phòng Backend', parentId: 'd-1', memberCount: 2 },
  { id: 'd-3', name: 'Phòng Kinh doanh', parentId: null, memberCount: 0 },
]
const JOB_TITLES: CatalogItem[] = [
  { id: 'j-1', name: 'Lập trình viên', memberCount: 2 },
  { id: 'j-2', name: 'Kiểm thử viên', memberCount: 0 },
]
const SKILLS: CatalogItem[] = [
  { id: 's-1', name: 'Go', memberCount: 1 },
  { id: 's-2', name: 'React', memberCount: 0 },
]

function makeAdminUser(over: Partial<AdminUser> = {}): AdminUser {
  return {
    id: 'u-1',
    email: 'an.nguyen@worktrack.local',
    fullName: 'Nguyễn Văn An',
    role: 'member',
    status: 'active',
    lastLoginAt: null,
    createdAt: '2026-11-01T00:00:00Z',
    permissions: [],
    department: { id: 'd-2', name: 'Phòng Backend' },
    jobTitle: { id: 'j-1', name: 'Lập trình viên' },
    skills: [{ skillId: 's-1', name: 'Go', level: 'senior' }],
    ...over,
  }
}

const USERS: AdminUser[] = [
  makeAdminUser(),
  makeAdminUser({
    id: 'u-2',
    email: 'binh@worktrack.local',
    fullName: 'Trần Bình',
    role: 'manager',
    status: 'pending',
    department: null,
    jobTitle: null,
    skills: [],
  }),
  makeAdminUser({
    id: 'u-3',
    email: 'hung@worktrack.local',
    fullName: 'Phạm Quốc Hùng',
    role: 'ceo',
    department: null,
    jobTitle: null,
    skills: [],
  }),
]

interface Captured {
  userQueries: URLSearchParams[]
  bodies: { method: string; path: string; body: unknown }[]
}

/** Backend giả cho màn quản trị: ghi lại query và body để kiểm tra. */
function mockAdminApi(opts: { users?: AdminUser[]; total?: number } = {}): Captured {
  const captured: Captured = { userQueries: [], bodies: [] }
  const users = opts.users ?? USERS
  const record = async (request: Request, path: string) => {
    const text = await request.text()
    captured.bodies.push({
      method: request.method,
      path,
      body: text ? (JSON.parse(text) as unknown) : null,
    })
  }
  server.use(
    mock.get(`${API}/api/v1/users`, ({ request }) => {
      const q = new URL(request.url).searchParams
      captured.userQueries.push(q)
      const search = (q.get('search') ?? '').toLowerCase()
      const role = q.get('role')
      const items = users.filter(
        (u) => (!search || u.fullName.toLowerCase().includes(search)) && (!role || u.role === role),
      )
      return HttpResponse.json({
        items,
        page: Number(q.get('page')),
        pageSize: Number(q.get('pageSize')),
        total: opts.total ?? items.length,
      })
    }),
    mock.get(`${API}/api/v1/departments`, () => HttpResponse.json({ items: DEPARTMENTS })),
    mock.get(`${API}/api/v1/job-titles`, () => HttpResponse.json({ items: JOB_TITLES })),
    mock.get(`${API}/api/v1/skills`, () => HttpResponse.json({ items: SKILLS })),
    mock.post(`${API}/api/v1/users`, async ({ request }) => {
      await record(request, '/users')
      return HttpResponse.json(
        { user: makeAdminUser({ id: 'u-new' }), emailSent: true },
        { status: 201 },
      )
    }),
    mock.put(`${API}/api/v1/users/:id`, async ({ request, params }) => {
      await record(request, `/users/${String(params.id)}`)
      return HttpResponse.json(makeAdminUser())
    }),
    mock.put(`${API}/api/v1/users/:id/skills`, async ({ request, params }) => {
      await record(request, `/users/${String(params.id)}/skills`)
      return HttpResponse.json({ skills: [] })
    }),
    mock.post(`${API}/api/v1/users/:id/activation-email`, async ({ request, params }) => {
      await record(request, `/users/${String(params.id)}/activation-email`)
      return new HttpResponse(null, { status: 204 })
    }),
    mock.post(`${API}/api/v1/departments`, async ({ request }) => {
      await record(request, '/departments')
      return HttpResponse.json(
        { id: 'd-new', name: 'x', parentId: null, memberCount: 0 },
        { status: 201 },
      )
    }),
    mock.delete(`${API}/api/v1/departments/:id`, () =>
      HttpResponse.json(
        { error: { code: 'DEPARTMENT_HAS_CHILDREN', message: 'Phòng ban còn phòng ban con' } },
        { status: 409 },
      ),
    ),
    mock.post(`${API}/api/v1/job-titles`, async ({ request }) => {
      await record(request, '/job-titles')
      return HttpResponse.json({ id: 'j-new', name: 'x', memberCount: 0 }, { status: 201 })
    }),
    mock.delete(`${API}/api/v1/skills/:id`, async ({ request, params }) => {
      await record(request, `/skills/${String(params.id)}`)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return captured
}

const table = () => screen.findByRole('table', { name: 'Danh sách nhân sự' })
const rowOf = async (name: string) => {
  const t = await table()
  const cell = await within(t).findByText(name)
  const row = cell.closest('tr')
  if (!row) throw new Error(`không thấy dòng ${name}`)
  return within(row)
}
/** Mở menu "⋯" của một hàng; menu nằm ngoài bảng (portal) nên tìm trên toàn màn hình. */
const openMenu = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click((await rowOf(name)).getByRole('button', { name: `Thao tác khác ${name}` }))
  return within(screen.getByRole('menu'))
}

describe('Danh sách nhân sự [CF-02][B9]', () => {
  it('hiện họ tên, email, vai trò, phòng ban, chức danh, kỹ năng, trạng thái và tổng số', async () => {
    mockAdminApi()
    setup('/admin/users')
    expect(await screen.findByRole('heading', { level: 1, name: 'Nhân sự' })).toBeInTheDocument()
    const an = await rowOf('Nguyễn Văn An')
    expect(an.getByText('an.nguyen@worktrack.local')).toBeInTheDocument()
    expect(an.getByText('Thành viên')).toBeInTheDocument()
    expect(an.getByText('Phòng Backend')).toBeInTheDocument()
    expect(an.getByText('Lập trình viên')).toBeInTheDocument()
    expect(an.getByText(/Go · Cao cấp/)).toBeInTheDocument()
    expect(an.getByText('Đang hoạt động')).toBeInTheDocument()
    const binh = await rowOf('Trần Bình')
    expect(binh.getByText('Chờ kích hoạt')).toBeInTheDocument()
    expect(screen.getByText('3 nhân sự')).toBeInTheDocument()
  })

  it('tìm kiếm gửi search, lọc vai trò gửi role và về trang 1', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    await table()
    await user.type(screen.getByRole('searchbox', { name: 'Tìm kiếm nhân sự' }), 'bình')
    await waitFor(() => {
      expect(cap.userQueries.at(-1)?.get('search')).toBe('bình')
    })
    await user.selectOptions(screen.getByLabelText('Vai trò'), 'manager')
    await waitFor(() => {
      expect(cap.userQueries.at(-1)?.get('role')).toBe('manager')
    })
    expect(cap.userQueries.at(-1)?.get('page')).toBe('1')
    expect(cap.userQueries.at(-1)?.get('pageSize')).toBe('20')
  })

  it('phân trang: bấm Trang sau gửi page=2', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi({ total: 45 })
    setup('/admin/users')
    await table()
    expect(screen.getByText('Trang 1/3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Trang sau' }))
    await waitFor(() => {
      expect(cap.userQueries.at(-1)?.get('page')).toBe('2')
    })
  })

  it('chưa có ai → trạng thái rỗng; có bộ lọc mà không khớp → gợi ý xóa bộ lọc', async () => {
    const user = userEvent.setup()
    mockAdminApi({ users: [] })
    setup('/admin/users')
    expect(await screen.findByText('Chưa có nhân sự nào')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Tìm kiếm nhân sự' }), 'zzz')
    expect(await screen.findByText('Không có nhân sự phù hợp')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Xóa bộ lọc' })[0] as HTMLElement)
    expect(await screen.findByText('Chưa có nhân sự nào')).toBeInTheDocument()
  })

  it('lỗi tải danh sách → trạng thái lỗi kèm mã lỗi và nút thử lại', async () => {
    mockAdminApi()
    server.use(
      mock.get(`${API}/api/v1/users`, () =>
        HttpResponse.json(
          { error: { code: 'INTERNAL', message: 'Lỗi hệ thống' } },
          { status: 500 },
        ),
      ),
    )
    setup('/admin/users')
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('Không tải được danh sách nhân sự')).toBeInTheDocument()
    expect(within(alert).getByText(/INTERNAL/)).toBeInTheDocument()
    expect(within(alert).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
  })

  it('gộp Phòng ban và Chức danh vào một cột', async () => {
    mockAdminApi()
    setup('/admin/users')
    const an = await rowOf('Nguyễn Văn An')
    const headers = within(await table()).getAllByRole('columnheader')
    expect(headers.map((h) => h.textContent)).not.toContain('Chức danh')
    const cell = an.getByText('Phòng Backend').closest('td')
    expect(cell).toContainElement(an.getByText('Lập trình viên'))
  })

  it('kỹ năng: hiện 1 chip, bấm "+N" mở popover đủ danh sách, Esc đóng và trả focus', async () => {
    const user = userEvent.setup()
    mockAdminApi({
      users: [
        makeAdminUser({
          skills: [
            { skillId: 's-1', name: 'Go', level: 'senior' },
            { skillId: 's-2', name: 'React', level: 'senior' },
            { skillId: 's-3', name: 'SQL', level: 'senior' },
            { skillId: 's-4', name: 'Docker', level: 'senior' },
          ],
        }),
      ],
      total: 1,
    })
    setup('/admin/users')
    const an = await rowOf('Nguyễn Văn An')
    expect(an.getByText(/Go · Cao cấp/)).toBeInTheDocument()
    expect(an.queryByText(/React · Cao cấp/)).not.toBeInTheDocument()
    const more = an.getByRole('button', { name: '+3 kỹ năng khác của Nguyễn Văn An' })
    expect(more).toHaveTextContent('+3')
    await user.click(more)
    const popover = screen.getByRole('dialog', { name: 'Kỹ năng của Nguyễn Văn An' })
    expect(
      within(popover)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Go · Cao cấp', 'React · Cao cấp', 'SQL · Cao cấp', 'Docker · Cao cấp'])
    expect(await table()).not.toContainElement(popover)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(more).toHaveFocus()
  })
})

describe('Thêm / sửa nhân sự [CF-02]', () => {
  it('validate phía client: bỏ trống và email sai định dạng', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    await table()
    await user.click(screen.getByRole('button', { name: 'Thêm nhân sự' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Thêm nhân sự' }))
    await user.click(dialog.getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await dialog.findByText('Vui lòng nhập email.')).toBeInTheDocument()
    expect(dialog.getByText('Vui lòng nhập họ tên.')).toBeInTheDocument()
    await user.type(dialog.getByLabelText('Email'), 'khong-phai-email')
    await user.click(dialog.getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await dialog.findByText('Email chưa đúng định dạng.')).toBeInTheDocument()
    expect(cap.bodies).toHaveLength(0)
  })

  it('email trùng (409 USER_EMAIL_TAKEN) → báo vì sao + làm gì ngay dưới ô email', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    server.use(
      mock.post(`${API}/api/v1/users`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'USER_EMAIL_TAKEN',
              message:
                'Email này đã có tài khoản. Hãy tìm người đó trong Danh sách nhân sự hoặc dùng email khác.',
            },
          },
          { status: 409 },
        ),
      ),
    )
    setup('/admin/users')
    await table()
    await user.click(screen.getByRole('button', { name: 'Thêm nhân sự' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Thêm nhân sự' }))
    await user.type(dialog.getByLabelText('Email'), 'an.nguyen@worktrack.local')
    await user.type(dialog.getByLabelText('Họ tên'), 'Nguyễn Văn An')
    await user.click(dialog.getByRole('button', { name: 'Tạo tài khoản' }))
    const email = dialog.getByLabelText('Email')
    await waitFor(() => {
      expect(email).toHaveAccessibleDescription(
        'Email này đã có tài khoản. Hãy tìm người đó trong Danh sách nhân sự hoặc dùng email khác.',
      )
    })
    expect(email).toHaveAttribute('aria-invalid', 'true')
  })

  it('tạo thành công → gửi đúng body, đóng form và hiện toast', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    await table()
    await user.click(screen.getByRole('button', { name: 'Thêm nhân sự' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Thêm nhân sự' }))
    await user.type(dialog.getByLabelText('Email'), '  ha.do@worktrack.local ')
    await user.type(dialog.getByLabelText('Họ tên'), 'Đỗ Thu Hà')
    await user.selectOptions(dialog.getByLabelText('Vai trò'), 'manager')
    await user.selectOptions(dialog.getByLabelText('Phòng ban'), 'd-2')
    await user.click(dialog.getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await screen.findByText('Đã tạo tài khoản và gửi email kích hoạt')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(cap.bodies).toEqual([
      {
        method: 'POST',
        path: '/users',
        body: {
          email: 'ha.do@worktrack.local',
          fullName: 'Đỗ Thu Hà',
          role: 'manager',
          departmentId: 'd-2',
          jobTitleId: null,
        },
      },
    ])
  })

  it('Admin không thấy lựa chọn vai trò CEO; CEO thì thấy', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/users', 'admin')
    await table()
    await user.click(screen.getByRole('button', { name: 'Thêm nhân sự' }))
    let dialog = within(await screen.findByRole('dialog', { name: 'Thêm nhân sự' }))
    expect(dialog.queryByRole('option', { name: /CEO/ })).not.toBeInTheDocument()
    current?.dispose()
    current = undefined
    // dựng lại với vai trò CEO
    document.body.innerHTML = ''
    mockAdminApi()
    setup('/admin/users', 'ceo')
    await table()
    await user.click(screen.getByRole('button', { name: 'Thêm nhân sự' }))
    dialog = within(await screen.findByRole('dialog', { name: 'Thêm nhân sự' }))
    expect(dialog.getByRole('option', { name: /CEO/ })).toBeInTheDocument()
  })

  it('sửa: email chỉ đọc và không gửi email trong body PUT', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    const an = await rowOf('Nguyễn Văn An')
    await user.click(an.getByRole('button', { name: 'Sửa Nguyễn Văn An' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Sửa thông tin nhân sự' }))
    expect(dialog.getByLabelText('Email')).toBeDisabled()
    expect(dialog.getByLabelText('Phòng ban')).toHaveValue('d-2')
    const name = dialog.getByLabelText('Họ tên')
    await user.clear(name)
    await user.type(name, 'Nguyễn Văn Ân')
    await user.click(dialog.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText('Đã lưu thông tin nhân sự')).toBeInTheDocument()
    expect(cap.bodies).toEqual([
      {
        method: 'PUT',
        path: '/users/u-1',
        body: { fullName: 'Nguyễn Văn Ân', role: 'member', departmentId: 'd-2', jobTitleId: 'j-1' },
      },
    ])
  })

  it('cột Thao tác: chỉ có nút Sửa và "Thao tác khác", tooltip hiện ngay khi rê chuột', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/users', 'admin')
    const an = await rowOf('Nguyễn Văn An')
    expect(an.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Sửa Nguyễn Văn An',
      'Thao tác khác Nguyễn Văn An',
    ])
    const edit = an.getByRole('button', { name: 'Sửa Nguyễn Văn An' })
    expect(edit).not.toHaveAttribute('title')
    await user.hover(edit)
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent('Sửa')
    await user.unhover(edit)
    expect(screen.queryByRole('tooltip', { hidden: true })).not.toBeInTheDocument()
  })

  it('hàng không có thao tác nào: ẩn cả hai nút nhưng vẫn giữ đủ 2 ô trống', async () => {
    mockAdminApi()
    setup('/admin/users', 'admin')
    const ceo = await rowOf('Phạm Quốc Hùng')
    expect(ceo.queryByRole('button', { name: /^(Sửa|Thao tác khác)/ })).not.toBeInTheDocument()
    const slots = ceo.getAllByRole('cell').at(-1)?.firstElementChild
    expect(slots?.children).toHaveLength(2)
  })

  it('menu "⋯": đi bằng phím mũi tên, Esc hoặc bấm ra ngoài thì đóng và trả focus về nút', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/users', 'admin')
    const more = (await rowOf('Nguyễn Văn An')).getByRole('button', { name: /^Thao tác khác/ })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    const menu = await openMenu(user, 'Nguyễn Văn An')
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(await table()).not.toContainElement(screen.getByRole('menu'))
    expect(menu.getByRole('menuitem', { name: 'Kỹ năng' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(menu.getByRole('menuitem', { name: 'Gửi link đặt lại mật khẩu' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(menu.getByRole('menuitem', { name: 'Khóa' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(menu.getByRole('menuitem', { name: 'Kỹ năng' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(more).toHaveFocus()

    await openMenu(user, 'Nguyễn Văn An')
    await user.click(document.body)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(more).toHaveFocus()
  })

  it('nút Thêm nhân sự nằm cùng hàng với ô tìm kiếm và bộ lọc', async () => {
    mockAdminApi()
    setup('/admin/users')
    await table()
    const toolbar = screen.getByRole('group', { name: 'Tìm kiếm và lọc nhân sự' })
    const add = screen.getByRole('button', { name: 'Thêm nhân sự' })
    expect(toolbar).toContainElement(screen.getByRole('searchbox'))
    expect(toolbar).toContainElement(add)
    // Cùng nhóm với các ô lọc: màn hẹp thì xuống dòng cùng nhau, nút không đứng riêng.
    expect(add.parentElement).toContainElement(screen.getByLabelText('Vai trò'))
    expect(add).toHaveClass('ml-auto')
  })

  it('nút "Xóa lọc (N)": ẩn khi chưa lọc, đếm cả ô tìm kiếm, bấm thì về mặc định', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    await table()
    const clearButton = () => screen.queryByRole('button', { name: /^Xóa lọc/ })
    const role = screen.getByLabelText('Vai trò')
    expect(clearButton()).not.toBeInTheDocument()
    expect(role).not.toHaveClass('bg-accent-subtle')

    await user.selectOptions(role, 'manager')
    expect(clearButton()).toHaveAccessibleName('Xóa lọc (1)')
    expect(role).toHaveClass('bg-accent-subtle', 'border-accent/60')
    expect(role).toHaveAttribute('title', messages.roles.manager)

    await user.type(screen.getByRole('searchbox'), 'bình')
    expect(clearButton()).toHaveAccessibleName('Xóa lọc (2)')
    await user.selectOptions(role, '')
    expect(clearButton()).toHaveAccessibleName('Xóa lọc (1)')

    await user.click(screen.getByRole('button', { name: 'Xóa lọc (1)' }))
    expect(clearButton()).not.toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toHaveValue('')
    await waitFor(() => {
      expect(cap.userQueries.at(-1)?.get('search') ?? '').toBe('')
    })
  })

  it('Admin không có nút Sửa ở dòng của CEO', async () => {
    mockAdminApi()
    setup('/admin/users', 'admin')
    const ceo = await rowOf('Phạm Quốc Hùng')
    expect(ceo.queryByRole('button', { name: /^Sửa/ })).not.toBeInTheDocument()
  })

  it('gửi lại email kích hoạt cho tài khoản chờ kích hoạt', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    const menu = await openMenu(user, 'Trần Bình')
    await user.click(menu.getByRole('menuitem', { name: 'Gửi lại email kích hoạt' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(await screen.findByText('Đã gửi lại email kích hoạt')).toBeInTheDocument()
    expect(cap.bodies[0]?.path).toBe('/users/u-2/activation-email')
  })

  it('gửi lại kích hoạt thất bại → dải lỗi (role=alert), không dùng toast', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    server.use(
      mock.post(`${API}/api/v1/users/:id/activation-email`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'MAIL_SEND_FAILED',
              message: 'Không gửi được email, vui lòng thử lại sau.',
            },
          },
          { status: 502 },
        ),
      ),
    )
    setup('/admin/users')
    const menu = await openMenu(user, 'Trần Bình')
    await user.click(menu.getByRole('menuitem', { name: 'Gửi lại email kích hoạt' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Không gửi được email')
  })
})

describe('Hồ sơ kỹ năng [CF-02]', () => {
  it('thêm kỹ năng, chọn mức độ rồi lưu → PUT danh sách đầy đủ', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    const menu = await openMenu(user, 'Nguyễn Văn An')
    await user.click(menu.getByRole('menuitem', { name: 'Kỹ năng' }))
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Hồ sơ kỹ năng — Nguyễn Văn An' }),
    )
    // Kỹ năng đã có không xuất hiện lại trong ô chọn thêm.
    const picker = dialog.getByLabelText('Chọn kỹ năng')
    expect(within(picker).queryByRole('option', { name: 'Go' })).not.toBeInTheDocument()
    await user.selectOptions(picker, 's-2')
    await user.click(dialog.getByRole('button', { name: 'Thêm kỹ năng' }))
    await user.selectOptions(dialog.getByLabelText('Mức độ React'), 'intermediate')
    await user.click(dialog.getByRole('button', { name: 'Lưu hồ sơ kỹ năng' }))
    expect(await screen.findByText('Đã lưu hồ sơ kỹ năng')).toBeInTheDocument()
    expect(cap.bodies).toEqual([
      {
        method: 'PUT',
        path: '/users/u-1/skills',
        body: {
          skills: [
            { skillId: 's-1', level: 'senior' },
            { skillId: 's-2', level: 'intermediate' },
          ],
        },
      },
    ])
  })
})

describe('Phòng ban, chức danh, kỹ năng [CF-02]', () => {
  it('cây phòng ban: cấp 1 mở sẵn; nút mũi tên thu gọn / mở phòng ban con (aria-expanded)', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/users?tab=departments')
    const tree = within(await screen.findByRole('table', { name: 'Cây phòng ban' }))
    expect(tree.getByText('Phòng Backend')).toBeInTheDocument()
    const collapse = tree.getByRole('button', { name: 'Thu gọn phòng ban con của Khối Kỹ thuật' })
    expect(collapse).toHaveAttribute('aria-expanded', 'true')
    await user.click(collapse)
    expect(tree.queryByText('Phòng Backend')).not.toBeInTheDocument()
    const expand = tree.getByRole('button', { name: 'Mở phòng ban con của Khối Kỹ thuật' })
    expect(expand).toHaveAttribute('aria-expanded', 'false')
    await user.click(expand)
    expect(tree.getByText('Phòng Backend')).toBeInTheDocument()
    // Phòng ban không có con thì không có nút mũi tên.
    expect(tree.queryByRole('button', { name: /phòng ban con của Phòng Kinh doanh/ })).toBeNull()
    // Phòng ban lá có icon Users không nền; phòng ban có con có icon Building2 trong ô nền accent.
    const row = (name: string) => within(tree.getByText(name).closest('tr') as HTMLElement)
    expect(row('Phòng Kinh doanh').getByTestId('leaf-icon')).toBeInTheDocument()
    expect(row('Khối Kỹ thuật').queryByTestId('leaf-icon')).toBeNull()
    expect(row('Khối Kỹ thuật').getByTestId('parent-icon')).toBeInTheDocument()
    // Chip "N người": phòng có con hiện TỔNG (3 trực tiếp + 2 ở Phòng Backend), title tách rõ.
    expect(row('Khối Kỹ thuật').getByText('5 người')).toHaveAttribute(
      'title',
      '3 người trực tiếp, 2 người ở các phòng con',
    )
    expect(row('Phòng Backend').getByText('2 người')).toBeInTheDocument()
    expect(row('Phòng Kinh doanh').getByText('0 người')).toBeInTheDocument()
    // Phòng ban con (cấp 2) có một đường dẫn dọc nối lên cha; cấp 1 thì không.
    expect(row('Phòng Backend').getAllByTestId('tree-guide')).toHaveLength(1)
    expect(row('Khối Kỹ thuật').queryByTestId('tree-guide')).toBeNull()
  })
  it('cây phòng ban: con nằm dưới cha; thêm phòng ban con gửi parentId', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users?tab=departments')
    const tree = await screen.findByRole('table', { name: 'Cây phòng ban' })
    const names = within(tree)
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0]?.textContent)
    // Ô đầu gồm tên phòng + chip số người.
    expect(names).toEqual([
      'Khối Kỹ thuật5 người',
      'Phòng Backend2 người',
      'Phòng Kinh doanh0 người',
    ])
    const row = within(within(tree).getByText('Khối Kỹ thuật').closest('tr') as HTMLElement)
    expect(row.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Thu gọn phòng ban con của Khối Kỹ thuật',
      'Thêm phòng con cho Khối Kỹ thuật',
      'Đổi tên phòng Khối Kỹ thuật',
      'Xóa phòng Khối Kỹ thuật',
    ])
    // Tên đã có chữ "Phòng" thì không lặp lại.
    expect(within(tree).getByRole('button', { name: 'Xóa Phòng Backend' })).toBeInTheDocument()
    await user.click(row.getByRole('button', { name: 'Thêm phòng con cho Khối Kỹ thuật' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Thêm phòng ban' }))
    expect(dialog.getByLabelText('Phòng ban cha')).toHaveValue('d-1')
    await user.type(dialog.getByLabelText('Tên'), 'Phòng Frontend')
    await user.click(dialog.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã thêm')).toBeInTheDocument()
    expect(cap.bodies).toEqual([
      { method: 'POST', path: '/departments', body: { name: 'Phòng Frontend', parentId: 'd-1' } },
    ])
  })

  it('xóa phòng ban còn phòng ban con → khóa nút Xóa và nêu lý do, không gửi request', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    const deletes: string[] = []
    server.use(
      mock.delete(`${API}/api/v1/departments/:id`, ({ params }) => {
        deletes.push(String(params.id))
        return new HttpResponse(null, { status: 204 })
      }),
    )
    setup('/admin/users?tab=departments')
    const tree = await screen.findByRole('table', { name: 'Cây phòng ban' })
    const row = within(within(tree).getByText('Khối Kỹ thuật').closest('tr') as HTMLElement)
    await user.click(row.getByRole('button', { name: 'Xóa phòng Khối Kỹ thuật' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Xóa “Khối Kỹ thuật”?' }))
    expect(dialog.getByText(org.departmentHasChildren('1'))).toBeVisible()
    expect(dialog.queryByText(org.confirmDelete)).toBeNull()
    expect(dialog.getByRole('button', { name: 'Xóa' })).toBeDisabled()
    expect(deletes).toEqual([])
  })

  it('xóa phòng ban không có con nhưng còn nhân sự → khóa nút Xóa và nêu số người', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/users?tab=departments')
    const tree = await screen.findByRole('table', { name: 'Cây phòng ban' })
    const row = within(within(tree).getByText('Phòng Backend').closest('tr') as HTMLElement)
    await user.click(row.getByRole('button', { name: 'Xóa Phòng Backend' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Xóa “Phòng Backend”?' }))
    expect(dialog.getByText(org.departmentHasMembers('2'))).toBeVisible()
    expect(dialog.getByRole('button', { name: 'Xóa' })).toBeDisabled()
  })

  it('xóa phòng ban trống: hỏi "không hoàn tác"; server vẫn từ chối (dữ liệu cũ) thì hiện lý do, giữ hộp', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/users?tab=departments')
    const tree = await screen.findByRole('table', { name: 'Cây phòng ban' })
    const row = within(within(tree).getByText('Phòng Kinh doanh').closest('tr') as HTMLElement)
    await user.click(row.getByRole('button', { name: 'Xóa Phòng Kinh doanh' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Xóa “Phòng Kinh doanh”?' }))
    expect(dialog.getByText(org.confirmDelete)).toBeVisible()
    await user.click(dialog.getByRole('button', { name: 'Xóa' }))
    expect(await dialog.findByText('Phòng ban còn phòng ban con')).toBeInTheDocument()
  })

  it('sửa phòng ban: không chọn được chính nó hay phòng ban con làm cha', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/users?tab=departments')
    const tree = await screen.findByRole('table', { name: 'Cây phòng ban' })
    const row = within(within(tree).getByText('Khối Kỹ thuật').closest('tr') as HTMLElement)
    await user.click(row.getByRole('button', { name: 'Đổi tên phòng Khối Kỹ thuật' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Sửa phòng ban' }))
    const parent = within(dialog.getByLabelText('Phòng ban cha'))
    expect(parent.queryByRole('option', { name: /Khối Kỹ thuật/ })).not.toBeInTheDocument()
    expect(parent.queryByRole('option', { name: /Phòng Backend/ })).not.toBeInTheDocument()
    expect(parent.getByRole('option', { name: /Phòng Kinh doanh/ })).toBeInTheDocument()
  })

  it('thêm chức danh; tên trùng (409) báo ngay dưới ô tên', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users?tab=job-titles')
    await screen.findByRole('table', { name: 'Danh sách chức danh' })
    await user.click(screen.getByRole('button', { name: 'Thêm chức danh' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Thêm chức danh' }))
    await user.type(dialog.getByLabelText('Tên'), 'Business Analyst')
    await user.click(dialog.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã thêm')).toBeInTheDocument()
    expect(cap.bodies).toEqual([
      { method: 'POST', path: '/job-titles', body: { name: 'Business Analyst' } },
    ])

    server.use(
      mock.post(`${API}/api/v1/job-titles`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'JOB_TITLE_NAME_TAKEN',
              message: 'Đã có chức danh này (không phân biệt hoa thường). Hãy dùng tên khác.',
            },
          },
          { status: 409 },
        ),
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Thêm chức danh' }))
    const again = within(await screen.findByRole('dialog', { name: 'Thêm chức danh' }))
    await user.type(again.getByLabelText('Tên'), 'Lập trình viên')
    await user.click(again.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => {
      expect(again.getByLabelText('Tên')).toHaveAccessibleDescription(
        'Đã có chức danh này (không phân biệt hoa thường). Hãy dùng tên khác.',
      )
    })
  })

  it('xóa kỹ năng sau khi xác nhận', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users?tab=skills')
    const list = await screen.findByRole('table', { name: 'Danh mục kỹ năng' })
    const row = within(within(list).getByText('React').closest('tr') as HTMLElement)
    expect(row.getByRole('button', { name: 'Đổi tên React' })).toBeInTheDocument()
    const removeButton = row.getByRole('button', { name: 'Xóa React' })
    await user.hover(removeButton)
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent('Xóa React')
    await user.click(removeButton)
    const dialog = within(await screen.findByRole('dialog', { name: 'Xóa “React”?' }))
    await user.click(dialog.getByRole('button', { name: 'Xóa' }))
    expect(await screen.findByText('Đã xóa')).toBeInTheDocument()
    expect(cap.bodies).toEqual([{ method: 'DELETE', path: '/skills/s-2', body: null }])
  })

  it('mỗi danh mục là một mục sidebar riêng; bấm "Kỹ năng" mở /admin/skills', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    const { router } = setup('/admin/users')
    await table()
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' })
    await user.click(within(nav).getByRole('link', { name: 'Kỹ năng' }))
    expect(router.state.location.pathname).toBe('/admin/skills')
    expect(await screen.findByRole('table', { name: 'Danh mục kỹ năng' })).toBeInTheDocument()
  })

  it('đường dẫn cũ /admin/users?tab=departments chuyển sang /admin/departments', async () => {
    mockAdminApi()
    const { router } = setup('/admin/users?tab=departments')
    expect(await screen.findByRole('table', { name: 'Cây phòng ban' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin/departments')
  })

  it.each([
    ['/admin/users', 'Nhân sự'],
    ['/admin/departments', 'Phòng ban'],
    ['/admin/job-titles', 'Chức danh'],
    ['/admin/skills', 'Kỹ năng'],
    ['/admin/labels', 'Nhãn'],
    ['/admin/settings', 'Story Point'],
  ])('trang %s chỉ có tiêu đề "%s", không có dòng mô tả', async (path, title) => {
    mockAdminApi()
    setup(path)
    const heading = await screen.findByRole('heading', { level: 1, name: title })
    expect(heading.closest('header')?.querySelector('p')).toBeNull()
  })
})

describe('Validation và hộp xác nhận (chốt 16/12/2026)', () => {
  it('xóa chức danh đang gán cho người → khóa nút Xóa và nêu số người', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/job-titles')
    const list = await screen.findByRole('table', { name: 'Danh sách chức danh' })
    const row = within(within(list).getByText('Lập trình viên').closest('tr') as HTMLElement)
    await user.click(row.getByRole('button', { name: 'Xóa Lập trình viên' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Xóa “Lập trình viên”?' }))
    expect(dialog.getByText(org.jobTitleInUse('2'))).toBeVisible()
    expect(dialog.getByRole('button', { name: 'Xóa' })).toBeDisabled()
  })

  it('xóa kỹ năng đang có trong hồ sơ → khóa nút Xóa và nêu số người', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/skills')
    const list = await screen.findByRole('table', { name: 'Danh mục kỹ năng' })
    const row = within(within(list).getByText('Go').closest('tr') as HTMLElement)
    await user.click(row.getByRole('button', { name: 'Xóa Go' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Xóa “Go”?' }))
    expect(dialog.getByText(org.skillInUse('1'))).toBeVisible()
    expect(dialog.getByRole('button', { name: 'Xóa' })).toBeDisabled()
  })

  it('tên 101 ký tự bị chặn ở client; 100 ký tự có dấu (đếm theo ký tự) thì gửi được', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/job-titles')
    await screen.findByRole('table', { name: 'Danh sách chức danh' })
    await user.click(screen.getByRole('button', { name: 'Thêm chức danh' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Thêm chức danh' }))
    const input = dialog.getByLabelText('Tên')
    await user.type(input, 'a'.repeat(101))
    await user.click(dialog.getByRole('button', { name: 'Lưu' }))
    expect(await dialog.findByText(org.nameTooLong)).toBeInTheDocument()
    expect(cap.bodies).toEqual([])

    await user.clear(input)
    await user.type(input, 'ệ'.repeat(100))
    await user.click(dialog.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã thêm')).toBeInTheDocument()
    expect(cap.bodies).toEqual([
      { method: 'POST', path: '/job-titles', body: { name: 'ệ'.repeat(100) } },
    ])
  })

  it('NameDialog: chưa sửa thì Hủy đóng ngay; đã sửa thì hỏi "Bỏ thay đổi chưa lưu?"', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/job-titles')
    await screen.findByRole('table', { name: 'Danh sách chức danh' })

    await user.click(screen.getByRole('button', { name: 'Thêm chức danh' }))
    let dialog = within(await screen.findByRole('dialog', { name: 'Thêm chức danh' }))
    await user.click(dialog.getByRole('button', { name: common.cancel }))
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Thêm chức danh' }))
    dialog = within(await screen.findByRole('dialog', { name: 'Thêm chức danh' }))
    await user.type(dialog.getByLabelText('Tên'), 'Tester')
    await user.click(dialog.getByRole('button', { name: common.cancel }))
    const ask = within(await screen.findByRole('dialog', { name: common.discardTitle }))
    await user.click(ask.getByRole('button', { name: common.keepEditing }))
    dialog = within(await screen.findByRole('dialog', { name: 'Thêm chức danh' }))
    expect(dialog.getByLabelText('Tên')).toHaveValue('Tester')

    await user.keyboard('{Escape}')
    const again = within(await screen.findByRole('dialog', { name: common.discardTitle }))
    await user.click(again.getByRole('button', { name: common.discard }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('UserForm: sửa dở bấm Hủy thì hỏi; "Bỏ thay đổi" đóng mà không gửi gì', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    const an = await rowOf('Nguyễn Văn An')
    await user.click(an.getByRole('button', { name: 'Sửa Nguyễn Văn An' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Sửa thông tin nhân sự' }))
    await user.type(dialog.getByLabelText('Họ tên'), ' B')
    await user.click(dialog.getByRole('button', { name: common.cancel }))
    const ask = within(await screen.findByRole('dialog', { name: common.discardTitle }))
    await user.click(ask.getByRole('button', { name: common.discard }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(cap.bodies).toEqual([])
  })

  function mockImpact(impact: {
    managedProjects: { id: string; name: string; status: string }[]
    memberProjectCount: number
    openTaskCount: number
  }) {
    const calls: string[] = []
    server.use(
      mock.get(`${API}/api/v1/users/:id/impact`, ({ params }) => {
        calls.push(String(params.id))
        return HttpResponse.json(impact)
      }),
    )
    return calls
  }

  it('đổi vai trò người đang ở dự án → hỏi xác nhận, "Quay lại" không gửi, "Đổi vai trò" thì lưu', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    const calls = mockImpact({ managedProjects: [], memberProjectCount: 2, openTaskCount: 1 })
    setup('/admin/users')
    const an = await rowOf('Nguyễn Văn An')
    await user.click(an.getByRole('button', { name: 'Sửa Nguyễn Văn An' }))
    const form = within(await screen.findByRole('dialog', { name: 'Sửa thông tin nhân sự' }))
    await user.selectOptions(form.getByLabelText('Vai trò'), 'manager')
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }))

    const title = messages.admin.userForm.roleChangeTitle(
      'Nguyễn Văn An',
      messages.roles.member,
      messages.roles.manager,
    )
    let ask = within(await screen.findByRole('dialog', { name: title }))
    expect(calls).toEqual(['u-1'])
    expect(ask.getByText(messages.admin.userForm.roleChangeProjects('2'))).toBeVisible()
    // Không phụ trách dự án nào → không có khung cảnh báo.
    expect(ask.queryByText(/Đang phụ trách/)).toBeNull()
    await user.click(ask.getByRole('button', { name: messages.admin.userForm.roleChangeBack }))
    expect(await screen.findByRole('dialog', { name: 'Sửa thông tin nhân sự' })).toBeVisible()
    expect(cap.bodies).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    ask = within(await screen.findByRole('dialog', { name: title }))
    await user.click(ask.getByRole('button', { name: messages.admin.userForm.roleChangeConfirm }))
    expect(await screen.findByText('Đã lưu thông tin nhân sự')).toBeInTheDocument()
    expect(cap.bodies).toEqual([
      {
        method: 'PUT',
        path: '/users/u-1',
        body: {
          fullName: 'Nguyễn Văn An',
          role: 'manager',
          departmentId: 'd-2',
          jobTitleId: 'j-1',
        },
      },
    ])
  })

  it('đổi vai trò người không ở dự án nào → lưu thẳng, không hỏi', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    const calls = mockImpact({ managedProjects: [], memberProjectCount: 0, openTaskCount: 0 })
    setup('/admin/users')
    const an = await rowOf('Nguyễn Văn An')
    await user.click(an.getByRole('button', { name: 'Sửa Nguyễn Văn An' }))
    const form = within(await screen.findByRole('dialog', { name: 'Sửa thông tin nhân sự' }))
    await user.selectOptions(form.getByLabelText('Vai trò'), 'manager')
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText('Đã lưu thông tin nhân sự')).toBeInTheDocument()
    expect(calls).toEqual(['u-1'])
    expect(cap.bodies).toHaveLength(1)
  })

  it('không đổi vai trò → không gọi API ảnh hưởng, lưu thẳng', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    const calls = mockImpact({ managedProjects: [], memberProjectCount: 5, openTaskCount: 0 })
    setup('/admin/users')
    const an = await rowOf('Nguyễn Văn An')
    await user.click(an.getByRole('button', { name: 'Sửa Nguyễn Văn An' }))
    const form = within(await screen.findByRole('dialog', { name: 'Sửa thông tin nhân sự' }))
    await user.type(form.getByLabelText('Họ tên'), ' B')
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText('Đã lưu thông tin nhân sự')).toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('hạ Manager đang phụ trách dự án → nêu tên dự án, vẫn cho đổi', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    mockImpact({
      managedProjects: [
        { id: 'p-1', name: 'Cổng thông tin khách hàng', status: 'in_progress' },
        { id: 'p-2', name: 'Tích hợp VNPay', status: 'new' },
        // Dự án đã đóng không nhắc khi đổi vai trò.
        { id: 'p-3', name: 'Website cũ', status: 'cancelled' },
      ],
      memberProjectCount: 2,
      openTaskCount: 0,
    })
    setup('/admin/users')
    const binh = await rowOf('Trần Bình')
    await user.click(binh.getByRole('button', { name: 'Sửa Trần Bình' }))
    const form = within(await screen.findByRole('dialog', { name: 'Sửa thông tin nhân sự' }))
    await user.selectOptions(form.getByLabelText('Vai trò'), 'member')
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }))
    const ask = within(
      await screen.findByRole('dialog', {
        name: messages.admin.userForm.roleChangeTitle(
          'Trần Bình',
          messages.roles.manager,
          messages.roles.member,
        ),
      }),
    )
    expect(ask.getByText('Đang phụ trách 2 dự án')).toBeVisible()
    expect(ask.getAllByRole('listitem').map((i) => i.textContent)).toEqual([
      'Cổng thông tin khách hàng',
      'Tích hợp VNPay',
    ])
    expect(
      ask.getByText('Trước khi đổi vai trò, hãy chuyển các dự án này: menu ⋯ → Chuyển dự án.'),
    ).toBeVisible()
    await user.click(ask.getByRole('button', { name: messages.admin.userForm.roleChangeConfirm }))
    expect(await screen.findByText('Đã lưu thông tin nhân sự')).toBeInTheDocument()
    expect(cap.bodies).toHaveLength(1)
  })
})

describe('Chỗ dễ lúng túng ở màn Nhân sự (24/12, L3 và SUS)', () => {
  it('tài khoản Chờ kích hoạt: mục Khóa bị khóa kèm lý do, bấm không mở hộp thoại', async () => {
    const user = userEvent.setup()
    mockAdminApi()
    setup('/admin/users', 'admin')
    const menu = await openMenu(user, 'Trần Bình')
    const lock = menu.getByRole('menuitem', { name: 'Khóa' })
    expect(lock).toHaveAttribute('aria-disabled', 'true')
    expect(lock).toHaveAccessibleDescription(
      'Tài khoản chưa kích hoạt nên chưa đăng nhập được, không cần khóa.',
    )
    await user.click(lock)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('tạo tài khoản rồi gắn kỹ năng ngay, không phải tìm trong menu', async () => {
    const user = userEvent.setup()
    const cap = mockAdminApi()
    setup('/admin/users')
    await table()
    await user.click(screen.getByRole('button', { name: 'Thêm nhân sự' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Thêm nhân sự' }))
    await user.type(dialog.getByLabelText('Email'), 'an@worktrack.local')
    await user.type(dialog.getByLabelText('Họ tên'), 'Nguyễn Văn An')
    await user.click(dialog.getByRole('button', { name: 'Tạo và gắn kỹ năng' }))
    const skills = within(
      await screen.findByRole('dialog', {
        name: messages.admin.skillForm.title('Nguyễn Văn An'),
      }),
    )
    await user.click(skills.getByRole('button', { name: messages.admin.skillForm.save }))
    await waitFor(() => {
      expect(cap.bodies.map((b) => b.path)).toEqual(['/users', '/users/u-new/skills'])
    })
  })
})
