import { Component } from 'react'

// 捕获 Canvas 创建前或 WebGL 上下文初始化抛错，避免 3D 失败拖垮搜索、抽屉和对比。
export class GlobeErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch() {
    this.props.onError?.()
  }

  render() {
    if (this.state.hasError || this.props.forceFallback) {
      return this.props.fallback ?? null
    }

    return this.props.children
  }
}
