import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function readRepoFile(relativePath) {
  return readFileSync(new URL(`./${relativePath}`, import.meta.url), 'utf8')
}

const capacitorConfig = JSON.parse(readRepoFile('capacitor.config.json'))
const androidManifest = readRepoFile('android/app/src/main/AndroidManifest.xml')
const styles = readRepoFile('android/app/src/main/res/values/styles.xml')
const stylesV31 = readRepoFile('android/app/src/main/res/values-v31/styles.xml')
const stylesV35 = readRepoFile('android/app/src/main/res/values-v35/styles.xml')
const colors = readRepoFile('android/app/src/main/res/values/colors.xml')
const zhStrings = readRepoFile('android/app/src/main/res/values/strings.xml')
const enStrings = readRepoFile('android/app/src/main/res/values-en/strings.xml')
const filePaths = readRepoFile('android/app/src/main/res/xml/file_paths.xml')
const appCss = readRepoFile('src/App.css')
const privacyHtml = readRepoFile('public/privacy.html')
const packageJson = JSON.parse(readRepoFile('package.json'))

describe('Android stage 2 UX, splash, and permission lockdown', () => {
  it('configures SystemBars for native insets, cover viewport, and dark chrome', () => {
    expect(capacitorConfig.plugins.SystemBars).toEqual({
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    })
    expect(capacitorConfig.plugins.App?.enableEdgeGestureHandler).toBeUndefined()
  })

  it('locks portrait orientation, backup off, and a minimal permission set', () => {
    expect(androidManifest).toContain('android:screenOrientation="portrait"')
    expect(androidManifest).toContain('android:allowBackup="false"')
    expect(androidManifest).toContain('android.permission.INTERNET')
    expect(androidManifest).toContain('android.permission.ACCESS_NETWORK_STATE')
    expect(androidManifest).toContain('android.permission.VIBRATE')
    expect(androidManifest).not.toMatch(/ACCESS_FINE_LOCATION|READ_EXTERNAL_STORAGE|CAMERA|RECORD_AUDIO/)
  })

  it('uses the Android 12 splash theme, bilingual names, and cache-only FileProvider paths', () => {
    expect(colors).toContain('#050914')
    expect(styles).toContain('windowSplashScreenBackground')
    expect(styles).toContain('windowSplashScreenAnimatedIcon')
    expect(styles).toContain('postSplashScreenTheme')
    expect(styles).toContain('@color/native_shell_background')
    expect(stylesV31).toContain('android:windowSplashScreenBackground')
    expect(stylesV35).toContain('android:navigationBarColor')
    expect(zhStrings).toContain('GP 赛道地球仪')
    expect(enStrings).toContain('Grand Prix Globe')
    expect(filePaths).toContain('<cache-path')
    expect(filePaths).not.toContain('external-path')
  })

  it('adds Android-only safe-area CSS without changing the desktop web selectors', () => {
    expect(appCss).toContain('html[data-platform="android"]')
    expect(appCss).toContain('env(safe-area-inset-left)')
    expect(appCss).toContain('env(safe-area-inset-right)')
    expect(appCss).toContain('@media (min-width: 769px)')
    expect(appCss).toMatch(/\.brandRail \{\s*position: fixed;/)
    expect(packageJson.dependencies['@capacitor/browser']).toBeUndefined()
  })

  it('opens privacy policy outbound links in a new browsing context', () => {
    expect(privacyHtml).toContain('target="_blank"')
    expect(privacyHtml).toContain('rel="noopener noreferrer"')
    expect(privacyHtml).toContain('https://github.com/AeroCCC/f1-globe-explorer/issues')
  })
})
