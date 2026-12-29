import { describe, expect, it } from 'vitest'
import { getAiGenerateActionState } from './aiGenerateAction'

describe('getAiGenerateActionState', () => {
  it('disables circuit B and explains that another circuit is still generating', () => {
    expect(
      getAiGenerateActionState({
        currentCircuitId: 'monaco',
        generatingCircuitId: 'marina_bay',
        generationStatus: 'loading',
      }),
    ).toEqual({
      disabled: true,
      label: '正在生成其他赛道分析…',
    })
  })

  it('keeps the current circuit button in the generating state', () => {
    expect(
      getAiGenerateActionState({
        currentCircuitId: 'monaco',
        generatingCircuitId: 'monaco',
        generationStatus: 'loading',
      }),
    ).toEqual({
      disabled: true,
      label: '生成中',
    })
  })
})
