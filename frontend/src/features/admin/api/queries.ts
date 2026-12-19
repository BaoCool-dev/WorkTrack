import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectKeys } from '@/features/projects'
import { reportKeys } from '@/features/reports'
import type { SkillLevel, UpdateUserInput } from '../model/types'
import { adminApi, type CatalogKind, type UserListParams } from './adminApi'

export const adminKeys = {
  all: ['admin'] as const,
  users: () => [...adminKeys.all, 'users'] as const,
  userList: (p: UserListParams) => [...adminKeys.users(), 'list', p] as const,
  userImpact: (id: string) => [...adminKeys.users(), 'impact', id] as const,
  departments: () => [...adminKeys.all, 'departments'] as const,
  catalog: (kind: CatalogKind) => [...adminKeys.all, kind] as const,
}

export function useUsers(params: UserListParams) {
  return useQuery({
    queryKey: adminKeys.userList(params),
    queryFn: () => adminApi.listUsers(params),
    // Giữ trang cũ khi đổi trang/bộ lọc để bảng không nháy về skeleton.
    placeholderData: keepPreviousData,
  })
}

export function useDepartments() {
  return useQuery({
    queryKey: adminKeys.departments(),
    queryFn: async () => (await adminApi.listDepartments()).items,
  })
}

export function useCatalog(kind: CatalogKind) {
  return useQuery({
    queryKey: adminKeys.catalog(kind),
    queryFn: async () => (await adminApi.listCatalog(kind)).items,
  })
}

/** Sau khi đổi nhân sự, số nhân sự ở phòng ban/chức danh/kỹ năng cũng đổi → làm mới cả nhóm admin. */
function useInvalidateAdmin() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: adminKeys.all })
}

export function useCreateUser() {
  const invalidate = useInvalidateAdmin()
  return useMutation({ mutationFn: adminApi.createUser, onSuccess: invalidate })
}

export function useUpdateUser() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateUserInput & { id: string }) =>
      adminApi.updateUser(id, body),
    onSuccess: invalidate,
  })
}

export function useReplaceSkills() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: ({
      id,
      skills,
    }: {
      id: string
      skills: { skillId: string; level: SkillLevel }[]
    }) => adminApi.replaceSkills(id, skills),
    onSuccess: invalidate,
  })
}

export function useResendActivation() {
  return useMutation({ mutationFn: adminApi.resendActivation })
}

export function useSendPasswordReset() {
  return useMutation({ mutationFn: adminApi.sendPasswordReset })
}

/** Khóa (`lock: true`) hoặc mở khóa tài khoản; xong thì làm mới danh sách để badge trạng thái đổi. */
/**
 * Ảnh hưởng khi khóa/đổi vai trò một người (dự án phụ trách, số dự án, việc chưa xong).
 * staleTime 0: số liệu phải mới tại lúc hỏi xác nhận, không dùng bản cũ.
 */
export function useUserImpact(userId: string, enabled: boolean) {
  return useQuery({
    queryKey: adminKeys.userImpact(userId),
    queryFn: () => adminApi.getUserImpact(userId),
    enabled,
    staleTime: 0,
    retry: false,
  })
}

/** Lấy ảnh hưởng theo yêu cầu (lúc bấm Lưu), dùng chung cache với useUserImpact. */
export function useFetchUserImpact() {
  const qc = useQueryClient()
  return (userId: string) =>
    qc.query({
      queryKey: adminKeys.userImpact(userId),
      queryFn: () => adminApi.getUserImpact(userId),
      staleTime: 0,
      retry: false,
    })
}

export function useSetUserLocked() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: ({ id, lock }: { id: string; lock: boolean }) =>
      lock ? adminApi.lockUser(id) : adminApi.unlockUser(id),
    onSuccess: invalidate,
  })
}

/** Chuyển một dự án `fromUserId` đang phụ trách cho Manager khác. */
export function useTransferManager(fromUserId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ projectId, managerId }: { projectId: string; managerId: string }) =>
      adminApi.transferManager(projectId, managerId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.userImpact(fromUserId) })
      void qc.invalidateQueries({ queryKey: projectKeys.all })
      // Dashboard công ty hiện tên người phụ trách từng dự án.
      void qc.invalidateQueries({ queryKey: reportKeys.all })
    },
  })
}

export interface DepartmentInput {
  id?: string
  name: string
  parentId: string | null
}

export function useSaveDepartment() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: ({ id, ...body }: DepartmentInput) =>
      id ? adminApi.updateDepartment(id, body) : adminApi.createDepartment(body),
    onSuccess: invalidate,
  })
}

export function useDeleteDepartment() {
  const invalidate = useInvalidateAdmin()
  return useMutation({ mutationFn: adminApi.deleteDepartment, onSuccess: invalidate })
}

export function useSaveCatalog(kind: CatalogKind) {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: ({ id, name }: { id?: string; name: string }) =>
      id ? adminApi.updateCatalog(kind, id, name) : adminApi.createCatalog(kind, name),
    onSuccess: invalidate,
  })
}

export function useDeleteCatalog(kind: CatalogKind) {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: (id: string) => adminApi.deleteCatalog(kind, id),
    onSuccess: invalidate,
  })
}
