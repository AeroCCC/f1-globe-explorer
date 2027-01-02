import { loadCircuitLayout } from '../circuit-layouts/loadCircuitLayout.js'
import { grandstandsRegistry, hasGrandstands } from './grandstandsRegistry.js'
import { validateGrandstandsPack } from './grandstandsSchema.js'

export async function loadGrandstands(circuitId) {
  if (!hasGrandstands(circuitId)) return null

  const loaded = await grandstandsRegistry[circuitId]()
  const pack = loaded?.default ?? loaded
  const layout = await loadCircuitLayout(circuitId)
  const result = validateGrandstandsPack(pack, { pointCount: layout?.points?.length })

  // 校验失败时隐藏入口，避免把坏数据画到赛道图上。
  if (!result.ok) {
    console.warn(`看台数据校验失败（${circuitId}）：`, result.errors)
    return null
  }

  return { pack, layout }
}
