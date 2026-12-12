import { http } from '@/shared/api/http'
import type { AssigneeSuggestion, DecomposeItem } from '../model/types'

const id = encodeURIComponent

export const aiApi = {
  decompose: (projectId: string, requirement: string, signal?: AbortSignal) =>
    http<{ items: DecomposeItem[] }>(`/api/v1/projects/${id(projectId)}/ai/decompose`, {
      method: 'POST',
      json: { requirement },
      signal,
    }),
  suggestAssignees: (taskId: string, signal?: AbortSignal) =>
    http<{ items: AssigneeSuggestion[] }>(`/api/v1/tasks/${id(taskId)}/ai/suggest-assignees`, {
      method: 'POST',
      signal,
    }),
}
