// 赛道 A 生成中切到赛道 B 时，B 的生成按钮必须给出明确禁用原因，不能静默吞掉点击。
export function getAiGenerateActionState({
  currentCircuitId,
  generatingCircuitId = null,
  generationStatus = 'idle',
} = {}) {
  const generatingOtherCircuit =
    generationStatus === 'loading' &&
    Boolean(generatingCircuitId) &&
    Boolean(currentCircuitId) &&
    generatingCircuitId !== currentCircuitId

  if (generatingOtherCircuit) {
    return {
      disabled: true,
      label: '正在生成其他赛道分析…',
    }
  }

  if (generationStatus === 'loading' && generatingCircuitId === currentCircuitId) {
    return {
      disabled: true,
      label: '生成中',
    }
  }

  return {
    disabled: false,
    label: '生成 AI 分析',
  }
}
