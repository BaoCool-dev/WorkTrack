/**
 * Chuẩn hóa tên/tiêu đề giống backend (`collapse()` ở domain/project.go, NormalizeOrgName ở domain/org.go):
 * đưa về NFC, cắt hai đầu và gộp khoảng trắng liên tiếp thành một dấu cách.
 * Form đếm độ dài SAU khi chuẩn hóa để chặn đúng chỗ backend chặn (nguyên tắc 2, chốt 16/12/2026).
 */
export const normalizeName = (v: string) => v.normalize('NFC').trim().replace(/\s+/g, ' ')
