import { SearchX } from 'lucide-react'
import { useAuth } from '@/features/auth'
import { useProject } from '@/features/projects'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { Button, Dialog, EmptyState, ErrorState, Skeleton } from '@/shared/ui'
import { useTask } from '../api/queries'
import type { Task } from '../model/types'
import { TaskDetailDialog } from './TaskDetailDialog'

const t = messages.tasks.detail

export interface TaskDetailByIdProps {
  taskId: string
  /** Tên việc nơi mở đang biết (vd. trong thông báo) — hiện làm tiêu đề khi đang tải. */
  title: string
  /** Đến từ thông báo bình luận → mở bình luận ở trang mới nhất. */
  latestComments?: boolean
  onClose: () => void
}

/**
 * Mở chi tiết công việc khi chỉ có mã (chuông thông báo). Quyền sửa như trên Kanban: Manager phụ
 * trách dự án — chỉ để ẩn/hiện nút, server kiểm lại.
 */
export function TaskDetailById({ taskId, title, latestComments, onClose }: TaskDetailByIdProps) {
  const query = useTask(taskId)
  const { user } = useAuth()

  if (query.data)
    return user?.role === 'manager' ? (
      <ManagerTaskDetail
        task={query.data}
        userId={user.id}
        latestComments={latestComments}
        onClose={onClose}
      />
    ) : (
      <TaskDetailDialog
        initial={query.data}
        canEdit={false}
        latestComments={latestComments}
        onClose={onClose}
      />
    )

  return (
    <Shell
      title={title}
      onClose={onClose}
      error={query.isError ? query.error : null}
      onRetry={() => void query.refetch()}
    />
  )
}

/**
 * Khung hộp thoại khi chưa có đủ dữ liệu: đang tải (skeleton) hoặc lỗi. 403/404 (việc đã xóa, không
 * còn là thành viên dự án) là câu trả lời cuối cùng của server → báo không tìm thấy, không có Thử lại.
 */
function Shell({
  title,
  onClose,
  error,
  onRetry,
}: {
  title: string
  onClose: () => void
  error: Error | null
  onRetry: () => void
}) {
  const notFound = error instanceof ApiError && (error.status === 403 || error.status === 404)
  let body
  if (notFound)
    body = <EmptyState icon={SearchX} title={t.notFoundTitle} description={t.notFoundHint} />
  else if (error)
    body = (
      <ErrorState
        title={t.loadError}
        errorRef={error instanceof ApiError ? error.code : undefined}
        onRetry={onRetry}
      />
    )
  else
    body = (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  return (
    <Dialog open onClose={onClose} size="xl" title={title} body={body}>
      <Button variant="secondary" onClick={onClose}>
        {t.close}
      </Button>
    </Dialog>
  )
}

/**
 * Chỉ Manager mới tải dự án để biết mình có phụ trách không; vai trò khác không gọi thêm API.
 * Chờ dự án tải xong mới mở chi tiết, để không hiện tạm trạng thái "chỉ xem" rồi mới thêm nút.
 */
function ManagerTaskDetail({
  task,
  userId,
  latestComments,
  onClose,
}: {
  task: Task
  userId: string
  latestComments?: boolean
  onClose: () => void
}) {
  const project = useProject(task.projectId)
  if (!project.data)
    return (
      <Shell
        title={task.title}
        onClose={onClose}
        error={project.isError ? project.error : null}
        onRetry={() => void project.refetch()}
      />
    )
  return (
    <TaskDetailDialog
      initial={task}
      canEdit={project.data.manager.id === userId}
      latestComments={latestComments}
      onClose={onClose}
    />
  )
}
