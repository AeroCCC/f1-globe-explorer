import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyNativePlatformAttribute, hideNativeSplashSafely } from './platform/nativeBridge'
import { installSplashFailsafe } from './platform/splashGuard'
import { RootErrorBoundary } from './platform/RootErrorBoundary'

applyNativePlatformAttribute()
installSplashFailsafe()

try {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <RootErrorBoundary>
        <App />
      </RootErrorBoundary>
    </StrictMode>,
  )
} catch {
  // 根节点挂载失败时仍要收起启动页，避免原生壳停在 splash。
  void hideNativeSplashSafely()
}
