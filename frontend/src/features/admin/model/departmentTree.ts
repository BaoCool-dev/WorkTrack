import type { Department } from './types'

export interface DepartmentRow extends Department {
  depth: number
}

/**
 * Trải cây phòng ban thành danh sách theo thứ tự duyệt sâu (cha trước con, anh em theo tên).
 * Phòng ban có parentId trỏ tới mục không tồn tại được coi là gốc để không bị mất.
 */
export function flattenDepartments(items: readonly Department[]): DepartmentRow[] {
  const ids = new Set(items.map((d) => d.id))
  const children = new Map<string | null, Department[]>()
  for (const d of items) {
    const key = d.parentId !== null && ids.has(d.parentId) ? d.parentId : null
    const list = children.get(key) ?? []
    list.push(d)
    children.set(key, list)
  }
  const out: DepartmentRow[] = []
  const seen = new Set<string>()
  const walk = (parent: string | null, depth: number) => {
    const list = [...(children.get(parent) ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name, 'vi'),
    )
    for (const d of list) {
      if (seen.has(d.id)) continue
      seen.add(d.id)
      out.push({ ...d, depth })
      walk(d.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/** Mã phòng ban và mọi phòng ban con cháu — không được chọn làm cha khi sửa (tránh vòng). */
export function descendantsOf(items: readonly Department[], id: string): Set<string> {
  const out = new Set<string>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const d of items) {
      if (d.parentId !== null && out.has(d.parentId) && !out.has(d.id)) {
        out.add(d.id)
        grew = true
      }
    }
  }
  return out
}

/** Số phòng ban con trực tiếp — backend chặn xóa phòng còn con, nên giao diện báo trước. */
export function childCountOf(items: readonly Department[], id: string): number {
  return items.filter((d) => d.parentId === id).length
}

/** Nhãn ô chọn có thụt lề theo cấp (dùng chung cho bộ lọc và form). */
export function departmentOptions(
  rows: readonly DepartmentRow[],
): { value: string; label: string }[] {
  return rows.map((d) => ({ value: d.id, label: `${'  '.repeat(d.depth)}${d.name}` }))
}

export interface DepartmentHeadcount {
  /** Nhân sự gắn thẳng vào phòng (memberCount từ API). */
  direct: number
  /** Tổng nhân sự ở mọi phòng con cháu (đệ quy). */
  descendants: number
  /** direct + descendants — số hiện trên chip của phòng có con. */
  total: number
}

/**
 * Tổng nhân sự theo cây: mỗi phòng cộng mọi phòng con cháu. Tính từ memberCount đã có,
 * không gọi thêm API. Có chặn vòng (dữ liệu lỗi parentId trỏ vòng) để không đệ quy vô hạn.
 */
export function departmentHeadcounts(
  items: readonly Department[],
): Map<string, DepartmentHeadcount> {
  const children = new Map<string, Department[]>()
  for (const d of items) {
    if (d.parentId === null) continue
    const list = children.get(d.parentId) ?? []
    list.push(d)
    children.set(d.parentId, list)
  }
  const out = new Map<string, DepartmentHeadcount>()
  const visiting = new Set<string>()
  const totalOf = (d: Department): number => {
    const done = out.get(d.id)
    if (done) return done.total
    if (visiting.has(d.id)) return 0 // vòng: không cộng lặp
    visiting.add(d.id)
    let descendants = 0
    for (const c of children.get(d.id) ?? []) descendants += totalOf(c)
    visiting.delete(d.id)
    const total = d.memberCount + descendants
    out.set(d.id, { direct: d.memberCount, descendants, total })
    return total
  }
  for (const d of items) totalOf(d)
  return out
}
