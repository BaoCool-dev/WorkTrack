import type { ReactNode } from 'react'
import { messages } from '@/shared/lib/messages'
import { CatalogPanel } from './CatalogPanel'
import { DepartmentsPanel } from './DepartmentsPanel'
import { UsersPanel } from './UsersPanel'

const t = messages.admin

/** Mỗi mục quản trị là một mục riêng trên sidebar (07/12/2026, theo yêu cầu người dùng). */
export type AdminSection = keyof typeof t.sections

/** Khung chung của một màn quản trị: tiêu đề + mô tả + nội dung. Dùng cả cho Nhãn/Cấu hình (feature tasks). */
export function AdminPageShell({
  section,
  children,
}: {
  section: AdminSection
  children: ReactNode
}) {
  const s = t.sections[section]
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-baseline gap-3">
        <h1 className="text-lg font-semibold text-ink">{s.title}</h1>
        <p className="text-sm text-ink-muted">{s.meta}</p>
      </header>
      {children}
    </div>
  )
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
