import { http } from '@/shared/api/http'
import type { AiSettings, AiSettingsInput, AssigneeSuggestion, DecomposeItem } from '../model/types'

const id = encodeURIComponent

export const aiApi = {
  settings: () => http<AiSettings>('/api/v1/settings/ai'),
  updateSettings: (body: AiSettingsInput) =>
    http<AiSettings>('/api/v1/settings/ai', { method: 'PUT', json: body }),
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
