import { http as mock, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

export const API = 'http://localhost:8080'

const EMPTY_PAGE = { items: [], page: 1, pageSize: 20, total: 0 }

/**
 * Máy chủ MSW dùng chung cho mọi test; mỗi test tự khai báo handler bằng server.use().
 * Handler khởi tạo ở đây là mặc định: resetHandlers() giữ lại, server.use() trong test đè lên.
 */
export const server = setupServer(
  // Chuông thông báo ở Topbar (CF-07) gọi trên mọi trang đã đăng nhập.
  mock.get(`${API}/api/v1/me/notifications/unread-count`, () => HttpResponse.json({ count: 0 })),
  // Khối "Giờ của tôi tuần này" ở Sidebar (CF-10) với Manager/Member.
  mock.get(`${API}/api/v1/me/week-hours`, () =>
    HttpResponse.json({
      from: '2026-11-23',
      to: '2026-11-29',
      loggedMinutes: 0,
      targetMinutes: 2400,
    }),
  ),
  // "Trang của tôi" (S03) gọi các API này khi test nào đó mở trang chủ; mặc định trả rỗng.
  mock.get(`${API}/api/v1/me/tasks`, () => HttpResponse.json(EMPTY_PAGE)),
  mock.get(`${API}/api/v1/projects`, () => HttpResponse.json(EMPTY_PAGE)),
  mock.get(`${API}/api/v1/users`, () => HttpResponse.json(EMPTY_PAGE)),
  mock.get(`${API}/api/v1/departments`, () => HttpResponse.json({ items: [] })),
  // Thẻ Giờ ở báo cáo/Dashboard công ty đọc hệ số "1 Story Point = X giờ".
  mock.get(`${API}/api/v1/settings`, () =>
    HttpResponse.json({
      storyPointHours: 4,
      updatedAt: '2026-11-01T00:00:00Z',
      runningProjectCount: 0,
    }),
  ),
  // Chip nhãn trên thẻ/bảng việc đọc danh sách nhãn dự án để gán màu theo thứ tự (19/12).
  mock.get(`${API}/api/v1/projects/:projectId/labels`, () => HttpResponse.json({ items: [] })),
  // CF-13: trang báo cáo đọc danh sách chu kỳ để chọn mặc định; mặc định dự án chưa có chu kỳ.
  mock.get(`${API}/api/v1/projects/:projectId/sprints`, () => HttpResponse.json({ items: [] })),
)
