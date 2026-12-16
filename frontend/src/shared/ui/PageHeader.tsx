import { useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { PageHeaderSlotContext } from './pageHeaderSlot'

/**
 * Khung đầu trang: h1 bên trái, khe hành động căn phải CÙNG HÀNG (design-system §4 "Đầu trang").
 * Vì sao dùng khe + portal: nút chính (vd. "Thêm phòng ban") thuộc state của panel con
 * (mở hộp thoại, kiểm quyền), nên panel tự đặt nút qua <PageHeaderActions> thay vì
 * kéo state lên trang cha.
 */
export function PageHeader({ title, children }: { title: ReactNode; children: ReactNode }) {
  // Callback ref qua useState: khi khe gắn vào DOM, con được render lại để portal vào đúng chỗ.
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  return (
    <div className="flex flex-col gap-4">
      <header className="flex min-h-10 items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-ink">{title}</h1>
        <div ref={setSlot} className="flex items-center gap-2" />
      </header>
      <PageHeaderSlotContext.Provider value={slot}>{children}</PageHeaderSlotContext.Provider>
    </div>
  )
}

/** Đưa nút hành động chính lên hàng tiêu đề của PageHeader gần nhất. Ngoài PageHeader thì render tại chỗ. */
export function PageHeaderActions({ children }: { children: ReactNode }) {
  const slot = useContext(PageHeaderSlotContext)
  if (slot === undefined) return <div className="flex justify-end gap-2">{children}</div>
  return slot ? createPortal(children, slot) : null
}
