import { QueryClient } from '@tanstack/react-query'

import { projectKeys } from '@/features/projects'
import { makeBoard } from '@/features/projects/test-data'
import { taskKeys, type Task } from '@/features/tasks'

import { boardTasks } from '../test-data'
import { applyBoardEvent } from './useProjectSocket'

/** Bảng và chi tiết của cùng một việc đều đang có trong cache, như khi vừa mở hộp chi tiết rồi đóng. */
function setup() {
  const qc = new QueryClient()
  const tasks = boardTasks()
  const task = tasks[0]
  const target = makeBoard().columns.find((c) => c.id !== task?.column.id)
  if (!task || !target) throw new Error('thiếu dữ liệu mẫu')
  qc.setQueryData(taskKeys.board('p-1'), tasks)
  qc.setQueryData(projectKeys.board('p-1'), makeBoard())
  qc.setQueryData(taskKeys.detail(task.id), task)
  const moved = (version: number) => ({
    type: 'task.moved' as const,
    projectId: 'p-1',
    taskId: task.id,
    toColumnId: target.id,
    position: 0,
    version,
    sentAt: '2026-12-23T10:00:00Z',
  })
  const detailStale = () => qc.getQueryState(taskKeys.detail(task.id))?.isInvalidated
  return { qc, task, target, moved, detailStale }
}

describe('applyBoardEvent (CF-05): chi tiết công việc theo kịp bảng', () => {
  it('người khác chuyển thẻ: dời thẻ trên bảng và đánh dấu chi tiết đã cũ', () => {
    const { qc, task, target, moved, detailStale } = setup()
    applyBoardEvent(qc, 'p-1', moved(task.version + 1))
    const onBoard = qc.getQueryData<Task[]>(taskKeys.board('p-1'))?.find((t) => t.id === task.id)
    expect(onBoard?.column.id).toBe(target.id)
    expect(detailStale()).toBe(true)
  })

  it('sự kiện của chính mình (chi tiết đã là bản mới): không tải lại chi tiết', () => {
    const { qc, task, moved, detailStale } = setup()
    applyBoardEvent(qc, 'p-1', moved(task.version))
    expect(detailStale()).toBe(false)
  })

  it('người khác sửa công việc: đánh dấu chi tiết đã cũ', () => {
    const { qc, task, detailStale } = setup()
    applyBoardEvent(qc, 'p-1', {
      type: 'task.updated',
      projectId: 'p-1',
      taskId: task.id,
      sentAt: '2026-12-23T10:00:00Z',
    })
    expect(detailStale()).toBe(true)
  })

  it('người khác chuyển thẻ: tab Công việc, Công việc của tôi và báo cáo thành cũ (L4)', () => {
    const { qc, task, moved } = setup()
    const keys = [[...taskKeys.project('p-1'), { page: 1 }], taskKeys.wip(), ['reports', 'project']]
    for (const key of keys) qc.setQueryData(key, {})
    applyBoardEvent(qc, 'p-1', moved(task.version + 1))
    for (const key of keys) expect(qc.getQueryState(key)?.isInvalidated).toBe(true)
  })
})
