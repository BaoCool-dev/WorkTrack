import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { messages } from '@/shared/lib/messages'

import { ReopenReasonDialog } from './ReopenReasonDialog'

const t = messages.kanban.move

describe('ReopenReasonDialog — lý do mở lại việc đã hoàn thành (CF-04)', () => {
  it('bỏ trống lý do → báo lỗi, không xác nhận', async () => {
    const onConfirm = vi.fn()
    render(
      <ReopenReasonDialog
        taskTitle="Sửa lỗi"
        columnName="Đang làm"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: t.reopenConfirm }))
    expect(await screen.findByText(t.reopenRequired)).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('có lý do → xác nhận với lý do đã cắt khoảng trắng', async () => {
    const onConfirm = vi.fn()
    const user = userEvent.setup()
    render(
      <ReopenReasonDialog
        taskTitle="Sửa lỗi"
        columnName="Đang làm"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    )
    await user.type(screen.getByLabelText(t.reopenReason), '  Khách báo lỗi  ')
    await user.click(screen.getByRole('button', { name: t.reopenConfirm }))
    expect(onConfirm).toHaveBeenCalledWith('Khách báo lỗi')
  })

  // Nguyên tắc 5 (16/12/2026): đóng form đang gõ dở phải hỏi trước.
  it('chưa gõ gì → Hủy đóng ngay', async () => {
    const onCancel = vi.fn()
    render(
      <ReopenReasonDialog
        taskTitle="Sửa lỗi"
        columnName="Đang làm"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: t.reopenCancel }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('đã gõ lý do → Hủy hỏi "Bỏ thay đổi chưa lưu?", Tiếp tục sửa giữ nguyên chữ', async () => {
    const onCancel = vi.fn()
    const user = userEvent.setup()
    render(
      <ReopenReasonDialog
        taskTitle="Sửa lỗi"
        columnName="Đang làm"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    )
    await user.type(screen.getByLabelText(t.reopenReason), 'Khách báo lỗi')
    await user.click(screen.getByRole('button', { name: t.reopenCancel }))
    expect(screen.getByText(messages.common.discardTitle)).toBeInTheDocument()
    expect(onCancel).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: messages.common.keepEditing }))
    expect(screen.getByLabelText(t.reopenReason)).toHaveValue('Khách báo lỗi')

    await user.click(screen.getByRole('button', { name: t.reopenCancel }))
    await user.click(screen.getByRole('button', { name: messages.common.discard }))
    expect(onCancel).toHaveBeenCalled()
  })
})
