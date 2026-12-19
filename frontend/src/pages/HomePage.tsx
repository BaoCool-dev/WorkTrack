import { MENU_PAGES } from '@/app/layout/menu'
import { HomeView } from '@/features/home'

/** S03 "Trang làm việc": nội dung theo vai trò nằm ở features/home. */
export function HomePage() {
  // "Bắt đầu nhanh" lấy đúng các màn trong menu (19/12): thêm màn mới vào menu là tự có lối tắt.
  return <HomeView shortcuts={MENU_PAGES} />
}
