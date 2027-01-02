import { circuitLayoutRegistry, hasCircuitLayout } from './circuitLayoutRegistry.js'

export async function loadCircuitLayout(circuitId) {
  if (!hasCircuitLayout(circuitId)) return null
  const loaded = await circuitLayoutRegistry[circuitId]()
  return loaded?.default ?? loaded
}
