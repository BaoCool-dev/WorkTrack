import { createContext } from 'react'

/**
 * Phần tử DOM của khe hành động trên hàng tiêu đề trang.
 * undefined = không nằm trong PageHeader; null = PageHeader chưa gắn khe vào DOM.
 */
export const PageHeaderSlotContext = createContext<HTMLElement | null | undefined>(undefined)
