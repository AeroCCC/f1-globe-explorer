import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let crc = index
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) === 1 ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1)
    }
    table[index] = crc >>> 0
  }
  return table
})()

// 纯 Node 计算 ZIP STORE 所需 CRC32，避免依赖系统 zip CLI。
function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function dosDateTime(date = new Date()) {
  const dosTime = ((date.getHours() & 0x1f) << 11)
    | ((date.getMinutes() & 0x3f) << 5)
    | (Math.floor(date.getSeconds() / 2) & 0x1f)
  const dosDate = (((date.getFullYear() - 1980) & 0x7f) << 9)
    | (((date.getMonth() + 1) & 0xf) << 5)
    | (date.getDate() & 0x1f)
  return { dosTime, dosDate }
}

// 构造最小标准 ZIP（STORE method 0），生成的 .apk 可被 unzip 解压。
function writeStoreZip(zipPath, files) {
  const { dosTime, dosDate } = dosDateTime()
  const localParts = []
  const centralParts = []
  let offset = 0

  for (const file of files) {
    const nameBuffer = Buffer.from(file.name, 'utf8')
    const dataBuffer = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data)
    const checksum = crc32(dataBuffer)
    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(0, 6)
    localHeader.writeUInt16LE(0, 8)
    localHeader.writeUInt16LE(dosTime, 10)
    localHeader.writeUInt16LE(dosDate, 12)
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(dataBuffer.length, 18)
    localHeader.writeUInt32LE(dataBuffer.length, 22)
    localHeader.writeUInt16LE(nameBuffer.length, 26)
    localHeader.writeUInt16LE(0, 28)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(0, 8)
    centralHeader.writeUInt16LE(0, 10)
    centralHeader.writeUInt16LE(dosTime, 12)
    centralHeader.writeUInt16LE(dosDate, 14)
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(dataBuffer.length, 20)
    centralHeader.writeUInt32LE(dataBuffer.length, 24)
    centralHeader.writeUInt16LE(nameBuffer.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)

    localParts.push(localHeader, nameBuffer, dataBuffer)
    centralParts.push(centralHeader, nameBuffer)
    offset += localHeader.length + nameBuffer.length + dataBuffer.length
  }

  const centralDirectory = Buffer.concat(centralParts)
  const endRecord = Buffer.alloc(22)
  endRecord.writeUInt32LE(0x06054b50, 0)
  endRecord.writeUInt16LE(0, 4)
  endRecord.writeUInt16LE(0, 6)
  endRecord.writeUInt16LE(files.length, 8)
  endRecord.writeUInt16LE(files.length, 10)
  endRecord.writeUInt32LE(centralDirectory.length, 12)
  endRecord.writeUInt32LE(offset, 16)
  endRecord.writeUInt16LE(0, 20)

  writeFileSync(zipPath, Buffer.concat([...localParts, centralDirectory, endRecord]))
}

function commandAvailable(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  return result.status === 0
}

// Linux / GitHub Actions 必须实跑脚本；仅 Windows 在 bash/unzip 不可用时跳过，避免误挂。
const isWin32 = process.platform === 'win32'
const bashAvailable = !isWin32 || commandAvailable('bash', ['-lc', 'exit 0'])
const unzipAvailable = !isWin32 || commandAvailable('unzip', ['-v'])

// 读取仓库根目录相对路径，供 A3 签名、CI 与文档做静态校验。
function readRepoFile(relativePath) {
  return readFileSync(new URL(`./${relativePath}`, import.meta.url), 'utf8')
}

const workflowYaml = existsSync(new URL('./.github/workflows/android.yml', import.meta.url))
  ? readRepoFile('.github/workflows/android.yml')
  : ''
const setupAndroidSdk = existsSync(new URL('./.github/scripts/setup-android-sdk.sh', import.meta.url))
  ? readRepoFile('.github/scripts/setup-android-sdk.sh')
  : ''
const appGradle = readRepoFile('android/app/build.gradle')
const rootGitignore = readRepoFile('.gitignore')
const androidGitignore = readRepoFile('android/.gitignore')
const androidGuide = existsSync(new URL('./docs/ANDROID_CAPACITOR_GUIDE.md', import.meta.url))
  ? readRepoFile('docs/ANDROID_CAPACITOR_GUIDE.md')
  : ''
const packageJson = JSON.parse(readRepoFile('package.json'))

function extractJobBlock(yamlText, jobId) {
  const start = yamlText.search(new RegExp(`^ {2}${jobId}:`, 'm'))
  if (start < 0) {
    return ''
  }

  const rest = yamlText.slice(start)
  const nextJobOffset = rest.slice(1).search(/^ {2}[A-Za-z0-9_-]+:/m)
  return nextJobOffset < 0 ? rest : rest.slice(0, nextJobOffset + 1)
}

const debugJob = extractJobBlock(workflowYaml, 'debug-apk')
const releaseJob = extractJobBlock(workflowYaml, 'release')

const requiredIgnorePatterns = [
  '*.jks',
  '*.keystore',
  '*.apk',
  '*.aab',
  'keystore.properties',
  'local.properties',
]

describe('Android A3 release signing, Linux CI, and packaging guide', () => {
  it('keeps npm dependency lists unchanged for the A3 signing and CI work', () => {
    // 零新增 npm 依赖：A3 只改 Android 工程、CI、文档与测试。
    expect(packageJson.dependencies['@capacitor/android']).toMatch(/^\^9\./)
    expect(Object.keys(packageJson.dependencies).sort()).toEqual([
      '@capacitor/android',
      '@capacitor/app',
      '@capacitor/core',
      '@capacitor/haptics',
      '@capacitor/ios',
      '@capacitor/network',
      '@capacitor/share',
      '@capacitor/splash-screen',
      '@capacitor/status-bar',
      '@neondatabase/serverless',
      '@react-three/drei',
      '@react-three/fiber',
      'react',
      'react-dom',
      'three',
    ])
    expect(Object.keys(packageJson.devDependencies).sort()).toEqual([
      '@capacitor/cli',
      '@eslint/js',
      '@types/react',
      '@types/react-dom',
      '@vitejs/plugin-react',
      'eslint',
      'eslint-plugin-react-hooks',
      'eslint-plugin-react-refresh',
      'globals',
      'vercel',
      'vite',
      'vitest',
    ])
  })

  it('reads Release signing fields from env first, then keystore.properties, and never falls back to debug signing', () => {
    // 环境变量优先于本地不入库的 keystore.properties。
    expect(appGradle).toContain('ANDROID_KEYSTORE_PATH')
    expect(appGradle).toContain('ANDROID_KEYSTORE_PASSWORD')
    expect(appGradle).toContain('ANDROID_KEY_ALIAS')
    expect(appGradle).toContain('ANDROID_KEY_PASSWORD')
    expect(appGradle).toContain('keystore.properties')
    expect(appGradle).toMatch(/System\.getenv\(['"]ANDROID_KEYSTORE_PATH['"]\)/)
    expect(appGradle).toMatch(/signingConfigs\s*\{/)
    expect(appGradle).toMatch(/release\s*\{[\s\S]*signingConfig\s+signingConfigs\.release/)

    // 请求 Release 打包任务时缺密钥必须立刻失败，禁止静默回退 Debug 签名。
    expect(appGradle).toContain('GradleException')
    expect(appGradle).toContain('gradle.taskGraph.whenReady')
    expect(appGradle).toMatch(/packageRelease|packageReleaseBundle|signReleaseBundle/)
    expect(appGradle).toMatch(/assembleRelease|bundleRelease|Release/)
    expect(appGradle).toMatch(/禁止.*Debug 签名|绝不.*Debug 签名|不得回退.*[Dd]ebug/)
    expect(appGradle).not.toMatch(/signingConfig\s+signingConfigs\.debug/)
    expect(appGradle).toMatch(/assembleDebug/)
  })

  it('defaults versionName to 1.0.0 and versionCode to 1, with positive-integer versionCode checks', () => {
    expect(appGradle).toMatch(/['"]1\.0\.0['"]/)
    expect(appGradle).toContain('ANDROID_VERSION_NAME')
    expect(appGradle).toContain('ANDROID_VERSION_CODE')
    expect(appGradle).toMatch(/findProperty\(['"]versionName['"]\)|project\.hasProperty\(['"]versionName['"]\)/)
    expect(appGradle).toMatch(/findProperty\(['"]versionCode['"]\)|project\.hasProperty\(['"]versionCode['"]\)/)
    // versionCode 必须是正整数，非法值直接抛错。
    expect(appGradle).toMatch(/versionCode 必须为正整数|正整数/)
    expect(appGradle).toMatch(/\^\[1-9\]\[0-9\]\*\$|Integer\.parseInt|toInteger/)
    // 显式空串 -PversionCode= 不得静默回落默认值 1。
    expect(appGradle).toMatch(/hasProperty\(['"]versionCode['"]\)/)
    expect(appGradle).toMatch(/versionCode 不能为空|不能为空/)
    expect(appGradle).toMatch(/targetSdkVersion\s+rootProject\.ext\.targetSdkVersion/)
  })

  it('ignores keystores, packages, and local signing files in both gitignore files', () => {
    for (const ignoreFile of [rootGitignore, androidGitignore]) {
      for (const pattern of requiredIgnorePatterns) {
        expect(ignoreFile).toContain(pattern)
      }
    }
  })

  it('defines a Linux Android workflow whose PR job never touches secrets', () => {
    expect(existsSync(new URL('./.github/workflows/android.yml', import.meta.url))).toBe(true)
    expect(workflowYaml).toContain('ubuntu-latest')
    expect(workflowYaml).toMatch(/node-version:\s*['"]?24/)
    expect(workflowYaml).toMatch(/java-version:\s*['"]?21/)
    expect(workflowYaml).toMatch(/platforms;android-37/)
    expect(workflowYaml).toMatch(/build-tools;37/)
    // 禁止再走会安装废弃 tools 包的 setup-android Action，改为复用 runner 预装 sdkmanager。
    expect(workflowYaml).not.toContain('uses: android-actions/setup-android')
    expect(workflowYaml).toContain('setup-android-sdk.sh')
    expect(setupAndroidSdk).toContain('sdkmanager')
    expect(setupAndroidSdk).toContain('platforms;android-37')
    expect(setupAndroidSdk).toMatch(/build-tools;37/)
    expect(setupAndroidSdk).toContain('platform-tools')
    // 不得把已废弃的独立 tools 包传给 sdkmanager；build-tools 名称本身是合法的。
    expect(setupAndroidSdk).not.toMatch(/sdkmanager[^\n]*(?<!build-)(?<!platform-)\btools\b/)
    expect(workflowYaml).toMatch(/permissions:\s*\n\s*contents:\s*read/)
    expect(workflowYaml).toContain('pull_request')
    expect(workflowYaml).toMatch(/branches:\s*\n\s*-\s*main|branches:\s*\[main\]/)
    expect(workflowYaml).toContain('workflow_dispatch')

    expect(debugJob).not.toBe('')
    // PR / push 校验 Job 绝不引用任何 secrets。
    expect(debugJob).not.toMatch(/secrets\./)
    expect(debugJob).toContain('npm ci')
    expect(debugJob).toContain('npm run lint')
    expect(debugJob).toContain('npm test')
    expect(debugJob).toContain('npm run build')
    expect(debugJob).toContain('npm run build:ios')
    expect(debugJob).toContain('npm run cap:sync:android')
    expect(debugJob).toContain('setup-android-sdk.sh')
    expect(debugJob).toContain('./gradlew assembleDebug')
    expect(debugJob).toMatch(/chmod \+x .*gradlew|android\/gradlew/)
    expect(debugJob).toContain('aapt2 dump badging')
    expect(debugJob).toMatch(/aapt2 dump permissions|aapt dump permissions/)
    expect(debugJob).toContain('com.aeroccc.gpglobe')
    expect(debugJob).toMatch(/targetSdkVersion.*37|37.*targetSdkVersion/)
    expect(debugJob).toContain('android.permission.INTERNET')
    expect(debugJob).toContain('android.permission.ACCESS_NETWORK_STATE')
    expect(debugJob).toContain('android.permission.VIBRATE')
    expect(debugJob).toContain('com.aeroccc.gpglobe.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION')
    expect(debugJob).toMatch(/retention-days:\s*7/)
  })

  it('protects the Release job with environment, trigger allow-list, secret checks, and keystore cleanup', () => {
    expect(releaseJob).not.toBe('')
    expect(releaseJob).toContain('environment: android-release')
    // Release Job 仅允许手动触发或 android-v* tag，绝不响应 pull_request。
    expect(releaseJob).toMatch(/github\.event_name == 'workflow_dispatch'/)
    expect(releaseJob).toMatch(/startsWith\(github\.ref, 'refs\/tags\/android-v'\)/)
    expect(releaseJob).not.toMatch(/github\.event_name == 'pull_request'/)

    expect(workflowYaml).toContain('build_aab')
    expect(workflowYaml).toContain('version_name')
    expect(workflowYaml).toContain('version_code')
    expect(releaseJob).toContain('vars.VITE_API_BASE_URL')
    expect(releaseJob).toContain('vars.VITE_SHARE_SITE_URL')
    // Variables 仅在非空时导出，避免空字符串覆盖 .env.android。
    expect(releaseJob).toMatch(/VITE_API_BASE_URL[\s\S]*(-n|!= ''|non-empty|非空)/)
    expect(releaseJob).toMatch(/VITE_SHARE_SITE_URL[\s\S]*(-n|!= ''|non-empty|非空)/)

    expect(releaseJob).toContain('secrets.ANDROID_KEYSTORE_BASE64')
    expect(releaseJob).toContain('secrets.ANDROID_KEYSTORE_PASSWORD')
    expect(releaseJob).toContain('secrets.ANDROID_KEY_ALIAS')
    expect(releaseJob).toContain('secrets.ANDROID_KEY_PASSWORD')
    expect(releaseJob).toMatch(/\$RUNNER_TEMP\/release\.keystore|RUNNER_TEMP.*keystore/)
    expect(releaseJob).toMatch(/if:\s*always\(\)/)
    expect(releaseJob).toMatch(/rm -f/)
    expect(releaseJob).toContain('setup-android-sdk.sh')
    expect(releaseJob).toContain('assembleRelease')
    expect(releaseJob).toContain('bundleRelease')
    expect(releaseJob).toContain('apksigner verify --print-certs')
    expect(releaseJob).toContain('aapt2 dump badging')
    expect(releaseJob).toMatch(/https:\/\//)
    expect(releaseJob).toMatch(/SHA-256|sha256sum/)
    expect(releaseJob).toContain('GITHUB_STEP_SUMMARY')
    // 公开仓库 Artifact 可被登录用户下载，Release 产物只保留 1 天。
    expect(releaseJob).toMatch(/retention-days:\s*1/)
    expect(releaseJob).toContain('umask 077')
    expect(releaseJob).toMatch(/version_name[\s\S]*换行|reject_multiline/)
    expect(releaseJob).toMatch(/version_code[\s\S]*换行|reject_multiline/)
    expect(releaseJob).toContain('android-v')
    expect(releaseJob).toMatch(/versionName 不一致|tag 与当前 versionName/)
  })

  it('documents Windows packaging, keystore generation, GitHub secrets, and closed beta checks', () => {
    expect(existsSync(new URL('./docs/ANDROID_CAPACITOR_GUIDE.md', import.meta.url))).toBe(true)
    expect(androidGuide).toContain('Node 24')
    expect(androidGuide).toContain('JDK 21')
    expect(androidGuide).toContain('Android Studio 2026.1.4')
    expect(androidGuide).toContain('npm run cap:sync:android')
    expect(androidGuide).toContain('cap:copy:android')
    expect(androidGuide).toMatch(/PKCS12|pkcs12/)
    expect(androidGuide).toContain('3072')
    expect(androidGuide).toContain('10000')
    expect(androidGuide).toContain('keytool -list -v')
    expect(androidGuide).toContain('android-release')
    expect(androidGuide).toContain('ANDROID_KEYSTORE_BASE64')
    expect(androidGuide).toContain('[Convert]::ToBase64String([IO.File]::ReadAllBytes(')
    expect(androidGuide).toContain('keystore.properties')
    expect(androidGuide).toMatch(/严禁入库|不得入库|禁止入库/)
    expect(androidGuide).toContain('adb install -r')
    expect(androidGuide).toContain('cd ..')
    expect(androidGuide).toContain('C:\\keys\\gp-globe-release.keystore')
    expect(androidGuide).toMatch(/PKCS12[\s\S]*一致|密钥密码必须与仓库密码一致/)
    expect(androidGuide).toMatch(/Required reviewers/)
    expect(androidGuide).toMatch(/Deployment branches and tags/)
    expect(androidGuide).toMatch(/android-v\*/)
    expect(androidGuide).toMatch(/登录 GitHub 的用户下载|已登录 GitHub/)
    expect(androidGuide).toMatch(/Wi-Fi|移动数据/)
    expect(androidGuide).toContain('125')
    expect(androidGuide).toMatch(/弱网|断网/)
    expect(androidGuide).toMatch(/20 次|前后台/)
    expect(androidGuide).toMatch(/帧率|冷启动|包体积/)
    expect(androidGuide).toMatch(/国产 ROM|外部安装/)
    expect(androidGuide).toMatch(/未备案|不公开扩散/)
  })

  it.skipIf(isWin32 && !bashAvailable)('runs the APK permission script against a mock aapt2 and rejects sdk-23 sensitive permissions', () => {
    const workDir = mkdtempSync(join(tmpdir(), 'android-apk-assert-'))
    try {
    const apkPath = join(workDir, 'app-debug.apk')
    const fakeAapt2 = join(workDir, 'aapt2')
    writeFileSync(apkPath, 'fake-apk')

    const writeFakeAapt2 = (permissionsDump) => {
      writeFileSync(
        fakeAapt2,
        `#!/usr/bin/env bash
set -euo pipefail
if [ "$1" = "dump" ] && [ "$2" = "badging" ]; then
  echo "package: name='com.aeroccc.gpglobe' versionCode='1' versionName='1.0.0'"
  echo "targetSdkVersion:'37'"
  exit 0
fi
if [ "$1" = "dump" ] && [ "$2" = "permissions" ]; then
  cat <<'EOF'
${permissionsDump}
EOF
  exit 0
fi
exit 1
`,
      )
      chmodSync(fakeAapt2, 0o755)
    }

    writeFakeAapt2(`package: com.aeroccc.gpglobe
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.ACCESS_NETWORK_STATE'
uses-permission: name='android.permission.VIBRATE'
uses-permission: name='com.aeroccc.gpglobe.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`)

    const allowed = spawnSync('bash', ['.github/scripts/assert-android-apk.sh', apkPath], {
      cwd: new URL('.', import.meta.url),
      encoding: 'utf8',
      env: { ...process.env, AAPT2: fakeAapt2 },
    })
    // 仅白名单权限时脚本必须通过。
    expect(allowed.status).toBe(0)
    expect(allowed.stdout).toContain('权限白名单校验通过')

    writeFakeAapt2(`package: com.aeroccc.gpglobe
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.ACCESS_NETWORK_STATE'
uses-permission: name='android.permission.VIBRATE'
uses-permission-sdk-23: name='android.permission.ACCESS_FINE_LOCATION'`)

    const blocked = spawnSync('bash', ['.github/scripts/assert-android-apk.sh', apkPath], {
      cwd: new URL('.', import.meta.url),
      encoding: 'utf8',
      env: { ...process.env, AAPT2: fakeAapt2 },
    })
    // uses-permission-sdk-23 中的定位权限必须被同一白名单拦截。
    expect(blocked.status).not.toBe(0)
    expect(`${blocked.stdout}\n${blocked.stderr}`).toMatch(/ACCESS_FINE_LOCATION|未授权权限|白名单/)
    } finally {
      rmSync(workDir, { recursive: true, force: true })
    }
  })

  it.skipIf(isWin32 && (!bashAvailable || !unzipAvailable))('runs the HTTPS API script and does not pass on a same-origin share URL alone', () => {
    const workDir = mkdtempSync(join(tmpdir(), 'android-https-assert-'))
    try {
    const packApk = (name, contents) => {
      const apkPath = join(workDir, name)
      // 纯 Node 写入 STORE ZIP，不调用系统 zip 命令。
      writeStoreZip(apkPath, [
        { name: 'assets/public/assets/index.js', data: contents },
      ])
      return apkPath
    }

    const runHttpsAssert = (apkPath) => spawnSync('bash', ['.github/scripts/assert-android-https-api.sh', apkPath], {
      cwd: new URL('.', import.meta.url),
      encoding: 'utf8',
      env: {
        ...process.env,
        VITE_API_BASE_URL: 'https://f1-globe-zeta.vercel.app',
        VITE_SHARE_SITE_URL: 'https://f1-globe-zeta.vercel.app',
      },
    })

    const allowedApk = packApk(
      'allowed.apk',
      'const api="https://f1-globe-zeta.vercel.app"; fetch(api + "/api/circuits");\n',
    )
    const allowed = runHttpsAssert(allowedApk)
    expect(allowed.status).toBe(0)

    const shareOnlyApk = packApk(
      'share-only.apk',
      'const share="https://f1-globe-zeta.vercel.app/privacy";\n',
    )
    const shareOnly = runHttpsAssert(shareOnlyApk)
    // 仅有同域分享地址、没有 /api/circuits 时不得放行。
    expect(shareOnly.status).not.toBe(0)

    const httpApk = packApk(
      'http.apk',
      'const api="http://f1-globe-zeta.vercel.app"; fetch("/api/circuits");\n',
    )
    const httpResult = runHttpsAssert(httpApk)
    expect(httpResult.status).not.toBe(0)
    } finally {
      rmSync(workDir, { recursive: true, force: true })
    }
  })
})
