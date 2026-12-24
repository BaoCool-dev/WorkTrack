import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { useMemo } from 'react'
import { projectKeys } from '@/features/projects'
import { REPORTS_QUERY_KEY, TASKS_QUERY_KEY } from '@/shared/api/queryKeys'
import {
  COMMENT_PAGE_SIZE,
  TIME_LOG_PAGE_SIZE,
  type SubtaskInput,
  type Task,
  type TaskInput,
  type TimeLog,
  type TimeLogInput,
} from '../model/types'
import { labelToneMap } from '../model/labelTones'
import { tasksApi, type MyTaskListParams, type TaskListParams } from './tasksApi'

export const taskKeys = {
  all: TASKS_QUERY_KEY,
  project: (projectId: string) => [...taskKeys.all, 'project', projectId] as const,
  list: (projectId: string, p: TaskListParams) => [...taskKeys.project(projectId), p] as const,
  /** Thẻ trên bảng Kanban — nằm dưới project(...) để mọi lần ghi công việc cũng làm mới bảng. */
  board: (projectId: string) => [...taskKeys.project(projectId), 'board'] as const,
  detail: (id: string) => [...taskKeys.all, 'detail', id] as const,
  subtasks: (parentId: string) => [...taskKeys.detail(parentId), 'subtasks'] as const,
  comments: (taskId: string) => [...taskKeys.detail(taskId), 'comments'] as const,
  commentPage: (taskId: string, page: number) => [...taskKeys.comments(taskId), page] as const,
  timeLogs: (taskId: string) => [...taskKeys.detail(taskId), 'timeLogs'] as const,
  timeLogPage: (taskId: string, page: number) => [...taskKeys.timeLogs(taskId), page] as const,
  timeLogWindow: (taskId: string) => [...taskKeys.detail(taskId), 'timeLogWindow'] as const,
  reviews: (taskId: string) => [...taskKeys.detail(taskId), 'reviews'] as const,
  mine: () => [...taskKeys.all, 'mine'] as const,
  mineList: (p: MyTaskListParams) => [...taskKeys.mine(), 'list', p] as const,
  wip: () => [...taskKeys.mine(), 'wip'] as const,
  labels: ['labels'] as const,
  /** Nhãn chung + nhãn riêng của một dự án — nằm dưới labels để sửa nhãn chung cũng làm mới. */
  projectLabels: (projectId: string) => [...taskKeys.labels, 'project', projectId] as const,
  settings: ['settings'] as const,
}

/** Sau khi ghi một công việc: cập nhật chi tiết, làm mới danh sách liên quan và số việc trên cột. */
export function afterTaskWrite(qc: QueryClient, task: Task) {
  qc.setQueryData(taskKeys.detail(task.id), task)
  void qc.invalidateQueries({ queryKey: taskKeys.project(task.projectId) })
  void qc.invalidateQueries({ queryKey: taskKeys.subtasks(task.id) }) // con theo người nhận của cha
  void qc.invalidateQueries({ queryKey: taskKeys.mine() })
  void qc.invalidateQueries({ queryKey: projectKeys.board(task.projectId) })
  void qc.invalidateQueries({ queryKey: taskKeys.labels })
  void qc.invalidateQueries({ queryKey: REPORTS_QUERY_KEY })
}

/**
 * Sau khi một thẻ đổi cột (tự kéo hoặc người khác kéo): danh sách việc, việc của tôi và báo cáo đã
 * xem trước đó thành cũ. Bảng Kanban đã được dời thẻ tại chỗ nên không tải lại; báo cáo chỉ đánh
 * dấu cũ để mỗi lần kéo không gọi thêm API (sidebar luôn hiện giờ tuần này).
 */
export function afterTaskMove(qc: QueryClient, projectId: string) {
  const board = taskKeys.board(projectId)
  void qc.invalidateQueries({
    queryKey: taskKeys.project(projectId),
    predicate: (q) => q.queryKey[board.length - 1] !== board.at(-1),
  })
  void qc.invalidateQueries({ queryKey: taskKeys.mine() })
  void qc.invalidateQueries({ queryKey: REPORTS_QUERY_KEY, refetchType: 'none' })
}

export function useProjectTasks(projectId: string, params: TaskListParams) {
  return useQuery({
    queryKey: taskKeys.list(projectId, params),
    queryFn: () => tasksApi.list(projectId, params),
    placeholderData: keepPreviousData,
  })
}

export function useTask(id: string, enabled = true) {
  return useQuery({ queryKey: taskKeys.detail(id), queryFn: () => tasksApi.get(id), enabled })
}

/** Tải thẳng từ server, không dùng cache — để kiểm tra việc có bị đổi trước khi ghi đè (L1). */
export function useFetchLatestTask() {
  const qc = useQueryClient()
  return async (id: string) => {
    const latest = await tasksApi.get(id)
    qc.setQueryData(taskKeys.detail(id), latest)
    return latest
  }
}

export function useCreateTask(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: TaskInput) => tasksApi.create(projectId, body),
    onSuccess: (t) => {
      afterTaskWrite(qc, t)
    },
  })
}

export function useUpdateTask(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: TaskInput) => tasksApi.update(id, body),
    onSuccess: (t) => {
      afterTaskWrite(qc, t)
    },
  })
}

export function useClaimTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => tasksApi.claim(id),
    onSuccess: (t) => {
      afterTaskWrite(qc, t)
    },
  })
}

export function useMyTasks(params: MyTaskListParams) {
  return useQuery({
    queryKey: taskKeys.mineList(params),
    queryFn: () => tasksApi.mine(params),
    placeholderData: keepPreviousData,
  })
}

export function useMyWip() {
  return useQuery({
    queryKey: taskKeys.wip(),
    queryFn: async () => (await tasksApi.myWip()).count,
  })
}

export function useLabels() {
  return useQuery({
    queryKey: taskKeys.labels,
    queryFn: async () => (await tasksApi.labels()).items,
  })
}

export function useSaveLabel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name }: { id?: string; name: string }) =>
      id ? tasksApi.renameLabel(id, name) : tasksApi.createLabel(name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: taskKeys.labels })
      // Tên nhãn hiển thị trong công việc.
      void qc.invalidateQueries({ queryKey: taskKeys.all })
    },
  })
}

export function useDeleteLabel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => tasksApi.deleteLabel(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: taskKeys.labels }),
  })
}

export function useProjectLabels(projectId: string) {
  return useQuery({
    queryKey: taskKeys.projectLabels(projectId),
    queryFn: async () => (await tasksApi.projectLabels(projectId)).items,
  })
}

/** Bảng màu nhãn của một dự án: id nhãn → chỉ số màu (19/12, gán theo thứ tự). Dùng lại cache nhãn dự án. */
export function useLabelTones(projectId: string): ReadonlyMap<string, number> {
  const { data } = useProjectLabels(projectId)
  return useMemo(() => labelToneMap(data ?? []), [data])
}

/** Tạo (không có id) hoặc đổi tên (có id) một nhãn riêng của dự án. */
export function useSaveProjectLabel(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name }: { id?: string; name: string }) =>
      id
        ? tasksApi.renameProjectLabel(projectId, id, name)
        : tasksApi.createProjectLabel(projectId, name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: taskKeys.labels })
      // Tên nhãn hiển thị trong công việc.
      void qc.invalidateQueries({ queryKey: taskKeys.all })
    },
  })
}

export function useDeleteProjectLabel(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => tasksApi.deleteProjectLabel(projectId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: taskKeys.labels }),
  })
}

export function useSettings() {
  return useQuery({ queryKey: taskKeys.settings, queryFn: tasksApi.settings })
}

export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: tasksApi.updateSettings,
    onSuccess: (s) => {
      qc.setQueryData(taskKeys.settings, s)
    },
  })
}

// ---- CF-07: công việc con ----
// Con không phát sự kiện realtime và không lên bảng Kanban (decisions.md C), nhưng thẻ của cha
// hiện "x/y con" nên phải làm mới cả cha lẫn danh sách con.

function afterSubtaskWrite(qc: QueryClient, parent: Task) {
  // exact: bình luận, giờ, lịch sử nghiệm thu của cha không đổi theo việc con.
  void qc.invalidateQueries({ queryKey: taskKeys.detail(parent.id), exact: true })
  void qc.invalidateQueries({ queryKey: taskKeys.project(parent.projectId) })
  void qc.invalidateQueries({ queryKey: taskKeys.mine() })
  void qc.invalidateQueries({ queryKey: REPORTS_QUERY_KEY })
  return qc.invalidateQueries({ queryKey: taskKeys.subtasks(parent.id) })
}

export function useSubtasks(parentId: string, enabled = true) {
  return useQuery({
    queryKey: taskKeys.subtasks(parentId),
    queryFn: async () => (await tasksApi.subtasks(parentId)).items,
    enabled,
  })
}

export function useCreateSubtask(parent: Task) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: SubtaskInput) => tasksApi.createSubtask(parent.id, body),
    onSuccess: () => afterSubtaskWrite(qc, parent),
  })
}

export function useMoveSubtask(parent: Task) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, columnId }: { id: string; columnId: string }) =>
      tasksApi.moveSubtask(id, columnId),
    onSuccess: (_data, { id }) => {
      // Mốc hoàn thành đổi thì khóa Log giờ 24 giờ của việc con cũng đổi.
      void qc.invalidateQueries({ queryKey: taskKeys.timeLogWindow(id) })
      return afterSubtaskWrite(qc, parent)
    },
  })
}

export function useDeleteSubtask(parent: Task) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => tasksApi.deleteSubtask(id),
    onSuccess: () => afterSubtaskWrite(qc, parent),
  })
}

// ---- CF-07: bình luận ----

/** Hộp chi tiết đang mở thì tự tải lại bình luận sau mỗi khoảng này (SUS vòng 1). */
export const COMMENT_POLL_MS = 30_000

/**
 * Chỉ CommentsSection (nằm trong hộp chi tiết) dùng hook này → hộp đóng là dừng tải lại.
 * refetchIntervalInBackground: false → tab bị ẩn thì không tải. Ô nhập bình luận là state riêng
 * của form nên tải lại không xóa chữ đang gõ; danh sách giữ key theo id nên không nhảy cuộn.
 */
export function useComments(taskId: string, page: number) {
  return useQuery({
    queryKey: taskKeys.commentPage(taskId, page),
    queryFn: () => tasksApi.comments(taskId, page, COMMENT_PAGE_SIZE),
    placeholderData: keepPreviousData,
    refetchInterval: COMMENT_POLL_MS,
    refetchIntervalInBackground: false,
  })
}

export function useCreateComment(taskId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: string) => tasksApi.createComment(taskId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: taskKeys.comments(taskId) }),
  })
}

// ---- CF-08: Log time ----

/**
 * Sau khi ghi/xóa log: giờ thực tế đổi ở chính việc, ở việc cha (giờ con cộng lên cha),
 * ở danh sách con, danh sách công việc và thẻ trên bảng Kanban, và ở mọi báo cáo
 * (gồm "Giờ của tôi tuần này" ở sidebar).
 * detail(...) bao cả lịch sử log nên chỉ cần làm mới theo tiền tố.
 */
function afterTimeLogWrite(qc: QueryClient, task: Task) {
  void qc.invalidateQueries({ queryKey: taskKeys.detail(task.id) })
  if (task.parentId) {
    void qc.invalidateQueries({ queryKey: taskKeys.detail(task.parentId) })
  }
  void qc.invalidateQueries({ queryKey: taskKeys.project(task.projectId) })
  void qc.invalidateQueries({ queryKey: taskKeys.mine() })
  void qc.invalidateQueries({ queryKey: projectKeys.board(task.projectId) })
  void qc.invalidateQueries({ queryKey: REPORTS_QUERY_KEY })
}

export function useTimeLogs(taskId: string, page: number) {
  return useQuery({
    queryKey: taskKeys.timeLogPage(taskId, page),
    queryFn: () => tasksApi.timeLogs(taskId, page, TIME_LOG_PAGE_SIZE),
    placeholderData: keepPreviousData,
  })
}

/**
 * Hỏi server việc đã khóa Log time chưa (Done quá 24 giờ, tính theo việc gốc — R09) để tắt nút
 * Log giờ/Xóa và nêu lý do TRƯỚC khi người dùng thao tác. Server vẫn là nơi chặn thật.
 * Khóa nằm dưới detail(taskId) nên tự làm mới khi chi tiết việc bị invalidate (chuyển cột, mở lại).
 */
export function useTimeLogWindow(taskId: string, enabled = true) {
  return useQuery({
    queryKey: taskKeys.timeLogWindow(taskId),
    queryFn: () => tasksApi.timeLogWindow(taskId),
    enabled,
  })
}

/**
 * task là công việc đang mở trong hộp chi tiết; đích ghi có thể là chính nó hoặc một việc con
 * (chọn trong hộp Log giờ) nên taskId đi kèm biến của mutation.
 */
export function useCreateTimeLog(task: Task) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, ...body }: TimeLogInput & { taskId: string }) =>
      tasksApi.createTimeLog(taskId, body),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: taskKeys.detail(vars.taskId) })
      afterTimeLogWrite(qc, task)
    },
  })
}

export function useDeleteTimeLog(task: Task) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (log: TimeLog) => tasksApi.deleteTimeLog(log.id),
    onSuccess: (_data, log) => {
      void qc.invalidateQueries({ queryKey: taskKeys.detail(log.taskId) })
      afterTimeLogWrite(qc, task)
    },
  })
}

// ---- Nghiệm thu (CF-09) ----

export function useTaskReviews(taskId: string) {
  return useQuery({
    queryKey: taskKeys.reviews(taskId),
    queryFn: async () => (await tasksApi.reviews(taskId)).items,
  })
}

/** Sau Duyệt/Từ chối: thẻ đổi cột nên làm mới chi tiết, danh sách, bảng và lịch sử nghiệm thu. */
function afterReview(qc: QueryClient, task: Task) {
  afterTaskWrite(qc, task)
  void qc.invalidateQueries({ queryKey: taskKeys.reviews(task.id) })
}

export function useApproveTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (task: Task) => tasksApi.approve(task.id, task.version),
    onSuccess: (t) => {
      afterReview(qc, t)
    },
  })
}

export function useRejectTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ task, reason }: { task: Task; reason: string }) =>
      tasksApi.reject(task.id, task.version, reason),
    onSuccess: (t) => {
      afterReview(qc, t)
    },
  })
}
