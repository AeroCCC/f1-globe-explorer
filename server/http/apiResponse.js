import { createErrorBody, createSuccessBody } from '../dto/circuitDto.js'

const DEFAULT_CORS_ALLOWED_ORIGINS = [
  'capacitor://localhost',
  'http://localhost',
  // Android Capacitor 默认源是精确的 https://localhost，禁止改成通配或后缀匹配。
  'https://localhost',
  'https://f1-globe-zeta.vercel.app',
]

export class ApiError extends Error {
  constructor(statusCode, code, message, details, headers) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.code = code
    this.details = details
    this.headers = headers
  }
}

export function sendSuccess(res, data, meta) {
  res.status(200).json(createSuccessBody(data, meta))
}

export function sendError(res, error) {
  const statusCode = error instanceof ApiError ? error.statusCode : 500
  const code = error instanceof ApiError ? error.code : 'INTERNAL_SERVER_ERROR'
  const message = error instanceof ApiError ? error.message : '接口服务暂时不可用'
  const details = error instanceof ApiError ? error.details : undefined

  if (error instanceof ApiError && error.headers) {
    for (const [headerName, headerValue] of Object.entries(error.headers)) {
      res.setHeader(headerName, headerValue)
    }
  }

  res.status(statusCode).json(createErrorBody(code, message, details))
}

export function enforceMethod(req, res, allowedMethods) {
  if (allowedMethods.includes(req.method)) {
    return
  }

  res.setHeader('Allow', allowedMethods.join(', '))
  throw new ApiError(405, 'METHOD_NOT_ALLOWED', '当前接口不支持该请求方法', {
    method: req.method,
    allowedMethods,
  })
}

export function extractCircuitId(req) {
  const rawCircuitId = req.query?.circuitId
  return Array.isArray(rawCircuitId) ? rawCircuitId[0] : rawCircuitId
}

export function getCorsAllowedOrigins(env = process.env) {
  const extraOrigins = String(env.CORS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  return [...new Set([...DEFAULT_CORS_ALLOWED_ORIGINS, ...extraOrigins])]
}

function readHeader(source, name) {
  if (!source) {
    return undefined
  }

  if (typeof source.getHeader === 'function') {
    return source.getHeader(name) ?? source.getHeader(name.toLowerCase())
  }

  return source[name] ?? source[name.toLowerCase()]
}

function getRequestOrigin(req) {
  const origin = readHeader(req.headers, 'origin')
  return Array.isArray(origin) ? origin[0] : origin
}

function appendVaryOrigin(res) {
  const existing = readHeader(res, 'Vary')
  if (existing == null || existing === '') {
    res.setHeader('Vary', 'Origin')
    return
  }

  const parts = String(existing)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

  if (!parts.some((part) => part.toLowerCase() === 'origin')) {
    parts.push('Origin')
  }

  res.setHeader('Vary', parts.join(', '))
}

function buildAllowedMethodsHeader(allowedMethods) {
  const methods = []

  for (const method of allowedMethods) {
    if (!methods.includes(method)) {
      methods.push(method)
    }
  }

  if (!methods.includes('OPTIONS')) {
    methods.push('OPTIONS')
  }

  return methods.join(', ')
}

export function applyCorsHeaders(req, res, allowedMethods) {
  appendVaryOrigin(res)

  const origin = getRequestOrigin(req)
  // CORS 只放行精确 Origin；https://localhost 不会匹配 https://localhost.evil.example 这类伪造来源。
  if (!origin || !getCorsAllowedOrigins().includes(origin)) {
    return
  }

  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Methods', buildAllowedMethodsHeader(allowedMethods))
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Max-Age', '86400')
}

export async function handleApiRoute(req, res, allowedMethods, handler) {
  try {
    applyCorsHeaders(req, res, allowedMethods)

    if (req.method === 'OPTIONS') {
      res.status(204).end()
      return
    }

    enforceMethod(req, res, allowedMethods)
    await handler(req, res)
  } catch (error) {
    sendError(res, error)
  }
}
