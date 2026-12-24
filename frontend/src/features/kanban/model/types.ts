/** Sự kiện realtime của bảng — khớp realtime.wireEvent ở backend. */
export type BoardEventType = 'task.created' | 'task.updated' | 'task.moved' | 'presence'

export interface BoardEvent {
  type: BoardEventType
  projectId: string
  taskId?: string
  actorId?: string
  fromColumnId?: string
  toColumnId?: string
  position?: number
  version?: number
  /** Chỉ có ở `presence`: những người đang mở bảng. */
  userIds?: string[]
  /** Chỉ có ở `presence`: họ tên đi kèm, để hiện đúng cả người không thuộc dự án (CEO). */
  users?: { id: string; name: string }[]
  sentAt: string
}

/** connecting: lần đầu; live: đang nhận sự kiện; lost: rớt mạng, đang thử lại. */
export type SocketStatus = 'connecting' | 'live' | 'lost'

export interface MoveVars {
  taskId: string
  columnId: string
  position: number
  version: number
  /** Bắt buộc khi đưa việc đã hoàn thành về cột đang làm (server kiểm lại, tối đa 500 ký tự). */
  reason?: string
}
