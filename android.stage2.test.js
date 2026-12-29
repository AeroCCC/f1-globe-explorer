import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function readRepoFile(relativePath) {
  return readFileSync(new URL(`./${relativePath}`, import.meta.url), 'utf8')
}

function readRepoBuffer(relativePath) {
  return readFileSync(new URL(`./${relativePath}`, import.meta.url))
}

function pngInfo(relativePath) {
  const png = readRepoBuffer(relativePath)
  expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    bitDepth: png[24],
    colorType: png[25],
  }
}

const capacitorConfig = JSON.parse(readRepoFile('capacitor.config.json'))
const androidManifest = readRepoFile('android/app/src/main/AndroidManifest.xml')
const styles = readRepoFile('android/app/src/main/res/values/styles.xml')
const stylesV31 = readRepoFile('android/app/src/main/res/values-v31/styles.xml')
const stylesV35 = readRepoFile('android/app/src/main/res/values-v35/styles.xml')
const colors = readRepoFile('android/app/src/main/res/values/colors.xml')
const launcherBackground = readRepoFile('android/app/src/main/res/values/ic_launcher_background.xml')
const adaptiveIcon = readRepoFile('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')
const adaptiveRoundIcon = readRepoFile('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml')
const zhStrings = readRepoFile('android/app/src/main/res/values/strings.xml')
const enStrings = readRepoFile('android/app/src/main/res/values-en/strings.xml')
const filePaths = readRepoFile('android/app/src/main/res/xml/file_paths.xml')
const appCss = readRepoFile('src/App.css')
const privacyHtml = readRepoFile('public/privacy.html')
const packageJson = JSON.parse(readRepoFile('package.json'))

const densityForeground = {
  mdpi: 108,
  hdpi: 162,
  xhdpi: 216,
  xxhdpi: 324,
  xxxhdpi: 432,
}
const densityLegacy = {
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
}
const densitySplash = {
  mdpi: 288,
  hdpi: 432,
  xhdpi: 576,
  xxhdpi: 864,
  xxxhdpi: 1152,
}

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
    expect(styles).toContain('@drawable/splash_icon')
    expect(styles).toContain('postSplashScreenTheme')
    expect(styles).toContain('@color/native_shell_background')
    expect(stylesV31).toContain('android:windowSplashScreenBackground')
    expect(stylesV31).toContain('@drawable/splash_icon')
    expect(stylesV35).toContain('android:navigationBarColor')
    expect(zhStrings).toContain('app_name">GP 赛道地球仪')
    expect(zhStrings).toContain('title_activity_main">GP 赛道地球仪')
    expect(enStrings).toContain('app_name">Grand Prix Globe')
    expect(enStrings).toContain('title_activity_main">Grand Prix Globe')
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

  it('ships adaptive launcher icons, density bitmaps, and splash foregrounds without leftover masks', () => {
    expect(launcherBackground).toContain('#050914')
    expect(adaptiveIcon).toContain('@color/ic_launcher_background')
    expect(adaptiveIcon).toContain('@mipmap/ic_launcher_foreground')
    expect(adaptiveRoundIcon).toContain('@color/ic_launcher_background')
    expect(adaptiveRoundIcon).toContain('@mipmap/ic_launcher_foreground')

    for (const [density, size] of Object.entries(densityForeground)) {
      const foreground = pngInfo(`android/app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`)
      expect(foreground).toMatchObject({ width: size, height: size, colorType: 6 })
    }

    for (const [density, size] of Object.entries(densityLegacy)) {
      const square = pngInfo(`android/app/src/main/res/mipmap-${density}/ic_launcher.png`)
      const round = pngInfo(`android/app/src/main/res/mipmap-${density}/ic_launcher_round.png`)
      expect(square).toMatchObject({ width: size, height: size, colorType: 6 })
      expect(round).toMatchObject({ width: size, height: size, colorType: 6 })
    }

    for (const [density, size] of Object.entries(densitySplash)) {
      const splash = pngInfo(`android/app/src/main/res/drawable-${density}/splash_icon.png`)
      expect(splash).toMatchObject({ width: size, height: size, colorType: 6 })
    }

    expect(existsSync(new URL('./android/app/src/main/res/drawable/ic_launcher_background.xml', import.meta.url))).toBe(false)
    expect(existsSync(new URL('./android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml', import.meta.url))).toBe(false)
    expect(existsSync(new URL('./preview_masks.png', import.meta.url))).toBe(false)
    expect(existsSync(new URL('./uploads', import.meta.url))).toBe(false)

    const repoRootFiles = readdirSync(new URL('.', import.meta.url))
    expect(repoRootFiles).not.toContain('preview_masks.png')
    expect(repoRootFiles.filter((name) => /generate.*icon|tmp.*icon/i.test(name))).toEqual([])
  })
})
