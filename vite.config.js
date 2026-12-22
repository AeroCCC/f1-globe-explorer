import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 将 /privacy 重写为静态隐私页，避免 vite preview 把无后缀路径回退到 SPA index.html。
function privacyPreviewRewritePlugin() {
  return {
    name: 'privacy-preview-rewrite',
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url || ''
        const queryIndex = url.indexOf('?')
        const pathname = queryIndex === -1 ? url : url.slice(0, queryIndex)
        const search = queryIndex === -1 ? '' : url.slice(queryIndex)

        if (pathname === '/privacy' || pathname === '/privacy/') {
          req.url = `/privacy.html${search}`
        }

        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), privacyPreviewRewritePlugin()],
  build: {
    chunkSizeWarningLimit: 950,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('node_modules/@react-three')) {
            return 'three'
          }

          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react'
          }

          return undefined
        },
      },
    },
  },
})
