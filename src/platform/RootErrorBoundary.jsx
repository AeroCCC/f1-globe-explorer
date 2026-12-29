import { Component } from 'react'
import { hideNativeSplashSafely } from './nativeBridge'

// 根渲染失败时展示可读错误，并确保启动页被收起。
export class RootErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch() {
    hideNativeSplashSafely()
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="appShell" role="alert">
          <p>应用界面加载失败，请重新打开后再试。</p>
        </main>
      )
    }

    return this.props.children
  }
}
