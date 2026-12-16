import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { aiApi } from './aiApi'

export const aiKeys = {
  settings: ['ai', 'settings'] as const,
}

export function useAiSettings() {
  return useQuery({ queryKey: aiKeys.settings, queryFn: aiApi.settings })
}

export function useUpdateAiSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: aiApi.updateSettings,
    onSuccess: (s) => {
      qc.setQueryData(aiKeys.settings, s)
    },
  })
}

/** Kết quả AI kèm thời gian phản hồi đo ở trình duyệt (hiện dưới khối gợi ý — §6). */
export interface Timed<T> {
  items: T[]
  elapsedMs: number
}

async function timed<T>(call: () => Promise<{ items: T[] }>): Promise<Timed<T>> {
  const start = performance.now()
  const { items } = await call()
  return { items, elapsedMs: performance.now() - start }
}

/**
 * Gọi AI có nút Dừng. Kết quả AI chỉ là bản xem trước nên đây là mutation (không cache),
 * và không có onSuccess ghi gì vào CSDL — việc ghi do nơi gọi làm khi người dùng bấm Chấp nhận.
 *
 * stop(): hủy request (AbortController) rồi reset() để bỏ qua kết quả/lỗi đến muộn —
 * lỗi hủy bị http client gói thành NETWORK, nếu không reset sẽ hiện nhầm "mất kết nối".
 */
function useStoppable<A, T>(call: (arg: A, signal: AbortSignal) => Promise<{ items: T[] }>) {
  const controller = useRef<AbortController | null>(null)
  // Rời màn hình khi AI đang chạy → hủy request, không để kết quả về muộn.
  useEffect(() => () => controller.current?.abort(), [])
  const mutation = useMutation({
    mutationFn: (arg: A) => {
      controller.current?.abort()
      const c = new AbortController()
      controller.current = c
      return timed(() => call(arg, c.signal))
    },
  })
  const stop = () => {
    controller.current?.abort()
    controller.current = null
    mutation.reset()
  }
  return { ...mutation, stop }
}

export function useDecompose(projectId: string) {
  return useStoppable((requirement: string, signal) =>
    aiApi.decompose(projectId, requirement, signal),
  )
}

export function useSuggestAssignees(taskId: string) {
  return useStoppable((_: undefined, signal) => aiApi.suggestAssignees(taskId, signal))
}
