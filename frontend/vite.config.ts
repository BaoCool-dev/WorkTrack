/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Chỉ dùng khi chạy dev: VITE_API_BASE_URL để trống thì giao diện gọi /api cùng cổng 5173,
    // Vite chuyển tiếp sang API ở 8080 (kể cả WebSocket). Cách này tránh lỗi gọi chéo cổng
    // trong trình duyệt nhúng. Bản build production không dùng proxy này.
    proxy: {
      '/api': { target: 'http://localhost:8080', ws: true },
      '/healthz': { target: 'http://localhost:8080' },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
