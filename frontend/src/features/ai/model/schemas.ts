import { z } from 'zod'
import { messages } from '@/shared/lib/messages'
import { AI_TIMEOUT_MAX, AI_TIMEOUT_MIN } from './types'

const t = messages.ai.settings

/** Danh sách mô hình do server trả và kiểm lại, nên ở đây chỉ bắt buộc đã chọn. */
export const aiSettingsFormSchema = z.object({
  enabled: z.boolean(),
  model: z.string().min(1, t.modelRequired),
  timeoutSeconds: z
    .string()
    .regex(/^\d+$/, t.timeoutInvalid)
    .transform(Number)
    .refine((n) => n >= AI_TIMEOUT_MIN && n <= AI_TIMEOUT_MAX, t.timeoutInvalid),
})

export type AiSettingsFormInput = z.input<typeof aiSettingsFormSchema>
export type AiSettingsFormOutput = z.output<typeof aiSettingsFormSchema>
