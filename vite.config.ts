import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const parentApi = {
  target: process.env.CLMS_API_TARGET ?? 'http://127.0.0.1:3000',
  changeOrigin: false,
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: 'localhost',
    proxy: {
      '^/auth(?:[/?]|$)': parentApi,
      '^/children(?:[/?]|$)': parentApi,
      '^/notifications(?:[/?]|$)': parentApi,
    },
  },
})
