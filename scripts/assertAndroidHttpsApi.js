import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ENV_LINE_PATTERN = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/

function stripEnvValue(rawValue) {
  const trimmed = String(rawValue ?? '').trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1)
  }

  return trimmed
}

export function parseEnvFileText(envFileText) {
  const parsed = {}

  for (const line of String(envFileText ?? '').split(/\r?\n/)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    const match = line.match(ENV_LINE_PATTERN)
    if (!match) continue
    parsed[match[1]] = stripEnvValue(match[2])
  }

  return parsed
}

// 构建前校验：Android 包必须打进非空绝对 https:// API 地址，拒绝空值、http:// 与相对路径。
export function assertAndroidHttpsApiBaseUrl(rawValue) {
  const value = String(rawValue ?? '').trim()
  if (value === '') {
    throw new Error('Android 构建要求 VITE_API_BASE_URL 为非空绝对 https:// 地址')
  }

  let parsed
  try {
    parsed = new URL(value)
  } catch {
    throw new Error('Android 构建要求 VITE_API_BASE_URL 为非空绝对 https:// 地址')
  }

  if (parsed.protocol !== 'https:' || parsed.hostname === '') {
    throw new Error('Android 构建要求 VITE_API_BASE_URL 为非空绝对 https:// 地址')
  }

  return value
}

export function readAndroidApiBaseUrl({
  env = process.env,
  envFileText,
} = {}) {
  const processValue = env?.VITE_API_BASE_URL
  if (typeof processValue === 'string' && processValue.trim() !== '') {
    return processValue.trim()
  }

  const fileValues = parseEnvFileText(envFileText)
  return fileValues.VITE_API_BASE_URL
}

function readDefaultEnvFileText() {
  try {
    return readFileSync(resolve(process.cwd(), '.env.android'), 'utf8')
  } catch {
    return ''
  }
}

export function runAndroidHttpsApiAssert(options = {}) {
  const apiBaseUrl = readAndroidApiBaseUrl({
    env: options.env ?? process.env,
    envFileText: options.envFileText ?? readDefaultEnvFileText(),
  })
  return assertAndroidHttpsApiBaseUrl(apiBaseUrl)
}

const isDirectRun = process.argv[1] != null
  && pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isDirectRun) {
  try {
    runAndroidHttpsApiAssert()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
