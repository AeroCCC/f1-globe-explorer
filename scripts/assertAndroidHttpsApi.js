import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadEnv } from 'vite'

const HTTPS_ABSOLUTE_PREFIX = /^https:\/\//i

// 构建前校验：Android 包必须打进非空绝对 https:// API 地址。
// 先做前缀检查，避免 WHATWG URL 把 https:/example.com、https:example.com 也解析成合法 https。
export function assertAndroidHttpsApiBaseUrl(rawValue) {
  const value = String(rawValue ?? '').trim()
  if (value === '' || !HTTPS_ABSOLUTE_PREFIX.test(value)) {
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

// 与 vite build --mode android 使用同一套 loadEnv，覆盖 .env.android.local、空进程变量和 BOM。
export function readAndroidApiBaseUrl({
  envDir = process.cwd(),
} = {}) {
  const env = loadEnv('android', envDir, 'VITE_')
  return env.VITE_API_BASE_URL
}

export function runAndroidHttpsApiAssert(options = {}) {
  return assertAndroidHttpsApiBaseUrl(readAndroidApiBaseUrl(options))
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
