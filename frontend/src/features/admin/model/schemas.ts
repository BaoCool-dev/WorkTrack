import { z } from 'zod'
import { messages } from '@/shared/lib/messages'
import { ROLES } from './types'

const t = messages.admin

const roleSchema = z.enum(ROLES as ['admin', 'manager', 'member', 'ceo'])

// '' từ ô chọn "Chưa chọn" → null khi gửi.
const optionalId = z.string().transform((v) => (v === '' ? null : v))

// Khớp backend: email required,email,max=254; fullName required,max=100 (đếm theo ký tự).
export const userFormSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, t.userForm.emailRequired)
    .max(254, t.userForm.emailTooLong)
    .pipe(z.email(t.userForm.emailInvalid)),
  fullName: z
    .string()
    .trim()
    .min(1, t.userForm.fullNameRequired)
    .refine((v) => Array.from(v).length <= 100, t.userForm.fullNameTooLong),
  role: roleSchema,
  departmentId: optionalId,
  jobTitleId: optionalId,
})
export type UserFormInput = z.input<typeof userFormSchema>
export type UserFormValues = z.output<typeof userFormSchema>

/** Khớp backend (domain/org.go): tên danh mục và phòng ban tối đa 100 ký tự. */
export const ORG_NAME_MAX = 100

export const normalizeOrgName = (v: string) => v.normalize('NFC').trim().replace(/\s+/g, ' ')

export const nameSchema = z.object({
  // Chuẩn hóa giống NormalizeOrgName ở backend (NFC, cắt và gộp khoảng trắng) rồi mới đếm,
  // để form chặn đúng chỗ backend chặn.
  name: z
    .string()
    .transform(normalizeOrgName)
    .pipe(
      z
        .string()
        .min(1, t.org.nameRequired)
        .refine((v) => Array.from(v).length <= ORG_NAME_MAX, t.org.nameTooLong),
    ),
  parentId: optionalId.optional(),
})
export type NameFormInput = z.input<typeof nameSchema>
export type NameFormValues = z.output<typeof nameSchema>
