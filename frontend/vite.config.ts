import type { ProxyOptions } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

const backend = process.env.VITE_BACKEND_URL ?? 'http://127.0.0.1:8000'

// The API needs several seconds to boot (and restarts on every backend edit), while Vite is ready at once.
// While it is unreachable the proxy answers a clean 503 (marked so the app knows the request never arrived and
// retries it) and logs ONE line, instead of a stack trace per request.
let waitingLogged = false
const toBackend = (): ProxyOptions => ({
  target: backend,
  changeOrigin: true,
  configure: (proxy) => {
    proxy.removeAllListeners('error') // Vite's own handler prints a stack trace for every request
    proxy.on('error', (err, _req, res) => {
      const code = (err as NodeJS.ErrnoException).code
      if (!waitingLogged) {
        waitingLogged = true
        console.log(`[proxy] backend ${backend} not reachable (${code ?? err.message}) - the app retries until it is up`)
      }
      const r = res as import('node:http').ServerResponse | undefined
      if (r && typeof r.writeHead === 'function' && !r.headersSent) {
        r.writeHead(503, { 'Content-Type': 'application/json', 'x-backend-down': '1', 'Retry-After': '2' })
        r.end(JSON.stringify({ detail: 'backend unavailable' }))
      }
    })
    proxy.on('proxyRes', () => {
      if (waitingLogged) {
        waitingLogged = false
        console.log('[proxy] backend is reachable again')
      }
    })
  },
})

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': toBackend(),
      '/static': toBackend(),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  build: {
    chunkSizeWarningLimit: 1500,
  },
})
