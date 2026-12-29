import { afterEach, describe, expect, it } from 'vitest'
import { ApiError, handleApiRoute, sendSuccess } from './apiResponse.js'

const ALLOWED_ORIGIN = 'https://f1-globe-zeta.vercel.app'
const ORIGINAL_CORS_ALLOWED_ORIGINS = process.env.CORS_ALLOWED_ORIGINS

function createResponse(initialHeaders = {}) {
  return {
    statusCode: 200,
    headers: { ...initialHeaders },
    body: null,
    ended: false,
    status(code) {
      this.statusCode = code
      return this
    },
    setHeader(name, value) {
      this.headers[name] = value
      return this
    },
    getHeader(name) {
      return this.headers[name]
    },
    json(payload) {
      this.body = payload
      return this
    },
    end(payload) {
      this.body = payload ?? this.body
      this.ended = true
      return this
    },
  }
}

async function callRoute({ method = 'GET', origin, allowedMethods = ['GET'], handler, headers = {} } = {}) {
  const req = {
    method,
    headers: {
      ...headers,
      ...(origin ? { origin } : {}),
    },
  }
  const res = createResponse(headers.vary ? { Vary: headers.vary } : {})
  await handleApiRoute(req, res, allowedMethods, handler ?? (async (_req, response) => {
    sendSuccess(response, { ok: true })
  }))
  return res
}

afterEach(() => {
  if (ORIGINAL_CORS_ALLOWED_ORIGINS === undefined) {
    delete process.env.CORS_ALLOWED_ORIGINS
  } else {
    process.env.CORS_ALLOWED_ORIGINS = ORIGINAL_CORS_ALLOWED_ORIGINS
  }
})

describe('API CORS and OPTIONS preflight', () => {
  it('returns 204 for OPTIONS before method enforcement and includes CORS headers for a whitelisted origin', async () => {
    const res = await callRoute({
      method: 'OPTIONS',
      origin: ALLOWED_ORIGIN,
      allowedMethods: ['GET'],
    })

    expect(res.statusCode).toBe(204)
    expect(res.ended).toBe(true)
    expect(res.body).toBeNull()
    expect(res.headers['Access-Control-Allow-Origin']).toBe(ALLOWED_ORIGIN)
    expect(res.headers.Vary).toBe('Origin')
    expect(res.headers['Access-Control-Allow-Methods']).toBe('GET, OPTIONS')
    expect(res.headers['Access-Control-Allow-Headers']).toBe('Content-Type')
    expect(String(res.headers['Access-Control-Max-Age'])).toBe('86400')
  })

  it('allows the default Capacitor and localhost origins', async () => {
    const capacitor = await callRoute({ origin: 'capacitor://localhost' })
    const localhost = await callRoute({ origin: 'http://localhost' })
    const androidLocalhost = await callRoute({ origin: 'https://localhost' })
    const production = await callRoute({ origin: ALLOWED_ORIGIN })

    expect(capacitor.headers['Access-Control-Allow-Origin']).toBe('capacitor://localhost')
    expect(localhost.headers['Access-Control-Allow-Origin']).toBe('http://localhost')
    expect(androidLocalhost.headers['Access-Control-Allow-Origin']).toBe('https://localhost')
    expect(production.headers['Access-Control-Allow-Origin']).toBe(ALLOWED_ORIGIN)
  })

  it('allows GET, POST, OPTIONS, and error responses from the Android https://localhost origin', async () => {
    const getRes = await callRoute({ origin: 'https://localhost' })
    const postRes = await callRoute({
      method: 'POST',
      origin: 'https://localhost',
      allowedMethods: ['POST'],
    })
    const optionsRes = await callRoute({
      method: 'OPTIONS',
      origin: 'https://localhost',
      allowedMethods: ['GET'],
    })
    const errorRes = await callRoute({
      origin: 'https://localhost',
      handler: async () => {
        throw new ApiError(404, 'CIRCUIT_NOT_FOUND', '未找到赛道')
      },
    })

    expect(getRes.statusCode).toBe(200)
    expect(getRes.headers['Access-Control-Allow-Origin']).toBe('https://localhost')
    expect(postRes.statusCode).toBe(200)
    expect(postRes.headers['Access-Control-Allow-Origin']).toBe('https://localhost')
    expect(optionsRes.statusCode).toBe(204)
    expect(optionsRes.headers['Access-Control-Allow-Origin']).toBe('https://localhost')
    expect(errorRes.statusCode).toBe(404)
    expect(errorRes.headers['Access-Control-Allow-Origin']).toBe('https://localhost')
  })

  it('does not set Access-Control-Allow-Origin for a non-whitelisted origin', async () => {
    const res = await callRoute({ origin: 'https://evil.example' })
    const lookalike = await callRoute({ origin: 'https://localhost.evil.example' })
    const httpLookalike = await callRoute({ origin: 'https://localhost.example' })

    expect(res.statusCode).toBe(200)
    expect(res.headers['Access-Control-Allow-Origin']).toBeUndefined()
    expect(res.headers.Vary).toBe('Origin')
    expect(lookalike.headers['Access-Control-Allow-Origin']).toBeUndefined()
    expect(httpLookalike.headers['Access-Control-Allow-Origin']).toBeUndefined()
  })

  it('rejects the Android localhost origin when a non-default port is present', async () => {
    const res = await callRoute({ origin: 'https://localhost:8080' })

    expect(res.statusCode).toBe(200)
    expect(res.headers['Access-Control-Allow-Origin']).toBeUndefined()
    expect(res.headers.Vary).toBe('Origin')
  })

  it('does not set Access-Control-Allow-Origin for OPTIONS preflight from a lookalike localhost origin', async () => {
    const res = await callRoute({
      method: 'OPTIONS',
      origin: 'https://localhost.evil.example',
      allowedMethods: ['GET'],
    })

    expect(res.statusCode).toBe(204)
    expect(res.ended).toBe(true)
    expect(res.headers['Access-Control-Allow-Origin']).toBeUndefined()
    expect(res.headers.Vary).toBe('Origin')
  })

  it('appends extra allowed origins from CORS_ALLOWED_ORIGINS after trimming empty items', async () => {
    process.env.CORS_ALLOWED_ORIGINS = ' https://preview.example , ,https://ios.example '

    const preview = await callRoute({ origin: 'https://preview.example' })
    const ios = await callRoute({ origin: 'https://ios.example' })
    const rejected = await callRoute({ origin: 'https://other.example' })

    expect(preview.headers['Access-Control-Allow-Origin']).toBe('https://preview.example')
    expect(ios.headers['Access-Control-Allow-Origin']).toBe('https://ios.example')
    expect(rejected.headers['Access-Control-Allow-Origin']).toBeUndefined()
  })

  it('appends Origin to an existing Vary header without overwriting or duplicating it', async () => {
    const appended = await callRoute({
      origin: ALLOWED_ORIGIN,
      headers: { vary: 'Accept-Encoding' },
    })
    const alreadyPresent = await callRoute({
      origin: ALLOWED_ORIGIN,
      headers: { vary: 'Accept-Encoding, Origin' },
    })

    expect(appended.headers.Vary).toBe('Accept-Encoding, Origin')
    expect(alreadyPresent.headers.Vary).toBe('Accept-Encoding, Origin')
  })

  it('does not duplicate OPTIONS in Access-Control-Allow-Methods', async () => {
    const res = await callRoute({
      method: 'OPTIONS',
      origin: ALLOWED_ORIGIN,
      allowedMethods: ['GET', 'POST', 'OPTIONS'],
    })

    expect(res.headers['Access-Control-Allow-Methods']).toBe('GET, POST, OPTIONS')
  })

  it.each([
    [400, 'BAD_REQUEST', '请求参数无效'],
    [404, 'CIRCUIT_NOT_FOUND', '未找到赛道'],
    [500, 'INTERNAL_SERVER_ERROR', '接口服务暂时不可用'],
    [503, 'DEEPSEEK_NOT_CONFIGURED', 'DeepSeek API key 未配置'],
  ])('includes CORS headers on %s error responses for a whitelisted origin', async (statusCode, code, message) => {
    const res = await callRoute({
      origin: ALLOWED_ORIGIN,
      handler: async () => {
        if (statusCode === 500) {
          throw new Error('boom')
        }
        throw new ApiError(statusCode, code, message)
      },
    })

    expect(res.statusCode).toBe(statusCode)
    expect(res.headers['Access-Control-Allow-Origin']).toBe(ALLOWED_ORIGIN)
    expect(res.headers.Vary).toBe('Origin')
    expect(res.body.ok).toBe(false)
  })

  it('includes CORS headers on 405 responses for a whitelisted origin', async () => {
    const res = await callRoute({
      method: 'POST',
      origin: ALLOWED_ORIGIN,
      allowedMethods: ['GET'],
    })

    expect(res.statusCode).toBe(405)
    expect(res.headers['Access-Control-Allow-Origin']).toBe(ALLOWED_ORIGIN)
    expect(res.headers['Access-Control-Allow-Methods']).toBe('GET, OPTIONS')
    expect(res.body.error.code).toBe('METHOD_NOT_ALLOWED')
  })

  it.each([
    [503, 'AI_BUSY', '本地模型正忙，请稍后再试'],
    [504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试'],
    [503, 'AI_UNAVAILABLE', '本地模型服务不可用，请稍后重试'],
  ])('passes through %s %s errors from handleApiRoute', async (statusCode, code, message) => {
    const res = await callRoute({
      allowedMethods: ['POST'],
      method: 'POST',
      handler: async () => {
        throw new ApiError(statusCode, code, message)
      },
    })

    expect(res.statusCode).toBe(statusCode)
    expect(res.body).toEqual({
      ok: false,
      error: { code, message },
    })
  })

  it('includes CORS headers on successful 200 responses for a whitelisted origin', async () => {
    const res = await callRoute({ origin: ALLOWED_ORIGIN })

    expect(res.statusCode).toBe(200)
    expect(res.headers['Access-Control-Allow-Origin']).toBe(ALLOWED_ORIGIN)
    expect(res.body.ok).toBe(true)
  })
})
