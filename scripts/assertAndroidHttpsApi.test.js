import { describe, expect, it } from 'vitest'
import {
  assertAndroidHttpsApiBaseUrl,
  readAndroidApiBaseUrl,
} from './assertAndroidHttpsApi.js'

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
})

describe('readAndroidApiBaseUrl', () => {
  it('prefers process env over .env.android contents', () => {
    expect(
      readAndroidApiBaseUrl({
        env: { VITE_API_BASE_URL: 'https://from-process.example' },
        envFileText: 'VITE_API_BASE_URL=https://from-file.example\n',
      }),
    ).toBe('https://from-process.example')
  })

  it('reads VITE_API_BASE_URL from .env.android when process env is empty', () => {
    expect(
      readAndroidApiBaseUrl({
        env: {},
        envFileText: 'VITE_PLATFORM=android\nVITE_API_BASE_URL=https://f1-globe-zeta.vercel.app\n',
      }),
    ).toBe('https://f1-globe-zeta.vercel.app')
  })
})
