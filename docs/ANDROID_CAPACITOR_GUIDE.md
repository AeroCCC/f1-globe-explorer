# GP 赛道地球仪 Android 打包与内测操作指南

本文覆盖 Windows 本地环境、Release 签名、GitHub `android-release` 环境保护、本地打包安装，以及 A3 小范围内测验收。当前阶段只做签名机制、Linux CI 与内测准备，不包含隐私门禁弹窗，也不面向公开分发。

应用身份：

- 中文名：GP 赛道地球仪
- 英文名：Grand Prix Globe
- 包名：`com.aeroccc.gpglobe`
- 默认版本：`versionName` `1.0.0`，`versionCode` `1`
- 隐私政策：https://f1-globe-zeta.vercel.app/privacy

## 1. Windows 本地环境要求

请在 Windows 本机准备：

- Node 24.x（与仓库 `package.json` 的 `engines.node` 一致）
- JDK 21
- Android Studio 2026.1.4 或更高版本，并安装 Android SDK Platform 37 与对应 Build-Tools 37
- 可选：USB 调试用的 `adb`（Android SDK Platform-Tools）

首次检出或切换到包含 Android 工程的提交后，必须先安装依赖并执行完整同步：

```powershell
npm ci
npm run cap:sync:android
```

`cap:sync:android` 与 `cap:copy:android` 的区别：

- `npm run cap:sync:android`：先执行 `npm run build:android`（校验 `VITE_API_BASE_URL` 为非空绝对 `https://` 地址，再按 android 模式构建前端），然后运行 `npx cap sync android`。`sync` 会复制 Web 资产，并同步 Capacitor 插件、Gradle 依赖与原生工程配置。首次检出、插件变更、或 `android/` 工程文件更新后必须跑这一条。
- `npm run cap:copy:android`：同样先构建 Android 前端，但只运行 `npx cap copy android`，仅把 `dist` 复制进 `android/app/src/main/assets/public/`，不会更新原生插件与 Gradle 工程。仅在确认原生工程已同步、只改了前端代码时使用。

未执行 `cap:sync:android` 就直接用 Android Studio 打开工程，常见结果是缺少 Web 资产或插件模块，Debug 包无法安装或启动白屏。

## 2. 生成 PKCS12 Release Keystore

正式 Release Keystore 必须由你本人在 Windows 本地生成，不要把 `.keystore` / `.jks` / 密码发给他人，也不要提交到 Git。请把文件放到仓库之外，例如 `C:\keys\`。

在 PowerShell 中执行（按提示输入仓库密码、密钥密码与证书信息）：

```powershell
New-Item -ItemType Directory -Force -Path C:\keys | Out-Null
keytool -genkeypair -v `
  -keystore C:\keys\gp-globe-release.keystore `
  -alias gpglobe `
  -keyalg RSA `
  -keysize 3072 `
  -validity 10000 `
  -storetype PKCS12
```

PKCS12 格式下，密钥密码必须与仓库密码一致。生成后立刻做离线加密备份：将 keystore 与密码分别存入加密 U 盘或密码管理器，至少保留两份异地副本。丢失 Release Keystore 后，已安装用户将无法覆盖升级。

查看证书 SHA-256 / MD5 指纹：

```powershell
keytool -list -v -keystore C:\keys\gp-globe-release.keystore -alias gpglobe
```

请记录输出中的 `SHA256:` 与 `MD5:`（或 `SHA1:`）指纹，后续应用市场、厂商推送或完整性核对会用到。不要把 keystore 文件本身发到聊天或工单。

## 3. 配置 GitHub `android-release` Environment、Secrets 与 Variables

受保护的 Release 构建只在手动触发 `workflow_dispatch` 或推送 `android-v*` tag 时运行，并绑定 GitHub Environment `android-release`。Pull Request 与 fork PR 不会进入该 Job，也读不到签名 Secrets。

**首次运行 Release Job 前必须完成以下配置：**

1. 打开仓库 **Settings → Environments → New environment**，名称填写 `android-release`。
2. **必配 Required reviewers**：至少指定一名审查人，避免未经确认的 Release 构建。
3. **必配 Deployment branches and tags**：仅允许 `main` 与 `android-v*`，禁止其他分支读取签名 Secrets。
4. 在该 Environment 中新增 4 个 Secrets（不要配到仓库级明文变量里）：
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
5. 用 PowerShell 把本地 keystore 转成单行 Base64，再粘贴到 `ANDROID_KEYSTORE_BASE64`：

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\keys\gp-globe-release.keystore"))
```

6. 可选：在仓库或该 Environment 中配置 Variables：
   - `VITE_API_BASE_URL`
   - `VITE_SHARE_SITE_URL`

CI 只会在 Variable **非空** 时导出到环境变量。若留空，构建继续使用仓库内 `.env.android` 的 `https://` 生产地址，避免空字符串覆盖导致 Android 构建失败。

手动触发 Release 工作流时：

- `build_aab` 默认 `false`，只打 APK；设为 `true` 时额外执行 `bundleRelease`
- 可选填写 `version_name` / `version_code`；`version_code` 必须是正整数

推送 `android-v*` tag 触发 Release 前，必须先提交递增后的 `versionName` 与 `versionCode`。默认值分别是 `1.0.0` 与 `1`；可通过修改 `android/app/build.gradle` 默认值，或在构建时注入 `-PversionName` / `-PversionCode`、`ANDROID_VERSION_NAME` / `ANDROID_VERSION_CODE`。tag 去掉 `android-v` 前缀后必须与本次生效的 `versionName` 一致，例如 tag `android-v1.0.1` 不能打出默认 `1.0.0`。

工作流会把 Base64 解码到 runner 临时路径，构建结束后无论成败都会删除临时 keystore。日志中不会打印密钥、密码或 Base64 内容。

**公开仓库风险：** GitHub Actions Artifact 可被已登录 GitHub 的用户下载。Release Artifact 仅保留 1 天；下载后应立即删除该 Artifact。未备案内测阶段优先使用本地签发包，不要依赖公开仓库里的 CI 产物做分发。

## 4. 本地 `keystore.properties` 与 Debug / Release 打包

本地 Release 签名可二选一，且 **环境变量优先于** `android/keystore.properties`：

1. 设置环境变量：`ANDROID_KEYSTORE_PATH`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`
2. 或创建本地文件 `android/keystore.properties`（该文件与 `*.keystore` / `*.jks` / `local.properties` 一样 **严禁入库**）

`android/keystore.properties` 示例（请换成你自己的路径与密码，不要提交）。Windows 路径必须写成 `/` 或 `\\`，例如 `C:/keys/gp-globe-release.keystore`。PKCS12 格式下 `keyPassword` 必须与 `storePassword` 一致：

```properties
storeFile=C:/keys/gp-globe-release.keystore
storePassword=你的仓库密码
keyAlias=gpglobe
keyPassword=你的仓库密码
```

本地 Debug 打包（不需要 Release 密钥）：

```powershell
npm run cap:sync:android
cd android
.\gradlew.bat assembleDebug
cd ..
```

产物一般位于 `android\app\build\outputs\apk\debug\app-debug.apk`。

本地 Release 打包（缺少任一签名字段或 keystore 文件不存在时，Gradle 会直接失败，不会回退 Debug 签名）：

```powershell
npm run cap:sync:android
cd android
.\gradlew.bat assembleRelease
# 如需 AAB：
.\gradlew.bat bundleRelease
cd ..
```

可用环境变量或 Gradle 属性覆盖版本号，例如：

```powershell
$env:ANDROID_VERSION_NAME="1.0.1"
$env:ANDROID_VERSION_CODE="2"
cd android
.\gradlew.bat assembleRelease -PversionName=1.0.1 -PversionCode=2
cd ..
```

USB 覆盖安装（保留应用数据，适合内测升级）。以下命令在仓库根目录执行：

```powershell
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
adb install -r android\app\build\outputs\apk\release\app-release.apk
```

覆盖升级要求：新包与已安装包使用同一签名，且 `versionCode` 递增。Debug 包与 Release 包签名不同，不能互相覆盖，需先卸载再装。

## 5. A3 小范围内测验收清单

仅发给知情内测人员，使用 Release 签名包。逐项记录结果：

- [ ] Wi-Fi / 移动数据双网切换：两种网络下均可加载赛道列表、历史与赛历；切换网络后无需重装即可恢复请求。
- [ ] AI 125s 长请求与缓存命中：主动生成 AI 解读时可等待最长约 125 秒；再次打开同一赛道应命中缓存，避免重复长请求。
- [ ] 弱网 / 断网提示：弱网或飞行模式下有明确失败或离线提示，恢复网络后可重试，页面不卡死。
- [ ] 连续 20 次前后台切换：验证进入后台后 3D 地球暂停渲染，回到前台后恢复交互；必要时可按提示重建 WebGL。
- [ ] 记录帧率、冷启动耗时与 APK 包体积，作为后续对比基线。
- [ ] 国产 ROM 外部安装来源提示：部分系统会拦截未知来源 APK，需在系统设置中允许本次安装来源后再装。
- [ ] **未备案阶段不公开扩散**：当前包仅限小范围内测，不得上传公开网盘、应用市场或公开社群。

内测结束后回收安装包，并继续把 Release Keystore 与 4 个 GitHub Secrets 留在你本人控制的离线备份与 GitHub Environment 中。
