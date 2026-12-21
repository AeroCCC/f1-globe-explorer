import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const capacitorConfig = JSON.parse(readFileSync(new URL('./capacitor.config.json', import.meta.url), 'utf8'))
const envIos = readFileSync(new URL('./.env.ios', import.meta.url), 'utf8')
const infoPlist = readFileSync(new URL('./ios/App/App/Info.plist', import.meta.url), 'utf8')
const zhHansStrings = readFileSync(new URL('./ios/App/App/zh-Hans.lproj/InfoPlist.strings', import.meta.url), 'utf8')
const enStrings = readFileSync(new URL('./ios/App/App/en.lproj/InfoPlist.strings', import.meta.url), 'utf8')
const privacyManifest = readFileSync(new URL('./ios/App/App/PrivacyInfo.xcprivacy', import.meta.url), 'utf8')
const projectPbxproj = readFileSync(new URL('./ios/App/App.xcodeproj/project.pbxproj', import.meta.url), 'utf8')

function plistStringValues(plistText, key) {
  const pattern = new RegExp(`<key>${key}</key>\\s*<array>([\\s\\S]*?)</array>`)
  const match = plistText.match(pattern)
  if (!match) {
    return null
  }

  return [...match[1].matchAll(/<string>([^<]+)<\/string>/g)].map((entry) => entry[1])
}

function plistHasEmptyArray(plistText, key) {
  return new RegExp(`<key>${key}</key>\\s*<array\\s*/>`).test(plistText)
    || new RegExp(`<key>${key}</key>\\s*<array>\\s*</array>`).test(plistText)
}

describe('capacitor iOS skeleton config', () => {
  it('locks Capacitor identity, webDir, iOS scheme, and native chrome', () => {
    expect(capacitorConfig).toMatchObject({
      appId: 'com.aeroccc.gpglobe',
      appName: 'GP 赛道地球仪',
      webDir: 'dist',
      server: {
        iosScheme: 'capacitor',
      },
      ios: {
        contentInset: 'never',
        backgroundColor: '#050914',
      },
    })
  })

  it('points the iOS Vite mode at the production API without secrets', () => {
    expect(envIos).toContain('VITE_API_BASE_URL=https://f1-globe-zeta.vercel.app')
    expect(envIos).toContain('VITE_PLATFORM=ios')
    expect(envIos).not.toMatch(/DATABASE_URL=/)
    expect(envIos).not.toMatch(/DEEPSEEK_API_KEY=/)
    expect(envIos).not.toMatch(/sk-/)
  })

  it('locks Info.plist to portrait and localized display name', () => {
    expect(plistStringValues(infoPlist, 'UISupportedInterfaceOrientations')).toEqual([
      'UIInterfaceOrientationPortrait',
    ])
    expect(plistStringValues(infoPlist, 'UISupportedInterfaceOrientations~ipad')).toEqual([
      'UIInterfaceOrientationPortrait',
    ])
    expect(infoPlist).toMatch(/<key>CFBundleDisplayName<\/key>\s*<string>GP 赛道地球仪<\/string>/)
    expect(infoPlist).toMatch(/<key>LSHasLocalizedDisplayName<\/key>\s*<true\/>/)
  })

  it('localizes the home screen name in zh-Hans and en', () => {
    expect(zhHansStrings).toContain('CFBundleDisplayName = "GP 赛道地球仪";')
    expect(enStrings).toContain('CFBundleDisplayName = "Grand Prix Globe";')
  })

  it('declares a non-tracking empty privacy manifest', () => {
    expect(privacyManifest).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/)
    expect(plistHasEmptyArray(privacyManifest, 'NSPrivacyTrackingDomains')).toBe(true)
    expect(plistHasEmptyArray(privacyManifest, 'NSPrivacyCollectedDataTypes')).toBe(true)
    expect(plistHasEmptyArray(privacyManifest, 'NSPrivacyAccessedAPITypes')).toBe(true)
  })

  it('registers bundle id, version, privacy manifest, and localized strings in Xcode', () => {
    const bundleIds = [...projectPbxproj.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((entry) => entry[1])
    const marketingVersions = [...projectPbxproj.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((entry) => entry[1])
    const projectVersions = [...projectPbxproj.matchAll(/CURRENT_PROJECT_VERSION = ([^;]+);/g)].map((entry) => entry[1])

    expect(bundleIds.length).toBeGreaterThanOrEqual(2)
    expect(bundleIds.every((value) => value === 'com.aeroccc.gpglobe')).toBe(true)
    expect(marketingVersions.length).toBeGreaterThanOrEqual(2)
    expect(marketingVersions.every((value) => value === '1.0.0')).toBe(true)
    expect(projectVersions.length).toBeGreaterThanOrEqual(2)
    expect(projectVersions.every((value) => value === '1')).toBe(true)

    expect(projectPbxproj).toContain('PrivacyInfo.xcprivacy')
    expect(projectPbxproj).toContain('PrivacyInfo.xcprivacy in Resources')
    expect(projectPbxproj).toContain('InfoPlist.strings')
    expect(projectPbxproj).toContain('InfoPlist.strings in Resources')
    expect(projectPbxproj).toContain('isa = PBXVariantGroup')
    expect(projectPbxproj).toContain('en.lproj/InfoPlist.strings')
    expect(projectPbxproj).toContain('zh-Hans.lproj/InfoPlist.strings')
    expect(projectPbxproj).toContain('"zh-Hans"')
  })
})
