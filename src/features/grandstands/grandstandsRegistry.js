// 仅登记已有核实数据的赛道。前端用注册表决定是否展示入口，不写死 shanghai。
export const grandstandsRegistry = {
  shanghai: () => import('./data/shanghai.json'),
  // 后续新增站点只需补一份 JSON 并在此登记，例如：
  // marina_bay: () => import('./data/marina_bay.json'),
  // suzuka: () => import('./data/suzuka.json'),
}

export function hasGrandstands(circuitId) {
  return Boolean(circuitId) && Object.hasOwn(grandstandsRegistry, circuitId)
}

export function listRegisteredGrandstandCircuits() {
  return Object.keys(grandstandsRegistry)
}
