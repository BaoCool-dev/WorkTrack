import type { ReactNode } from 'react'
import { messages } from '@/shared/lib/messages'
import { PageHeader } from '@/shared/ui'
import { CatalogPanel } from './CatalogPanel'
import { DepartmentsPanel } from './DepartmentsPanel'
import { UsersPanel } from './UsersPanel'

const t = messages.admin

/** Mỗi mục quản trị là một mục riêng trên sidebar (07/12/2026, theo yêu cầu người dùng). */
export type AdminSection = keyof typeof t.sections

/** Khung chung của một màn quản trị: tiêu đề + nội dung (bỏ dòng mô tả phụ 15/12/2026). Dùng cả cho Nhãn/Cấu hình (feature tasks). */
export function AdminPageShell({
  section,
  children,
}: {
  section: AdminSection
  children: ReactNode
}) {
  // Nút chính của từng panel lên cùng hàng h1 qua <PageHeaderActions> (vòng 6, 15/12/2026).
  return <PageHeader title={t.sections[section].title}>{children}</PageHeader>
}

/** Màn quản trị thuộc feature admin (CF-02): Nhân sự, Phòng ban, Chức danh, Kỹ năng. */
export function AdminOrgView({
  section,
}: {
  section: 'users' | 'departments' | 'job-titles' | 'skills'
}) {
  return (
    <AdminPageShell section={section}>
      {section === 'users' && <UsersPanel />}
      {section === 'departments' && <DepartmentsPanel />}
      {section === 'job-titles' && <CatalogPanel key="job-titles" kind="job-titles" />}
      {section === 'skills' && <CatalogPanel key="skills" kind="skills" />}
    </AdminPageShell>
  )
}
