// 关闭抽屉时同步收起看台指南，避免下次打开上海站自动弹出旧图层。
export function closeDrawerAndGrandstandGuide() {
  return {
    drawerOpen: false,
    grandstandGuideOpen: false,
  }
}
