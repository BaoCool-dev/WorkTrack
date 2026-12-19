import { Outlet } from 'react-router'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

export function AppLayout() {
  // Ghi bằng px vì cỡ chữ gốc là 14px (đơn vị rem của Tailwind co còn 7/8).
  // Đủ hẹp để dưới 1280px bảng cuộn trong khung của nó (cột ghim có tác dụng), không cuộn cả trang.
  return (
    <div className="flex h-screen min-w-[1024px] bg-page text-ink">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
