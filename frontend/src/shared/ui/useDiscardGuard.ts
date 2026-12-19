import { useState } from 'react'

/**
 * Chặn đóng form đang sửa dở (nguyên tắc 5, chốt 16/12/2026).
 * Form chưa sửa → đóng ngay. Đã sửa → bật bước hỏi "Bỏ thay đổi chưa lưu?" ngay trong hộp thoại
 * (Dialog không hỗ trợ chồng hai hộp). Esc khi đang hỏi = quay lại sửa, tránh mất dữ liệu vì bấm nhầm.
 * Dùng chung cho mọi vai trò (chuyển từ features/admin ở vòng R2).
 */
export function useDiscardGuard(isDirty: boolean, onClose: () => void) {
  const [asking, setAsking] = useState(false)
  const requestClose = () => {
    if (asking) setAsking(false)
    else if (isDirty) setAsking(true)
    else onClose()
  }
  return {
    asking,
    requestClose,
    keepEditing: () => {
      setAsking(false)
    },
    discard: onClose,
  }
}
