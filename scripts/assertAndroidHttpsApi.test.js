import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  assertAndroidHttpsApiBaseUrl,
  readAndroidApiBaseUrl,
  runAndroidHttpsApiAssert,
} from './assertAndroidHttpsApi.js'

const ORIGINAL_VITE_API_BASE_URL = process.env.VITE_API_BASE_URL

afterEach(() => {
  if (ORIGINAL_VITE_API_BASE_URL === undefined) {
    delete process.env.VITE_API_BASE_URL
  } else {
    process.env.VITE_API_BASE_URL = ORIGINAL_VITE_API_BASE_URL
  }
})

function createAndroidEnvDir(files) {
  const envDir = mkdtempSync(join(tmpdir(), 'android-https-api-'))
  for (const [name, contents] of Object.entries(files)) {
    writeFileSync(join(envDir, name), contents)
  }
  return envDir
}

describe('assertAndroidHttpsApiBaseUrl', () => {
  it('accepts a non-empty absolute https URL', () => {
    expect(assertAndroidHttpsApiBaseUrl('https://f1-globe-zeta.vercel.app')).toBe(
      'https://f1-globe-zeta.vercel.app',
    )
    expect(assertAndroidHttpsApiBaseUrl('  https://api.example/v1  ')).toBe('https://api.example/v1')
  })

  it('rejects empty values, http URLs, and relative paths', () => {
    expect(() => assertAndroidHttpsApiBaseUrl('')).toThrow(/https/i)
    expect(() => assertAndroidHttpsApiBaseUrl('   ')).toThrow(/https/i)
    expect(() => assertAndroidHttpsApiBaseUrl(undefined)).toThrow(/https/i)
    expect(() => assertAndroidHttpsApiBaseUrl('http://f1-globe-zeta.vercel.app')).toThrow(/https/i)
    expect(() => assertAndroidHttpsApiBaseUrl('/api')).toThrow(/https/i)
    expect(() => assertAndroidHttpsApiBaseUrl('f1-globe-zeta.vercel.app')).toThrow(/https/i)
  })

  it('rejects https URLs missing the double slash even if WHATWG URL would accept them', () => {
    expect(() => assertAndroidHttpsApiBaseUrl('https:/example.com')).toThrow(/https/i)
    expect(() => assertAndroidHttpsApiBaseUrl('https:example.com')).toThrow(/https/i)
  })
})

describe('readAndroidApiBaseUrl', () => {
  it('reads the Vite android-mode value from .env.android', () => {
    delete process.env.VITE_API_BASE_URL
    const envDir = createAndroidEnvDir({
      '.env.android': 'VITE_PLATFORM=android\nVITE_API_BASE_URL=https://f1-globe-zeta.vercel.app\n',
    })

    expect(readAndroidApiBaseUrl({ envDir })).toBe('https://f1-globe-zeta.vercel.app')
  })

  it('does not fall back to .env.android when the process env value is an empty string', () => {
    process.env.VITE_API_BASE_URL = ''
    const envDir = createAndroidEnvDir({
      '.env.android': 'VITE_API_BASE_URL=https://f1-globe-zeta.vercel.app\n',
    })

    expect(readAndroidApiBaseUrl({ envDir })).toBe('')
    expect(() => runAndroidHttpsApiAssert({ envDir })).toThrow(/https/i)
  })

  it('honors .env.android.local overriding the API base to http and then rejects it', () => {
    delete process.env.VITE_API_BASE_URL
    const envDir = createAndroidEnvDir({
      '.env.android': 'VITE_API_BASE_URL=https://f1-globe-zeta.vercel.app\n',
      '.env.android.local': 'VITE_API_BASE_URL=http://override.example\n',
    })

    expect(readAndroidApiBaseUrl({ envDir })).toBe('http://override.example')
    expect(() => runAndroidHttpsApiAssert({ envDir })).toThrow(/https/i)
  })
})
