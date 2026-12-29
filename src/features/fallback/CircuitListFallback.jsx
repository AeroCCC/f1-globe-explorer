function circuitTitle(circuit) {
  return circuit?.displayName || circuit?.name || circuit?.circuitId || '未命名赛道'
}

function circuitMeta(circuit) {
  return [circuit?.shortDisplayGrandPrixName || circuit?.displayGrandPrixName, circuit?.displayCountry || circuit?.country]
    .filter(Boolean)
    .join(' · ')
}

// WebGL 不可用时仍展示 23 站列表，点击后继续打开详情抽屉、历史与 AI 解读。
export function CircuitListFallback({ circuits = [], selectedCircuitId, onSelectCircuit }) {
  return (
    <div className="circuitListFallback" role="region" aria-label="赛道列表兜底">
      <p className="circuitListFallbackLead">当前设备无法初始化 3D 地球，已切换为赛道列表。仍可搜索并点选赛道查看详情。</p>
      <ol className="circuitListFallbackList">
        {circuits.map((circuit) => {
          const selected = circuit.circuitId === selectedCircuitId
          return (
            <li key={circuit.circuitId}>
              <button
                className={selected ? 'circuitListFallbackItem isSelected' : 'circuitListFallbackItem'}
                type="button"
                onClick={() => onSelectCircuit?.(circuit.circuitId)}
              >
                <span className="circuitListFallbackRound">{circuit.seasonRound ?? '—'}</span>
                <span className="circuitListFallbackText">
                  <strong>{circuitTitle(circuit)}</strong>
                  <span>{circuitMeta(circuit)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
