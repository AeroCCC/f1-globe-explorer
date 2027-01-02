export function resolveAiGenerationErrorMessage(error) {
  const message = typeof error?.message === 'string' && error.message ? error.message : 'AI 分析生成失败'
  const code = typeof error?.code === 'string' ? error.code : ''

  // 优先按后端 error.code 匹配，避免依赖中文关键字。
  if (code === 'AI_BUSY') {
    return '本地模型正忙，请稍后再试'
  }

  if (code === 'AI_TIMEOUT') {
    return '生成等待超时。后台可能仍在继续生成并写入缓存，稍后重新打开即可查看。'
  }

  if (code === 'AI_UNAVAILABLE') {
    return message || '本地模型服务不可用，请稍后重试'
  }

  if (code === 'AI_GENERATION_DISABLED' || code === 'AI_ADMIN_TOKEN_INVALID') {
    return '工程解读准备中，稍后回来查看'
  }

  if (code === 'AI_RATE_LIMITED') {
    return '当前生成请求较多，请稍后再试'
  }

  if (code === 'AI_RATE_LIMIT_UNAVAILABLE') {
    return '生成服务暂不可用'
  }

  // 前端自身超时或旧错误对象没有 code 时，保留可读兜底。
  if (message.includes('超时')) {
    return '生成等待超时。后台可能仍在继续生成并写入缓存，稍后重新打开即可查看。'
  }

  if (message.includes('正忙')) {
    return '本地模型正忙，请稍后再试'
  }

  return message
}
