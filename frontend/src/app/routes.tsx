import type { ReactNode } from 'react'
import type { RouteObject } from 'react-router'
import { RequireAccess, RequireAuth } from '@/features/auth'
import { ActivatePage } from '@/pages/ActivatePage'
import {
  AdminAiSettingsPage,
  AdminDepartmentsPage,
  AdminJobTitlesPage,
  AdminLabelsPage,
  AdminSettingsPage,
  AdminSkillsPage,
  AdminUsersPage,
} from '@/pages/AdminUsersPage'
import { CompanyPage } from '@/pages/CompanyPage'
import { HomePage } from '@/pages/HomePage'
import { LoginPage } from '@/pages/LoginPage'
import { MyTasksPage } from '@/pages/MyTasksPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { ProjectDetailPage } from '@/pages/ProjectDetailPage'
import { ProjectsPage } from '@/pages/ProjectsPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { AppLayout } from './layout/AppLayout'
import { MENU_PAGES } from './layout/menu'

// Route đã có màn thật; phần còn lại của menu vẫn là trang giữ chỗ.
const PAGES: Record<string, ReactNode> = {
  '/admin/users': <AdminUsersPage />,
  '/admin/departments': <AdminDepartmentsPage />,
  '/admin/job-titles': <AdminJobTitlesPage />,
  '/admin/skills': <AdminSkillsPage />,
  '/admin/settings': <AdminSettingsPage />,
  '/admin/labels': <AdminLabelsPage />,
  '/admin/settings/ai': <AdminAiSettingsPage />,
  '/projects': <ProjectsPage />,
  '/my-tasks': <MyTasksPage />,
  '/reports': <ReportsPage />,
  '/company': <CompanyPage />,
}

// Trang con dùng chung guard với mục menu cha.
const SUB_PAGES: Record<string, RouteObject[]> = {
  '/projects': [{ path: '/projects/:projectId', element: <ProjectDetailPage /> }],
}

// Tách khỏi router.tsx để test dựng bằng createMemoryRouter(routes).
export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/activate', element: <ActivatePage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage /> },
          // Guard dùng chung luật với sidebar (menu.ts) — gõ thẳng URL cũng bị chặn ở UI;
          // backend vẫn là nơi chặn thật.
          ...MENU_PAGES.filter((m) => m.path !== '/').map((m): RouteObject => ({
            element: <RequireAccess rule={m.access} />,
            children: [
              { path: m.path, element: PAGES[m.path] ?? <PlaceholderPage title={m.label} /> },
              ...(SUB_PAGES[m.path] ?? []),
            ],
          })),
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
