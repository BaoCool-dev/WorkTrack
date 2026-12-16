import type { ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { AdminOrgView, AdminPageShell } from '@/features/admin'
import { AiSettingsPanel } from '@/features/ai'
import { LabelsPanel, SettingsPanel } from '@/features/tasks'

const OLD_TABS = ['departments', 'job-titles', 'skills', 'labels', 'settings']

function Page({ children }: { children: ReactNode }) {
  return <div className="px-5 py-3">{children}</div>
}

/** /admin/users. Đường dẫn cũ /admin/users?tab=… (trước khi tách mục) chuyển sang /admin/<mục>. */
export function AdminUsersPage() {
  const [params] = useSearchParams()
  const tab = params.get('tab')
  if (tab && OLD_TABS.includes(tab)) return <Navigate to={`/admin/${tab}`} replace />
  return (
    <Page>
      <AdminOrgView section="users" />
    </Page>
  )
}

export function AdminDepartmentsPage() {
  return (
    <Page>
      <AdminOrgView section="departments" />
    </Page>
  )
}

export function AdminJobTitlesPage() {
  return (
    <Page>
      <AdminOrgView section="job-titles" />
    </Page>
  )
}

export function AdminSkillsPage() {
  return (
    <Page>
      <AdminOrgView section="skills" />
    </Page>
  )
}

// Danh mục nhãn và tham số B1 thuộc feature tasks (CF-06) nhưng nằm trong nhóm Quản trị.
// 15/12/2026: "Cấu hình" là nhóm hai trang riêng — Story Point (settings.manage)
// và Nhãn (org.manage). Backend vẫn kiểm tra quyền thật ở từng API.

/** /admin/settings — Quy đổi Story Point sang giờ dự kiến. */
export function AdminSettingsPage() {
  return (
    <Page>
      <AdminPageShell section="settings">
        <SettingsPanel />
      </AdminPageShell>
    </Page>
  )
}

/** /admin/settings/ai — Bật/tắt, mô hình và thời gian chờ của Trợ lý AI (CF-12, UC16). */
export function AdminAiSettingsPage() {
  return (
    <Page>
      <AdminPageShell section="ai-settings">
        <AiSettingsPanel />
      </AdminPageShell>
    </Page>
  )
}

/** /admin/labels — Nhãn dùng chung toàn công ty. */
export function AdminLabelsPage() {
  return (
    <Page>
      <AdminPageShell section="labels">
        <LabelsPanel />
      </AdminPageShell>
    </Page>
  )
}
