// circuitId → 动态 import。本 PR 仅登记上海；后续站点只需补 JSON 并在此加一行。
export const circuitLayoutRegistry = {
  shanghai: () => import('./data/shanghai.json'),
}

export function hasCircuitLayout(circuitId) {
  return Boolean(circuitId) && Object.hasOwn(circuitLayoutRegistry, circuitId)
}

export function listRegisteredLayoutIds() {
  return Object.keys(circuitLayoutRegistry)
}
