import { describe, expect, it } from 'vitest'
import { resolveAiGenerationErrorMessage } from './aiGenerationError'

describe('AI generation error message mapping', () => {
  it('maps AI_BUSY, AI_TIMEOUT, and AI_UNAVAILABLE by error code', () => {
    expect(resolveAiGenerationErrorMessage({ code: 'AI_BUSY', message: 'busy' })).toBe('本地模型正忙，请稍后再试')
    expect(resolveAiGenerationErrorMessage({ code: 'AI_TIMEOUT', message: 'timeout' })).toBe(
      '生成等待超时。后台可能仍在继续生成并写入缓存，稍后重新打开即可查看。',
    )
    expect(resolveAiGenerationErrorMessage({ code: 'AI_UNAVAILABLE', message: '本地模型服务不可用，请稍后重试' })).toBe(
      '本地模型服务不可用，请稍后重试',
    )
  })

  it('maps generation lock, auth, and rate-limit errors to friendly copy', () => {
    expect(resolveAiGenerationErrorMessage({ code: 'AI_GENERATION_DISABLED', message: 'denied' })).toBe(
      '工程解读准备中，稍后回来查看',
    )
    expect(resolveAiGenerationErrorMessage({ code: 'AI_ADMIN_TOKEN_INVALID', message: 'invalid' })).toBe(
      '工程解读准备中，稍后回来查看',
    )
    expect(resolveAiGenerationErrorMessage({ code: 'AI_RATE_LIMITED', message: 'limited' })).toBe(
      '当前生成请求较多，请稍后再试',
    )
    expect(resolveAiGenerationErrorMessage({ code: 'AI_RATE_LIMIT_UNAVAILABLE', message: 'down' })).toBe(
      '生成服务暂不可用',
    )
  })

  it('falls back to timeout wording or the original message when no known code is present', () => {
    expect(resolveAiGenerationErrorMessage(new Error('请求超时，请检查网络连接'))).toBe(
      '生成等待超时。后台可能仍在继续生成并写入缓存，稍后重新打开即可查看。',
    )
    expect(resolveAiGenerationErrorMessage(new Error('DeepSeek API key 未配置'))).toBe('DeepSeek API key 未配置')
    expect(resolveAiGenerationErrorMessage('boom')).toBe('AI 分析生成失败')
  })
})
