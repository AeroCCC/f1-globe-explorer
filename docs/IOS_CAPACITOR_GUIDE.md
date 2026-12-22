# GP 赛道地球仪 iOS 发版操作指南

本文记录 Apple Developer 账号就绪后的配置、Codemagic 构建与 TestFlight 分发、真机验收，以及 App Store 提审材料。当前仓库已完成不依赖开发者账号的工程前置：隐私政策页、Codemagic 流水线与本指南。

应用身份：

- 中文名：GP 赛道地球仪
- 英文名：Grand Prix Globe
- Bundle ID：`com.aeroccc.gpglobe`
- 隐私政策：https://f1-globe-zeta.vercel.app/privacy
- 技术支持：https://github.com/AeroCCC/f1-globe-explorer/issues

## 1. Apple Developer 账号就绪后的 4 步配置

1. 在 [Apple Developer Identifiers](https://developer.apple.com/account/resources/identifiers/list) 注册 Bundle ID `com.aeroccc.gpglobe`，Capabilities 保持默认即可。
2. 在 [App Store Connect](https://appstoreconnect.apple.com/) 新建 App，平台选 iOS，Bundle ID 选 `com.aeroccc.gpglobe`，并记下 App 信息页中的 **10 位数字 Apple ID**。
3. 在 App Store Connect 的用户与访问 → 集成 → App Store Connect API 生成密钥，下载一次性 `.p8` 文件，并保存 Issuer ID 与 Key ID。
4. 在 Codemagic 绑定 App Store Connect Integration（仓库占位名为 `app_store_connect_key`），并把 `codemagic.yaml` 中的 `APP_STORE_APPLE_ID: "YOUR_APP_STORE_APPLE_ID"` 替换为上一步的 10 位数字 Apple ID。同时确认 Automatic code signing 已能拉取 `com.aeroccc.gpglobe` 的 App Store 发行描述文件。

## 2. 触发 Codemagic 构建与 TestFlight 自动分发

1. 将本仓库接入 Codemagic，选择 `codemagic.yaml` 中的 `ios-testflight` 工作流。
2. 启动构建。流水线会依次执行 `npm ci`、`npm run cap:sync:ios`、`xcode-project use-profiles`、自动递增 Build 号，以及 `xcode-project build-ipa --project "$XCODE_PROJECT" --scheme "$XCODE_SCHEME"`。
3. 本工程是 Capacitor 9 **SPM** 架构，没有 CocoaPods `.xcworkspace`，因此必须使用 `--project`，不能改成 `--workspace`。
4. 构建成功后，`publishing.app_store_connect.submit_to_testflight: true` 会把 IPA 自动提交到 TestFlight；`submit_to_app_store: false` 表示不会自动送审正式版。

版本号管理：

- **营销版本** `MARKETING_VERSION`：面向用户的版本号，当前为 `1.0.0`。发新功能或修正式版本时，在 Xcode / `ios/App/App.xcodeproj/project.pbxproj` 中手动上调，例如 `1.0.1` 或 `1.1.0`。
- **Build 号** `CURRENT_PROJECT_VERSION`：每次上传 TestFlight 必须递增。流水线会查询 `app-store-connect get-latest-testflight-build-number "$APP_STORE_APPLE_ID"`，将结果 `+1` 后执行 `agvtool new-version -all`。若该 App 还没有任何 TestFlight 记录，则安全回退为 `1`。
- `agvtool` 需要工程启用 Apple Generic Versioning（`VERSIONING_SYSTEM = apple-generic`）。Info.plist 中的 `CFBundleShortVersionString` / `CFBundleVersion` 分别引用 `$(MARKETING_VERSION)` 与 `$(CURRENT_PROJECT_VERSION)`。

## 3. TestFlight iPhone 真机验收清单

在至少一台 iPhone 真机安装 TestFlight 构建后，逐项确认：

- [ ] 离线首屏：飞行模式启动后能看到深空启动页，并进入 3D 地球与赛道点位。
- [ ] 联网历史 / AI 解读：恢复网络后可打开历史冠军；主动点击后可生成或读取 AI 赛道解读。
- [ ] 1v1 对比与双高亮：选择两条赛道后，对比浮层数据正确，地球上两条赛道同时高亮。
- [ ] 触感 / 状态栏 / 启动页 / 原生分享：点选赛道有触感反馈，状态栏与启动页为深空底色，系统分享面板可打开。
- [ ] 前后台切换与 WebGL 恢复：切到后台再回到前台后，地球可继续交互；若上下文丢失，可按提示重建。
- [ ] 竖屏锁定与安全区：旋转设备仍保持竖屏，刘海、底部横条不遮挡关键控件。
- [ ] 发热与帧率：连续拖拽地球数分钟后无明显卡顿或异常发热。

## 4. App Store 提审清单

- 隐私政策 URL：https://f1-globe-zeta.vercel.app/privacy
- 技术支持 URL：https://github.com/AeroCCC/f1-globe-explorer/issues
- App 隐私标签：选择「不收集数据」。与 `PrivacyInfo.xcprivacy` 中的 `NSPrivacyTracking: false`、空的收集类型声明保持一致。
- 商标合规声明：本应用为独立非官方赛车赛道资料工具，与 Formula One World Championship / FIA 无任何关联。名称、图标与截图不得使用官方 F1 标识。
- 审核备注可直接粘贴以下中英文模板。

中文审核备注：

```text
本应用为独立非官方赛车赛道资料工具，与 Formula One World Championship / FIA 无任何关联。
应用不收集、不存储、不出售用户个人数据，无账号、无广告、无第三方追踪。
联网时仅请求自有服务端的公开赛历/历史数据，或在用户主动操作后请求 AI 赛道解读。
隐私政策：https://f1-globe-zeta.vercel.app/privacy
技术支持：https://github.com/AeroCCC/f1-globe-explorer/issues
```

English review notes:

```text
This is an independent unofficial motorsport circuit reference app and is not affiliated with the Formula One World Championship or the FIA.
The app does not collect, store, or sell personal data. There is no account system, advertising, or third-party tracking.
When online, it only requests public calendar/history data from our own servers, or AI circuit commentary after an explicit user action.
Privacy Policy: https://f1-globe-zeta.vercel.app/privacy
Support: https://github.com/AeroCCC/f1-globe-explorer/issues
```
