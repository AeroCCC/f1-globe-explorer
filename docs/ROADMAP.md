# F1 Globe Explorer 开发总纲（ROADMAP）

> **本文件是 F1 Globe Explorer 项目唯一的开发总纲。** 后续所有新改动、阶段变更与决策更新只更新本文件，不再另建分散的计划文档。
>
> - **项目定位**：面向中国大陆用户的 F1 赛道探索器。以 3D 地球为唯一主视觉入口，点击赛道点位后在详情抽屉中查看赛道概览、历史冠军、赛历与中文 AI 赛道工程解读。
> - **仓库 / 现网**：`AeroCCC/f1-globe-explorer`（公开仓库） / `https://f1-globe-zeta.vercel.app`
> - **基线**：`main` = `965e212e94a8955578e921dca650d7a915040e90`（PR #22）
> - **最后更新**：2027-01-02
> - **状态标记**：✅ 已完成 ｜ 🚧 推进中 ｜ ⛔ 未开始·公开前必做风险项 ｜ ⏸ 未开始·暂时搁置 ｜ ⏭ 未开始·按原决策延后

## 保留的操作指南索引

以下文件是操作手册，不是计划文档，长期保留：

| 文件 | 用途 |
| --- | --- |
| [`docs/ANDROID_CAPACITOR_GUIDE.md`](./ANDROID_CAPACITOR_GUIDE.md) | Android 打包与内测：Windows 环境、`keytool` 生成 Release Keystore、GitHub `android-release` Environment / Secrets、本地 `keystore.properties`、A3 内测验收清单 |
| [`docs/IOS_CAPACITOR_GUIDE.md`](./IOS_CAPACITOR_GUIDE.md) | iOS 发版：Apple Developer 配置、Codemagic 构建与 TestFlight、真机与提审清单（iOS 当前搁置） |
| [`docs/DEMO_GUIDE.md`](./DEMO_GUIDE.md) | Web 桌面端作品集演示录制（1440x900） |

另有根目录 [`README.md`](../README.md) 说明本地开发、数据库命令与 AI Provider 环境变量。

---

## 0. 全局架构与工程红线

删除旧计划后，以下决策必须长期保留。任何改动若要突破红线，须先经元熙明确批准。

### 0.1 工作区与协作红线

- **严禁触碰元熙本地 `E:\Project\F1Project`**。所有开发基于 GitHub `main` 新建独立分支，不把本机未跟踪的计划文件提交进仓库。
- **研发协作闭环**：Planer 规划拆单（同时把相同范围与退出标准同步给小C和审查）→ 小C 独立分支开发并提 PR → 审查独立只读复核 → 元熙批准后合并。Planer 不改仓库代码、不合并 PR。
- 遇到卡点时标记 **Blocked**，写明卡点、上下文与候选方案，交元熙决定。

### 0.2 依赖与配置红线

- **零新增依赖原则**：新增任何 npm 依赖须经元熙明确批准。已批准的例外：`@capacitor/android@9.2.0`（与 core/cli 同版本）。未来国内迁移若引入 `pg`，**仍待元熙批准**。
- Node `engines` 固定为 `24.x`。
- `vercel.json` 不得包含 `functions` 字段，不得写入密钥，保留 `/privacy` → `/privacy.html` 重写（由 `vercel.config.test.js` 锁定）。
- Node ESM 相对导入必须带 `.js` 后缀。
- 所有 `VITE_*` 变量都会打进前端产物和安装包，禁止放入数据库地址或 API 密钥；DeepSeek API Key 只在后端使用。

### 0.3 技术栈与数据边界

- **技术栈**：Vite 8 + React 19 + Three.js / React Three Fiber + Vercel Serverless Functions + Neon Postgres（`@neondatabase/serverless`）+ Vitest + ESLint。国内迁移目标形态见「未开始 · C」。
- **2026 赛季口径**：以 Formula 1 现行赛历页为准，共 **23 站**。相对 2025-06 FIA 初版 24 站，巴林、沙特两站取消，巴林大奖赛改在马来西亚雪邦举行（第 16 轮，`sepang`）；`madring` 为 2026 新赛道。官方 F1 / FIA 是站数与顺序的最终裁决来源。
- **数据源职责**：官方 F1 / FIA 决定当前赛季赛历；**Jolpica 仅用于历史正赛冠军导入**，不决定站数；Postgres 存标准化数据与缓存；静态 seed 作为数据库不可用时的 fallback。
- **无圈数（`laps`）字段**：赛道数据只含长度、弯角数、首届年份等，不引入圈数字段。
- `sepang` 的中文大奖赛名「巴林大奖赛（马来西亚）」/「巴林站（雪邦）」为**待确认项**，不一定是笔误，修改前需元熙确认。
- 移动端 / 原生端的 3D 与触控改动，须用 Headless 浏览器在 375 / 390 / 430 / 1440px 视口回归，防止相机无条件重置与 ghost-click 误关抽屉。
- 赛道轮廓数据来自 `bacinger/f1-circuits`（MIT），须保留许可证与非官方声明；轮廓仅用于可视化，长度展示口径以 seed 为准。
- 护照等用户个人记录仅存本机 `localStorage`，不上传服务端。
- AI 生成接口：`AI_INSIGHT_ADMIN_TOKEN` 仅服务端与预热脚本使用，禁止写入 `VITE_*` 或前端代码。

### 0.4 AI 赛道解读双引擎与一键回退

- `ai_insights` 缓存唯一键为 **`(circuit_id, insight_type)`**，`model_name` 不参与缓存键，**换模型必须换 `insight_type`**。
- `track_engineering_v1` = DeepSeek（默认）；`track_engineering_v2_local` = 自训 `Qwen3-4B-Instruct-2507`（经 `llama-server` 等 OpenAI 兼容服务）。两者共存，不改表结构，v1 缓存不被覆盖。
- 默认（不设置任何 `AI_*`）走 DeepSeek + `track_engineering_v1`。切换本地模型：`AI_PROVIDER=openai-compatible`、`AI_BASE_URL=http://127.0.0.1:8081/v1`、`AI_INSIGHT_TYPE=track_engineering_v2_local`。
- **一键回退 DeepSeek**：设 `AI_PROVIDER=deepseek`、`AI_INSIGHT_TYPE=track_engineering_v1`（或删除全部 `AI_*`），重启 Node 服务。
- 并发保护：同赛道单飞锁 + 全局并发 = 1 + 排队上限 3，超出返回 `503 AI_BUSY`；本地模型后端默认超时 `AI_TIMEOUT_MS=120000`，前端 POST 超时 125000ms（GET 保持 8000ms）。超时或失败不写缓存。
- 输出为 9 字段中文 JSON：`summary`、`trackFeature`、`carSetup`、`tyreAndBrakeLoad`、`overtakingAndRacePace`、`driverRequirement`、`strategyRisk`、`dataConfidence`、`dataNotes`；不得编造输入中不存在的冠军、年份、纪录或日期，无历史数据时须降低 `dataConfidence`。
- 自训数据红线：线上导出只用 GET，**禁止调用 `POST /ai-insight`**；线上 23 站只进测试集；按 `circuitKey` 分组防泄漏。HF 数据集与模型仓库保持**私有**。

### 0.5 安卓端基线

- 包名 `com.aeroccc.gpglobe`，应用名「GP 赛道地球仪」/「Grand Prix Globe」；Capacitor 9，`server.androidScheme: "https"`。
- CORS 默认白名单精确放行 `https://localhost`（Android 源），不得改为通配或后缀匹配；原有 `capacitor://localhost`、`http://localhost`、Vercel 源保持不变。
- `minSdk 26` / `compileSdk 37` / `targetSdk 37`；`android:allowBackup="false"`。
- **最小权限**：仅 `INTERNET`、`ACCESS_NETWORK_STATE`、`VIBRATE`（触感所需；另有 AndroidX 自动合并的应用自身签名级权限）。不申请定位、相机、存储等权限，不接入 Google 服务。
- `.env.android` 的 API 地址必须是绝对 HTTPS 地址（构建前由 `scripts/assertAndroidHttpsApi.js` 校验）；不配置 `server.url`，不开启明文流量。
- **正式 Release Keystore 仅由元熙本人在 Windows 本地、仓库之外生成**（PKCS12），并做离线加密备份；严禁入库、严禁经聊天或日志传递。4 个 GitHub Secrets（`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`）只配置在 `android-release` Environment 中。
- Release 构建缺少签名信息时直接失败，**绝不回退 Debug 签名**；首次分发给种子用户即使用正式签名（Debug 与 Release 签名不同，不能互相覆盖安装）。
- **未备案的安装包不公开扩散**：仅限小范围内测，不上传公开网盘、应用市场或公开社群。公开仓库的 Actions Artifact 可被其他登录用户下载，Release 产物只保留 1 天。
- 范围限定为 Android 与兼容安卓的旧鸿蒙，不承诺纯血鸿蒙（HarmonyOS 5+）。

### 0.6 iOS 基线

- iOS 工程（`ios/`）与 `codemagic.yaml` 原样保留，Bundle ID 同为 `com.aeroccc.gpglobe`；Android 改动不得破坏 iOS 构建。

---

## 1. 已完成（Done）

### 1.1 ✅ Web 桌面端 MVP（八阶段）

1. 产品壳改造（3D 主视觉 + 右侧动态侧边栏 + 底部状态栏，无顶部导航与左侧面板）；
2. 赛道点位渲染；
3. 点击赛道与侧边栏联动；
4. 侧边栏内容模块（概览 / 历史 / 赛历 / AI）；
5. Serverless API；
6. Postgres 数据库与 AI 缓存；
7. DeepSeek 中文 AI 解读；
8. 视觉优化与 Vercel 部署上线。

视觉基准沿用 Stitch 初稿（`FrontDesign/`），桌面参考尺寸 1440x900。

### 1.2 ✅ Phase 2 改造与后续功能

- ✅ 2026 赛季统一为官方 23 站（PR #2 等）：新增 `sepang`，移出当前赛季的 `jeddah` 与 Sakhir `bahrain`，`seasonRound` 改为显式表。
- ✅ `App.jsx` 业务状态拆分为 `src/features/app-state/` 四个 hooks（`useCircuitsResource`、`useSelectedCircuit`、`useCircuitTabResources`、`useGlobeSelection`）。
- ✅ AI 解读升级为 9 字段「赛道工程分析」，引入 `track_engineering_v1`。
- ✅ Jolpica 导入加固：带应用 User-Agent、请求间隔与 429 退避（PR #3、#5）。
- ✅ Ctrl/Cmd+K 赛道搜索浮层（PR #6）。
- ✅ 移动端 MVP：768px 以下首屏、底部详情与触控（PR #7）。
- ✅ 赛道 1v1 对比 PR 1：抽屉入口、对比浮层与地球双高亮（PR #8）。

### 1.3 ✅ iOS 适配前置工程（PR #9–#13，已合入后搁置）

跨源网络层（CORS 与 API Base URL）→ 移动端 3D 降档、WebGL 恢复与窄屏布局 → Capacitor 最小骨架 → 原生能力薄封装与图标启动页 → 阶段 5/6 发版工程前置（隐私页、Codemagic、发版指南）。

### 1.4 ✅ 自训小模型替换（`Qwen3-4B-Instruct-2507`）M0–M5

- ✅ M0–M1：数据构造与金标拆分，私有数据集 `afuccc0317/f1-track-insight-sft`。
- ✅ M2：Google Colab 免费 T4 完成 QLoRA 微调（`eval_loss ≈ 0.895`），LoRA 权重存于私有仓库 `afuccc0317/f1-qwen3-4b-lora`。
- ✅ M3：`test_online23`（23 站）+ `test_generalization`（4 条）共 27/27 条 100% 合法 JSON、100% 9 字段一致。
- ✅ M4：LoRA 合并并量化为 2.50 GB `Q4_K_M` GGUF（`afuccc0317/f1-qwen3-4b-lora/gguf/f1-qwen3-4b-q4_k_m.gguf`）。
- ✅ M5：OpenAI 兼容 Provider 抽象、新 `insight_type` 共存、单飞锁、并发限流与超时，PR #14 于 2026-12-27 22:22 合入 `main`（`db1da7d5`）；Vercel 生产 4 项无回归验真通过。
- ✅ 2026-12-29 4 核 CPU 独立推理基准：单次生成 44–83 秒，进程峰值内存 5.4–5.8 GiB，均在 120 秒超时内。仅为独立推理测试，未做端到端联调。
- ✅ 2027-01-02：Hugging Face 数据集与模型仓库权限已由元熙改为私有。

### 1.5 ✅ 安卓端 A1–A3 代码工程

- ✅ **A1**（PR #15 → `ab238732`）：接入 `@capacitor/android@9.2.0` 骨架，`nativeBridge` / `globeConfig` 去 iOS 硬编码，后端补齐 `https://localhost` CORS，新增 `.env.android` 与 keystore 忽略规则。
- ✅ **A2**（PR #16 → `ce52d952`）：返回键分级拦截与根页面双击退出、SystemBars edge-to-edge 安全区、WebGL 2 预检与 23 站 2D 列表兜底、3D 后台暂停、Adaptive Icon 与 Android 12+ 启动页、`allowBackup="false"` 与最小权限。
- ✅ **A3**（PR #17 → `713a0305`）：Gradle Release 签名机制（缺密钥即失败，禁止回退 Debug 签名）、GitHub Actions Linux CI（实跑产出 6.37 MiB Debug APK，`aapt2` 验证 4 项合并权限；受保护 Release 构建绑定 `android-release` Environment）、`docs/ANDROID_CAPACITOR_GUIDE.md`；62 个测试文件 / 355 条用例全绿。

> 注意：A3 的**代码工程**已完成；Release Keystore 生成、Secrets 配置与真机内测属于元熙本地操作，目前暂时搁置（见 3.B）。

### 1.6 ✅ PR #19 数据与赛季架构收口

- ✅ **马德里（`madring`）2026 历史冠军补齐**（PR #19）。
- ✅ **剩余 13 站 AI 赛道解读缓存预热与旧占位文案清理**（PR #19；预热后按 23/23 缓存状态管理，未命中生成改为受控接口）。
- ✅ **2026 赛季清晰标注与可丝滑切换 2027 赛季的架构改造**（PR #19，`seasonConfig.js` 解耦）。

### 1.7 ✅ PR #20–#22 看台、AI 安全锁与全量叠图

- ✅ **AI 生成接口安全锁**（PR #20）：`GET /api/circuits/[circuitId]/ai-insight` 继续公开只读缓存；`POST` 命中缓存仍返回 200；未命中默认只放行 `X-AI-Insight-Token` 与服务端 `AI_INSIGHT_ADMIN_TOKEN` 的常量时间比对。可选第二层在 `AI_INSIGHT_PUBLIC_GENERATE=true` 时启用 Neon Postgres 固定窗口限流。
- ✅ **上海站交互式看台选座与避坑图层**（PR #21）：上海站 2D 看台 / 草地分区、预算筛选、可视弯角与避坑提示。
- ✅ **全量 23 站 1:1 叠图、曲率着色与对比长图**（PR #22）：基于真实比例赛道轮廓做 1v1 对比 1:1 叠图、曲率着色与对比长图。

---

## 2. 推进中（In Progress）

按 2027-01-02 元熙拍板的优先级推进：

### 第 1 批（最高优先）

- 🚧 **PR-3D-1 上海国际赛车场程序化 3D 第一人称看台视野模拟 MVP**：在上海站 2D 看台指南上增加可选 3D 第一人称视野；单活 WebGL 上下文、程序化赛道 / 看台几何、分区选排与免责标注。不改动既有 2D 看台与地球功能。

### 第 2 批

第 2 批尚未开工，范围见「未开始」。

---

## 3. 未开始（Not Started）

### 3.A ⛔ 公开前必做风险项（阻塞公开推广）

暂无。原「AI 生成接口鉴权与限流防护」已移入推进中第 1 批。

### 3.A2 第 2 批（未开始）

- **3D 球面霓虹走线**：地球聚焦态展示赛道轮廓走线，并提供 2D 降级。
- **3D 追赛护照**：纯前端 `localStorage` 护照、地球光柱与 9:16 分享海报。

### 3.B ⏸ 暂时搁置（2027-01-02 元熙拍板）

- ⏸ **安卓 Release Keystore 签名与真机内测**：按 `docs/ANDROID_CAPACITOR_GUIDE.md` 由元熙在 Windows 本地生成 Release Keystore，配置 `android-release` Environment（Required reviewers、仅允许 `main` / `android-v*`，首次 Release 前必配）与 4 个 Secrets，产出签名 Release APK 并做真机内测（内测期暂连现有 Vercel）。验收包括同签名覆盖升级、Wi-Fi / 移动数据、AI 首次生成与缓存读取、弱网断网、20 次前后台切换、帧率、冷启动与包体积。
- ⏸ **国内网络访问 Vercel 实测**：用国内 Wi-Fi 与移动数据（不同运营商更佳）测试 DNS/TLS、GET 成功率与耗时、AI 首次生成与缓存读取；API 不可用时地球与 23 站基础资料仍应可用。
- ⏸ **P2 体验优化与工程卫生**：例如赛道对比 PR 2（AI 双站对比）、移动端手势与平板横屏等体验项，以及工程卫生项。
- ⏸ **品牌名称与商标一致性**：「GP 赛道地球仪」/「Grand Prix Globe」与「F1 Globe Explorer」/「F1 全球赛道探索器」的命名统一与合规。红线：应用图标与对外视觉不得出现 F1 / Formula 1 官方标识，不得暗示官方授权。
- ⏸ **iOS 适配**：PR #9–#13 前置工程已合入 `main`；依赖 Apple Developer 账号的阶段 5/6 后续步骤暂停。
- ⏸ 随手项：删除已合并的远程分支 `feat/m5-local-ai-provider-20261227`（以及其余已合并分支，删除前逐一确认）。

### 3.C ⏭ 按原决策延后（Deferred）

- ⏭ **国内服务器选型与从 Vercel 迁移**：目标形态为 Nginx + 常驻 Node 24 + 自建 Postgres，保留 Vercel / Neon 作为回滚；需元熙确定云厂商、机型与域名，决定是否批准 `pg` 依赖，并完成 ICP 备案。一并确认是否采用「23 站 AI 解读离线预生成缓存」方案。
  - 推理服务建议 4C8G 起步，`Q4_K_M` GGUF，`llama-server` 只监听 `127.0.0.1:8081`，参数 `-c 4096 -np 1`；单飞锁依赖常驻单进程，若改多进程需改用数据库锁。
  - 超时阶梯：推理 p95 < 后端 `AI_TIMEOUT_MS`（120s） < 前端 POST（125s） < Nginx `proxy_read_timeout`（AI 接口 150s）。
  - 切换顺序：国内域名备案 → 部署国内后端并验证 CORS → 预生成或迁移 AI 缓存 → 构建指向国内域名的 Android 包 → 双网络验收 → 发布。
- ⏭ **自训模型真实环境（Node + Postgres）端到端联调**：在国内服务器上跑通 `track_engineering_v2_local` 全链路，按实测耗时校准 `AI_TIMEOUT_MS`，并复核整机内存（基准机支持 AVX-512，且未测 `mmap+mlock` 与排队场景）。随国内服务器迁移一起推进。
- ⏭ **A4 国内主流安卓商店上架合规包**：待真机内测验收与国内服务器迁移方案拍板后启动。要点：
  - 主体：个人可办 App 备案，但小米暂不接受个人开发者；优先已有企业，否则个体工商户并先确认目标商店接受。
  - 软著：以中国版权保护中心计算机软件著作权登记证书为主材料，预留 1–3 个月。
  - App ICP 备案：需境内服务器、正式签名证书指纹（备案填签名证书 MD5，不是 APK 文件 MD5）；取得后在 App 显著位置标注备案号；开通后 30 日内办理公安联网备案。侧载内测不等于免除备案。
  - 首次启动隐私门禁弹窗：同意前不挂载 `App`、不请求 API；提供用户协议与撤回入口；重写隐私政策（现 `public/privacy.html` 仅声明适用 iOS）。
  - AI 生成内容显式标识（`CircuitAiTab` 增加「以上内容由 AI 生成」），按商店要求核实算法备案或登记。
  - 地球纹理的地图合规核查；64 位与 targetSdk 以各店检测为准；备案号、软著、主体名称保持一致。
- ⏭ **2027 官方 24 站赛历切换**：待 2027 官方赛历确定后，基于「推进中」的赛季切换架构执行；切换时同步核对站数、轮次与历史数据口径。

---

## 附录：本次待清理的旧计划文件清单与清理注意事项

> 清理前提：本文件经小C提 PR、审查复核、元熙批准合入 `main` 之后，再统一删除旧文件。删除前逐项确认关键决策已收录于本文件。

### A. 仓库内待删文件

| 路径 | 内容 | 联动影响 |
| --- | --- | --- |
| `docs/F1_Globe_Explorer_SPA_Document.md` | Web 桌面端 MVP 需求与八阶段开发文档 | **`docs/spa-document-boundary.test.js` 第 4 行直接 `readFileSync` 该文件**，删除后测试会因文件不存在而失败，`npm test` 挂掉 |
| `docs/F1_Globe_Explorer_Phase2_Development_Document.md` | 第二阶段开发文档 | **`README.md` 第 191 行**「文档」一节链接到该文件，删除后成为死链；该文档第 450 行反向引用 SPA 文档（随文件一起删除，无需处理） |

全仓检索（`origin/main`）结果：除上述位置以及两份旧文档自身外，没有其他代码、测试、工作流或配置引用这两份文件。`docs/demo-guide.test.js`、`release-prep.test.js`、`android-release-ci.test.js` 分别只读取 `DEMO_GUIDE.md`、`IOS_CAPACITOR_GUIDE.md`、`ANDROID_CAPACITOR_GUIDE.md`，不受影响，这三份指南必须保留。

**删除旧文档的 PR 必须同步处理：**

1. `docs/spa-document-boundary.test.js`：二选一，并在 PR 中说明选择——
   - 方案一（推荐）：删除该测试。它约束的是「SPA 文档只写 Web 桌面端」，而项目已扩展到移动端、iOS 与 Android，该边界已过时；
   - 方案二：改为读取 `docs/ROADMAP.md` 并重写断言。**不要**直接把路径换成 `docs/ROADMAP.md`：本文件包含「移动端」「Android」等词，原断言 `not.toMatch(/移动端|390x844|bottom sheet|\bmobile\b/i)` 必然失败。
2. `README.md` 第 191 行：改为链接 `docs/ROADMAP.md`，并可补充 Android / iOS 操作指南链接。
3. 建议顺手更新 `README.md` 第 194–196 行「开发边界：目前只开发 Web 桌面端产品体验，暂不开发移动端适配」，该表述已与移动端 MVP、iOS 与 Android 工程的现状不符。
4. 新增 `docs/ROADMAP.md` 后运行 `npm run lint`、`npm test`、`npm run build`、`npm run build:ios`、`npm run build:android`，确认全绿。

### B. 共享工作区 `/workspace/` 待删文件

| 路径 | 说明 |
| --- | --- |
| `/workspace/f1-phase2-item1-plan.md` | Phase 2 第一件事（统一 2026 23 站口径）实施计划 |
| `/workspace/f1-phase2-item1-plan-copy.md` | 上一文件的完全相同副本（已逐字节比对一致） |
| `/workspace/f1-selftrain-plan/自训模型替换方案_定稿与M0-M1实操指南.md` | 自训模型定稿方案 |
| `/workspace/f1-selftrain-plan/自训模型替换方案_初稿.md` | 自训模型初稿，已被定稿取代 |
| `/workspace/f1-android-plan/安卓端转型规划方案.md` | 安卓端 A0–A4 规划方案 |

清理注意：

- `/workspace/f1-selftrain-plan/` 中其余文件是调研素材、脚本与数据样本（如各模型说明、HTML 抓取、`conv.py`、`suzuka_*.json`），不属于计划文档，**不在本次删除范围**，是否清理由元熙另行决定。
- `/workspace/f1-selftrain-kit/`（Windows 对应 `D:\AI-Learning\f1-selftrain\`）是自训工具包，含脚本与数据，**保留**。
- Notion 项目页与任务页、`/workspace/f1-sync-20270102/` 等同步稿中引用了上述旧计划路径；删除后这些引用会失效，建议由尚书在同步时改为指向 `docs/ROADMAP.md`。Notion 与 Obsidian 记录本身不属于待删文件。
- 共享工作区文件删除不可恢复，执行前由阿福与元熙确认清单。
