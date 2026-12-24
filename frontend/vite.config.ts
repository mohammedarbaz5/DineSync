import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
const target = 'http://127.0.0.1:' + (process.env.PORT || 5000)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { strictPort: true, proxy: { '/api': target, '/socket.io': { target, ws: true } } },
  test: { environment: 'jsdom' },
})
