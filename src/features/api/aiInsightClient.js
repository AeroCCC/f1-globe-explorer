const DEFAULT_GET_TIMEOUT_MS = 8000
// POST 略大于后端默认 AI_TIMEOUT_MS（120000），让前端优先收到后端规范错误，而不是笼统网络超时。
const DEFAULT_POST_TIMEOUT_MS = 125000
const REQUEST_TIMEOUT_MESSAGE = '请求超时，请检查网络连接'

export function resolveApiUrl(path, baseUrl = import.meta.env?.VITE_API_BASE_URL) {
  if (baseUrl == null || String(baseUrl).trim() === '') {
    return path
  }

  const normalizedBaseUrl = String(baseUrl).trim().replace(/\/+$/, '')
  return `${normalizedBaseUrl}${path}`
}

export async function loadCircuits({ fetchImpl = fetch, timeoutMs, baseUrl } = {}) {
  return requestApi('/api/circuits', { fetchImpl, timeoutMs, baseUrl })
}

export async function loadCircuitHistory(circuitId, { fetchImpl = fetch, timeoutMs, baseUrl } = {}) {
  return requestApi(`/api/circuits/${encodeURIComponent(circuitId)}/history`, { fetchImpl, timeoutMs, baseUrl })
}

export async function loadCircuitCalendar(circuitId, { season, fetchImpl = fetch, timeoutMs, baseUrl } = {}) {
  const params = season ? `?season=${encodeURIComponent(season)}` : ''
  return requestApi(`/api/circuits/${encodeURIComponent(circuitId)}/calendar${params}`, {
    fetchImpl,
    timeoutMs,
    baseUrl,
  })
}

export async function getAiInsight(circuitId, { fetchImpl = fetch, timeoutMs, baseUrl } = {}) {
  return requestApi(`/api/circuits/${encodeURIComponent(circuitId)}/ai-insight`, { fetchImpl, timeoutMs, baseUrl })
}

export async function generateAiInsight(circuitId, { fetchImpl = fetch, timeoutMs, baseUrl } = {}) {
  const result = await requestApi(`/api/circuits/${encodeURIComponent(circuitId)}/ai-insight`, {
    fetchImpl,
    method: 'POST',
    timeoutMs,
    baseUrl,
  })

  return result.data
}

async function requestApi(path, { fetchImpl, method = 'GET', timeoutMs, baseUrl }) {
  const url = resolveApiUrl(path, baseUrl)
  const resolvedTimeoutMs = timeoutMs ?? (method === 'POST' ? DEFAULT_POST_TIMEOUT_MS : DEFAULT_GET_TIMEOUT_MS)
  const controller = new AbortController()
  const timeoutId = setTimeout(() => {
    controller.abort()
  }, resolvedTimeoutMs)

  try {
    const response = await fetchImpl(url, {
      method,
      signal: controller.signal,
    })
    let body

    try {
      // 超时控制覆盖到响应体解析，避免 headers 已返回但 json() 一直挂起。
      body = await readResponseJson(response, controller.signal)
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') {
        throw error
      }

      throw new Error('AI API 服务不可用，请使用 Vercel Dev 或部署环境', { cause: error })
    }

    if (!response.ok || body.ok === false) {
      const apiError = new Error(body.error?.message ?? 'AI 分析生成失败')
      // 把后端 error.code 透传到前端 Error，供抽屉按错误码展示提示。
      if (body?.error?.code) {
        apiError.code = body.error.code
      }
      throw apiError
    }

    return {
      data: body.data,
      meta: body.meta ?? {},
    }
  } catch (error) {
    if (controller.signal.aborted || error?.name === 'AbortError') {
      throw new Error(REQUEST_TIMEOUT_MESSAGE, { cause: error })
    }

    throw error
  } finally {
    clearTimeout(timeoutId)
  }
}

async function readResponseJson(response, signal) {
  if (signal.aborted) {
    const error = new Error('Aborted')
    error.name = 'AbortError'
    throw error
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      const error = new Error('Aborted')
      error.name = 'AbortError'
      reject(error)
    }

    signal.addEventListener('abort', onAbort, { once: true })
    Promise.resolve()
      .then(() => response.json())
      .then(
        (body) => {
          signal.removeEventListener('abort', onAbort)
          resolve(body)
        },
        (error) => {
          signal.removeEventListener('abort', onAbort)
          reject(error)
        },
      )
  })
}
