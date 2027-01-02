# F1 全球赛道探索器

基于 React、Vite、React Three Fiber 和 Three.js 的 F1 全球赛道 3D 地球探索单页应用。

在 3D 地球上查看 2026 赛季 23 条赛道点位，点击赛道后右侧详情抽屉展示赛道概览、历史冠军、赛历信息和 AI 赛道工程分析，底部状态栏同步展示赛季、已加载赛道数、当前选中赛道、数据来源与连接状态。

<img width="2059" height="1229" alt="微信图片_20260603234054_188_17" src="https://github.com/user-attachments/assets/8ad40c2f-cd09-400e-acd0-8c87873cd0c7" />

## 功能特性

- 2026 赛季 23 条赛道的真实 3D 地球（含云层与星空背景）。
- 赛道 Marker、选中高亮与悬浮提示，点击后自动聚焦到对应经纬度。
- 右侧详情抽屉四个标签页：概览 / 历史冠军 / 赛历 / AI 工程解读。
- 底部状态栏，展示赛季、已加载赛道数、当前选中赛道、数据来源与连接状态。
- 数据库优先读取，缺失时回退到静态种子数据。
- Jolpica 历史正赛冠军导入。现行 23 站（含马德里与雪邦）都可以按映射导入。相对 2025-06 初版赛历，巴林大奖赛改在马来西亚雪邦举行，沙特阿拉伯站取消。
- DeepSeek 结构化中文 AI 赛道工程分析，覆盖赛道特性、调校重点、轮胎与刹车、超车节奏、车手要求、策略风险、数据可信度与数据说明。

## 技术栈

| 分类 | 技术 |
| --- | --- |
| 前端 | React 19、Vite 8、React Three Fiber、@react-three/drei、Three.js |
| API | Vercel Serverless Functions |
| 数据库 | Neon Postgres（`@neondatabase/serverless`） |
| AI | DeepSeek Chat Completions（`deepseek-v4-flash`） |
| 历史数据 | Jolpica / Ergast 兼容接口（api.jolpi.ca） |
| 测试 / 质量 | Vitest、ESLint |
| 运行时 | Node 24.x |

## 项目结构

```text
├── api/circuits/           # Vercel Serverless API 端点
│   ├── index.js            # 赛道列表
│   └── [circuitId]/        # 详情 / 历史 / 赛历 / AI 解读
├── src/                    # 前端 React 应用
│   ├── globe/              # 3D 地球场景与赛道 Marker
│   ├── features/
│   │   ├── circuits/       # 赛道静态种子数据
│   │   ├── drawer/         # 详情抽屉与四个标签页
│   │   ├── api/            # API 客户端与资源状态
│   │   ├── app-state/      # 页面状态 hooks
│   │   ├── status/         # 底部状态栏
│   │   └── common/         # 通用状态组件
│   ├── App.jsx
│   └── main.jsx
├── server/                 # 服务端共享逻辑
│   ├── clients/            # AI Provider、DeepSeek、Jolpica 客户端
│   ├── services/           # 赛道、AI 解读、历史导入服务
│   ├── repositories/       # 数据访问层
│   ├── dto/                # 数据转换
│   ├── http/               # API 响应工具
│   └── db/                 # 数据库连接、迁移、seed、导入脚本
├── docs/                   # 设计文档与演示指南
├── vercel.json
└── vite.config.js
```

## 本地开发

前置要求：Node 24.x。

```powershell
npm install
```

复制环境变量模板并填写：

```powershell
cp .env.local.example .env.local
```

`.env.local` 需要包含：

```env
DATABASE_URL=postgresql://user:password@host/database?sslmode=require
DEEPSEEK_API_KEY=sk-your-deepseek-api-key
DEEPSEEK_MODEL=deepseek-v4-flash
```

开发命令：

```powershell
npm run dev        # 启动开发服务器
npm run lint       # ESLint
npm test           # Vitest 测试
npm run build      # 生产构建
```

## API 端点

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/circuits` | 赛道列表 |
| GET | `/api/circuits/[circuitId]` | 赛道详情 |
| GET | `/api/circuits/[circuitId]/history` | 历史冠军 |
| GET | `/api/circuits/[circuitId]/calendar` | 赛历信息 |
| GET | `/api/circuits/[circuitId]/ai-insight` | AI 解读（公开只读缓存） |
| POST | `/api/circuits/[circuitId]/ai-insight` | AI 解读（命中缓存直接返回；未命中默认仅允许携带 `X-AI-Insight-Token` 的管理请求） |

## 数据库

使用 Vercel Marketplace 绑定的 Neon Postgres。准备好 `.env.local` 后执行：

```powershell
npm run db:migrate
npm run db:seed
npm run db:import:history
npm run db:verify
```

`db:import:history` 从 Jolpica/Ergast 兼容接口导入当前 23 个分站的历史正赛冠军结果，写入 `races` 与 `race_results`。该命令可重复执行，已有记录按 `circuit_id + season + round` 幂等更新。马德里站使用 Jolpica 的 `madring` 记录，可导入 2026 西班牙大奖赛冠军。雪邦站使用 Jolpica 的 `sepang` 记录，不复用萨基尔巴林赛道的历史。

AI 解读缓存可用下面的脚本按需预热。`GET` 仍公开；未命中缓存的 `POST` 需要服务端已配置的 `AI_INSIGHT_ADMIN_TOKEN`。脚本从环境变量或 `--token` 读取令牌并放入 `X-AI-Insight-Token`，日志不得打印令牌。`--dry-run` 与 `--verify-only` 只发 GET，不需要令牌。

```powershell
# 先 dry-run，只检查哪些站尚未命中缓存
npm run ai:warmup -- --base-url https://f1-globe-zeta.vercel.app --dry-run

# 仅对 cached: false 的站点顺序 POST，并再用 GET 核验缓存
# 先在当前 shell 设置 AI_INSIGHT_ADMIN_TOKEN，不要把真实令牌写进命令历史以外的仓库文件
npm run ai:warmup -- --base-url https://f1-globe-zeta.vercel.app

# 只校验缓存是否命中
npm run ai:warmup -- --base-url https://f1-globe-zeta.vercel.app --verify-only
```

默认不开放公网生成。只有显式设置 `AI_INSIGHT_PUBLIC_GENERATE=true` 时，才会启用基于 `ai_insight_rate_limits` 的固定窗口限流；限流表由迁移脚本创建，生产库迁移须经元熙同意后执行。

`db:seed` 会写入当前静态 seed，并把不在这份 seed 里、仍标成当前赛季的旧赛道（例如已移出 2026 赛历的萨基尔与吉达）改为非当前赛季，避免列表继续把它们算进本季。`db:verify` 会校验当前赛季赛道数量和站次与静态 seed 一致，不一致时以非 0 状态退出。

## 部署

Vercel 导入 GitHub 仓库后保持默认 Vite 配置即可，仓库内已提供 `vercel.json`：

```text
Framework: Vite
Build Command: npm run build
Output Directory: dist
Node Engine: 24.x
```

在 Vercel 项目环境变量中配置 `DATABASE_URL`、`DEEPSEEK_API_KEY`、`DEEPSEEK_MODEL`，以及 `AI_INSIGHT_ADMIN_TOKEN`。绑定 Neon Marketplace 时会自动注入数据库连接变量。`AI_INSIGHT_ADMIN_TOKEN` 只放服务端，禁止写入 `VITE_*` 或前端构建产物。

## 可选：本地模型 Provider

不设置任何 `AI_*` 环境变量时，后端继续走 DeepSeek，并读写 `track_engineering_v1` 缓存。以下变量全部可选：

```env
# AI_PROVIDER=deepseek
# AI_BASE_URL=https://api.deepseek.com
# AI_API_KEY=
# AI_MODEL=deepseek-v4-flash
# AI_INSIGHT_TYPE=track_engineering_v1
# AI_TIMEOUT_MS=120000
```

切到本机 `llama-server` 时，推理服务只监听 `127.0.0.1`，不要对外开放 8081：

```bash
/opt/llama.cpp/build/bin/llama-server \
  -m /opt/models/f1-qwen3-4b-Q4_K_M.gguf \
  --host 127.0.0.1 --port 8081 \
  -c 4096 -t 4 -np 1 \
  --alias f1-track-insight
```

对应后端环境变量：

```env
AI_PROVIDER=openai-compatible
AI_BASE_URL=http://127.0.0.1:8081/v1
AI_API_KEY=local-placeholder
AI_MODEL=f1-track-insight
AI_INSIGHT_TYPE=track_engineering_v2_local
AI_TIMEOUT_MS=120000
```

`v2` 缓存与 DeepSeek 的 `track_engineering_v1` 共存，互不覆盖。前端 POST 超时为 125 秒。

默认超时规则：

- `AI_PROVIDER=deepseek`（默认）且未设置 `AI_TIMEOUT_MS` 时，后端不对推理请求额外加超时，与现网 `main` 一致。
- `AI_PROVIDER=openai-compatible` 且未设置 `AI_TIMEOUT_MS` 时，后端默认 `120000` ms。
- 只要显式设置了 `AI_TIMEOUT_MS`，两种 Provider 都按该值覆盖默认超时。

若前面有 Nginx，只对 AI 生成接口放宽读超时，且必须大于后端超时：

```nginx
location ~ ^/api/circuits/[^/]+/ai-insight$ {
    proxy_pass http://127.0.0.1:<Node端口>;
    proxy_read_timeout 150s;
    proxy_send_timeout 150s;
}
```

一键回退 DeepSeek：把下面两行改回默认值（或不设置任何 `AI_*`），然后重启 Node 服务。`DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` 保持不变，v1 缓存不会被覆盖。

```bash
AI_PROVIDER=deepseek
AI_INSIGHT_TYPE=track_engineering_v1
```

## 文档

- [开发总纲（Roadmap）](docs/ROADMAP.md)
- [演示录制指南](docs/DEMO_GUIDE.md)
- [Android Capacitor 指南](docs/ANDROID_CAPACITOR_GUIDE.md)
- [iOS Capacitor 指南](docs/IOS_CAPACITOR_GUIDE.md)

## 开发边界

当前产品覆盖 Web 端、iOS 与 Android Capacitor 适配。阶段规划与决策见 [docs/ROADMAP.md](docs/ROADMAP.md)；Android 打包与内测见 [docs/ANDROID_CAPACITOR_GUIDE.md](docs/ANDROID_CAPACITOR_GUIDE.md)；iOS 发版见 [docs/IOS_CAPACITOR_GUIDE.md](docs/IOS_CAPACITOR_GUIDE.md)。
