import { z } from 'zod'
import { messages } from '@/shared/lib/messages'
import { normalizeName } from '@/shared/lib/normalizeName'
import {
  COLUMN_NAME_MAX,
  PROJECT_DESCRIPTION_MAX,
  PROJECT_NAME_MAX,
  PROJECT_STATUSES,
  SPRINT_GOAL_MAX,
  SPRINT_NAME_MAX,
  STATUS_GROUPS,
  type ProjectStatus,
  type StatusGroup,
} from './types'

const t = messages.projects

const runeLen = (v: string) => Array.from(v).length

// '' từ ô ngày để trống → null khi gửi (backend nhận "YYYY-MM-DD" hoặc null).
const optionalDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/)
  .transform((v) => (v === '' ? null : v))

// Khớp domain/project.go: tên 1–150 ký tự (chuẩn hóa NFC + gộp khoảng trắng như server), mô tả ≤ 2000.
export const projectFormSchema = z
  .object({
    name: z
      .string()
      .transform(normalizeName)
      .pipe(
        z
          .string()
          .min(1, t.form.nameRequired)
          .refine((v) => runeLen(v) <= PROJECT_NAME_MAX, t.form.nameTooLong),
      ),
    description: z
      .string()
      .trim()
      .refine((v) => runeLen(v) <= PROJECT_DESCRIPTION_MAX, t.form.descriptionTooLong),
    status: z.enum(PROJECT_STATUSES as [ProjectStatus, ...ProjectStatus[]]),
    startDate: optionalDate,
    endDate: optionalDate,
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: t.form.datesInvalid,
    path: ['endDate'],
  })
export type ProjectFormInput = z.input<typeof projectFormSchema>
export type ProjectFormValues = z.output<typeof projectFormSchema>

export const columnFormSchema = z.object({
  name: z
    .string()
    .transform(normalizeName)
    .pipe(
      z
        .string()
        .min(1, t.columns.nameRequired)
        .refine((v) => runeLen(v) <= COLUMN_NAME_MAX, t.columns.nameTooLong),
    ),
  statusGroup: z.enum(STATUS_GROUPS as [StatusGroup, ...StatusGroup[]]),
})
export type ColumnFormInput = z.input<typeof columnFormSchema>
export type ColumnFormValues = z.output<typeof columnFormSchema>

const requiredDate = (message: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, message)

// CF-13, khớp domain.NewSprint: tên 1–100 ký tự sau chuẩn hóa, mục tiêu ≤ 500 (rỗng = không có),
// ngày kết thúc không trước ngày bắt đầu (bằng nhau được).
export const sprintFormSchema = z
  .object({
    name: z
      .string()
      .transform(normalizeName)
      .pipe(
        z
          .string()
          .min(1, t.sprints.nameRequired)
          .refine((v) => runeLen(v) <= SPRINT_NAME_MAX, t.sprints.nameTooLong),
      ),
    goal: z
      .string()
      .trim()
      .refine((v) => runeLen(v) <= SPRINT_GOAL_MAX, t.sprints.goalTooLong)
      .transform((v) => (v === '' ? null : v)),
    startDate: requiredDate(t.sprints.startRequired),
    endDate: requiredDate(t.sprints.endRequired),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: t.sprints.datesInvalid,
    path: ['endDate'],
  })
export type SprintFormInput = z.input<typeof sprintFormSchema>
export type SprintFormValues = z.output<typeof sprintFormSchema>
