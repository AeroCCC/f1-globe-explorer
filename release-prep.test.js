import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// 读取仓库根目录相对路径，供发版前置配置做静态校验。
function readRepoFile(relativePath) {
  return readFileSync(new URL(`./${relativePath}`, import.meta.url), 'utf8')
}

const privacyHtml = existsSync(new URL('./public/privacy.html', import.meta.url))
  ? readRepoFile('public/privacy.html')
  : ''
const codemagicYaml = existsSync(new URL('./codemagic.yaml', import.meta.url))
  ? readRepoFile('codemagic.yaml')
  : ''
const vercelIgnore = readRepoFile('.vercelignore')
const vercelConfig = JSON.parse(readRepoFile('vercel.json'))
const iosGuide = existsSync(new URL('./docs/IOS_CAPACITOR_GUIDE.md', import.meta.url))
  ? readRepoFile('docs/IOS_CAPACITOR_GUIDE.md')
  : ''

describe('iOS stage 5/6 release prep', () => {
  it('ships a bilingual privacy page with identity, policy, and support contacts', () => {
    expect(existsSync(new URL('./public/privacy.html', import.meta.url))).toBe(true)
    expect(privacyHtml).toContain('GP 赛道地球仪')
    expect(privacyHtml).toContain('Grand Prix Globe')
    expect(privacyHtml).toContain('com.aeroccc.gpglobe')
    expect(privacyHtml).toContain('https://github.com/AeroCCC/f1-globe-explorer/issues')
    expect(privacyHtml).toContain('2026-12-22')
    expect(privacyHtml).toContain('NSPrivacyTracking')
    expect(privacyHtml).toMatch(/不收集|不存储|不出售/)
    expect(privacyHtml).toMatch(/does not collect|do not collect|does not store|does not sell/i)
    expect(privacyHtml).toMatch(/非官方|独立/)
    expect(privacyHtml).toMatch(/Formula One|FIA/)
    expect(privacyHtml).toMatch(/Privacy Policy|privacy policy/i)
    expect(privacyHtml).toContain('#050914')
    expect(privacyHtml).not.toMatch(/https?:\/\/[^"' ]+\.(css|woff2?|ttf)/i)
  })

  it('defines a Codemagic iOS TestFlight workflow for the SPM Xcode project', () => {
    expect(existsSync(new URL('./codemagic.yaml', import.meta.url))).toBe(true)
    expect(codemagicYaml).toMatch(/^workflows:\s*$/m)
    expect(codemagicYaml).toContain('ios-testflight:')
    expect(codemagicYaml).toContain('instance_type: mac_mini_m2')
    expect(codemagicYaml).toContain('max_build_duration: 60')
    expect(codemagicYaml).toContain('com.aeroccc.gpglobe')
    expect(codemagicYaml).toContain('node: 24')
    expect(codemagicYaml).toContain('npm run cap:sync:ios')
    expect(codemagicYaml).toContain('--project')
    expect(codemagicYaml).not.toContain('--workspace')
    expect(codemagicYaml).toContain('submit_to_testflight: true')
    expect(codemagicYaml).toContain('submit_to_app_store: false')
    expect(codemagicYaml).toContain('app-store-connect get-latest-testflight-build-number')
    expect(codemagicYaml).toContain('agvtool new-version -all')
    expect(codemagicYaml).toContain('YOUR_APP_STORE_APPLE_ID')
  })

  it('keeps Codemagic out of Vercel deploys and rewrites /privacy without functions', () => {
    expect(vercelIgnore).toContain('codemagic.yaml')
    expect(vercelConfig.functions).toBeUndefined()
    expect(vercelConfig).toMatchObject({
      framework: 'vite',
      buildCommand: 'npm run build',
      outputDirectory: 'dist',
    })
    expect(vercelConfig.rewrites).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: '/privacy',
          destination: '/privacy.html',
        }),
      ]),
    )
  })

  it('documents Apple setup, Codemagic release, device QA, and App Store review', () => {
    expect(existsSync(new URL('./docs/IOS_CAPACITOR_GUIDE.md', import.meta.url))).toBe(true)
    expect(iosGuide).toContain('https://f1-globe-zeta.vercel.app/privacy')
    expect(iosGuide).toContain('com.aeroccc.gpglobe')
    expect(iosGuide).toMatch(/Apple Developer|账号就绪/)
    expect(iosGuide).toMatch(/Codemagic/)
    expect(iosGuide).toMatch(/TestFlight/)
    expect(iosGuide).toMatch(/MARKETING_VERSION/)
    expect(iosGuide).toMatch(/CURRENT_PROJECT_VERSION/)
    expect(iosGuide).toMatch(/真机验收/)
    expect(iosGuide).toMatch(/提审清单|App Store 提审/)
    expect(iosGuide).toMatch(/不收集数据/)
  })
})
