import { messages } from '@/shared/lib/messages'
import { Button } from '@/shared/ui'

/** Hai nút của bước hỏi "Bỏ thay đổi chưa lưu?" (xem useDiscardGuard). */
export function DiscardButtons({
  onKeep,
  onDiscard,
}: {
  onKeep: () => void
  onDiscard: () => void
}) {
  return (
    <>
      <Button variant="secondary" autoFocus onClick={onKeep}>
        {messages.common.keepEditing}
      </Button>
      <Button variant="danger" onClick={onDiscard}>
        {messages.common.discard}
      </Button>
    </>
  )
}
