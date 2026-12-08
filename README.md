# GitHub Skill Radar · AI 技能雷达

每天扫描 GitHub 上最新的 AI Agent Skills 项目，自动中文翻译、固定分类、计算星标趋势。先收藏，再慢慢测试。

纯静态站点：没有数据库、没有后端、没有构建步骤。把目录复制到任意静态服务器就能运行。

## 功能

- **每日扫描**：GitHub Actions 定时运行 `scripts/sync.mjs`，通过 GitHub Search API 发现 Agent Skills / Claude Skills / Codex Skills / MiniMax Skills 等项目。
- **四张榜单**：今日新发现（默认，跳过已收藏和黑名单，按新鲜度与相对增长速度推荐）、飙升榜（24h 星标增量）、流行榜（7 日增量 + 体量）、TOP 榜（星标总量）。
- **每日待尝试队列**：收藏或拉黑后项目自动从「今日新发现」消失；每 24 条一批，可「换一批」，同一天刷新顺序稳定。
- **新面孔**：点击 `X 个新面孔` 标签，直接筛选最近加入的项目；再次点击或点「清除」恢复完整榜单。
- **双搜索**：本站搜索直接过滤当前榜单；GitHub 搜索把关键词带到 GitHub 仓库搜索页。
- **中文内容**：简介与上榜理由为中文；接入任意 OpenAI 兼容接口后，打开榜单会自动翻译缺失条目，也可在后台手动补全。
- **固定分类**：20 个内置分类，自动分类只能从白名单里选一个；后台可人工校正或新增分类。
- **智能体安装指令**：每张卡片给出可直接粘贴到 WorkBuddy / Claude / Codex 等智能体的自然语言安装指令，不再要求终端操作。
- **趋势预览**：卡片右下角「趋势」文字，鼠标悬浮时加载 GitHub 星标历史图，点击可打开完整趋势。
- **卡片黑名单**：卡片操作区可直接把项目加入本机黑名单，后台可随时移除。
- **收藏夹**：状态（待测试 / 测试中 / 已通过 / 黑名单）、测试笔记、导入导出，全部只存本机。收藏或加入黑名单后项目会从榜单移除，分别只出现在收藏夹和后台黑名单中；移除收藏后会回到榜单。
- **管理后台**：数据健康、GitHub Token 刷新星标、大模型配置、收藏管理、黑名单、分类校正、备份与部署指南。
- **零依赖前端**：原生 HTML / CSS / ES Modules，无框架、无打包器。

## 快速开始

需要 Node.js 20+（推荐 22/24）。

```bash
npm run serve
# http://localhost:4173
```

Windows 用户也可以直接双击项目根目录的 **`启动预览.bat`**：它会启动本地服务器并自动打开浏览器。关闭弹出的命令行窗口即可停止服务。

> 不要直接双击 `index.html`。ES Module 必须通过 HTTP 加载。

首次克隆仓库时，`data/skills.js` 已经包含一份 48 个项目的种子数据，可以直接浏览，默认打开「今日新发现」。想重新生成种子数据：

```bash
npm run seed
```

## 每日同步

```bash
# GitHub Token 建议配置，否则 Search API 限流很紧
GITHUB_TOKEN=ghp_xxx npm run sync
```

Windows PowerShell：

```powershell
$env:GITHUB_TOKEN="ghp_xxx"; npm run sync
```

可选参数：

```bash
node scripts/sync.mjs --no-llm      # 跳过中文补全
node scripts/sync.mjs --dry-run     # 只打印，不写文件
node scripts/sync.mjs --plan        # 只打印搜索计划，不访问网络
node scripts/sync.mjs --max=300     # 最多保留 300 条（默认 300）
```

同步会写入：

| 文件 | 作用 |
| --- | --- |
| `data/skills.js` | 浏览器直接加载的榜单数据（`window.SKILL_RADAR_DATA`） |
| `data/skills.json` | 同上的 JSON 版本，便于脚本处理 |
| `data/history.json` | 每日星标快照，用于计算今日增量、7 日增量与排名变化 |

**第一次同步只建立基线**：没有历史快照时，新项目的今日增量无法计算，会显示 `—`，数据顶部标记「首次快照估算」。第二次同步开始，增量和名次变化就是真实的。种子数据里的估算值会在下一次同步后自动校准。第一次正式同步通常会把收录数量从 48 条扩展到 100–300 条，具体取决于搜索命中和 `--max` 设置。

### 收藏与黑名单如何影响同步

后台「备份与恢复」导出的 `overrides.js` 现在包含 `keep`（收藏的仓库）和 `blacklist`。把导出的文件替换 `data/overrides.js` 并提交后，同步脚本会：

- 直接跳过黑名单里的仓库、作者或关键词；
- 永久保留 `keep` 里的收藏，不参与 300 条上限裁剪；
- 最近 30 天首次发现的项目优先占用 60% 名额，剩余名额按综合分补齐，老牌高价值项目仍有机会留下。

只存在浏览器里的收藏和黑名单不会影响同步，只会影响本机榜单显示。想让它们参与服务端的发现与保留，需要按上面的方式导出并提交 `overrides.js`。

### 发现范围

`scripts/sync.mjs` 会执行 19 组查询，其中包含：

- 核心 topic：`agent-skills`、`claude-skills`、`ai-skills`、`codex-skills`；
- 关键词：`SKILL.md`、`agent skills`、`claude skills` 等；
- 最近 30 天新建：`created:>=YYYY-MM-DD`，专门捞成长型新项目；
- 最近 7 天活跃：`pushed:>=YYYY-MM-DD`。

核心 topic 会翻 2 页，每组最多 50 条。想进一步扩大范围，改 `SEARCH_QUERIES` 和 `buildSearchQueries()` 即可。

## 部署到 GitHub Pages

1. 新建 GitHub 仓库，把整个目录推上去，默认分支使用 `main`。
2. **Settings → Pages → Source** 选择 **GitHub Actions**。
3. **Settings → Actions → General → Workflow permissions** 选择 **Read and write permissions**。
4. 打开 **Actions → Sync Skill Radar → Run workflow** 手动跑一次。
5. 之后每天 UTC 00:17（北京时间 08:17）自动更新数据并提交；`pages.yml` 会在 `main` 分支更新后自动部署。

也可以部署到 Cloudflare Pages、Netlify、Vercel、Nginx 或任何静态服务器，直接把整个目录上传即可。项目没有服务端路由，`#/board/discover`、`#/favorites` 都是 hash 路由。

## 可选：大模型中文补全

同步脚本与浏览器后台都支持任意 OpenAI 兼容的 `/chat/completions` 接口。

### GitHub Actions 中配置

在 **Settings → Secrets and variables → Actions** 添加：

| Secret | 示例 |
| --- | --- |
| `LLM_BASE_URL` | `https://api.deepseek.com/v1` |
| `LLM_API_KEY` | `sk-...` |
| `LLM_MODEL` | `deepseek-chat` |
| `LLM_MAX_ITEMS` | 可选，默认 30，控制每次最多翻译多少条 |

支持 OpenAI、DeepSeek、SiliconFlow（硅基流动）、MiniMax、Moonshot / Kimi、Moss（Nex-N2.6）、阿里百炼、Ollama 本地模型等。脚本会校验模型返回的分类与平台是否在白名单内，非法值自动回退到规则分类。

### 在管理后台中配置

打开页面右上角「管理后台」→「大模型」，填写 Base URL、模型与 API Key，点「测试连接」。保存后打开榜单会自动翻译缺失中文的条目；也可以在「批量补全中文」里点「开始补全」立即处理全部缺失项。结果保存在本机 `localStorage`，可在「备份」页导出为 `data/overrides.js` 后提交发布。

> 浏览器直连接口需要服务端允许 CORS。Ollama 本地使用时可能需要设置 `OLLAMA_ORIGINS=*` 后重启。

Moss 的参数是：

| 字段 | 值 |
| --- | --- |
| Base URL | `https://api.mosi.cn/v1`（注意是 `mosi`，不是 `moss`） |
| 模型 | `nex-n2.6`，固定版本可用 `nex-n2.6-2026-11-05` |
| API Key | 控制台创建的 `sk-...` |

Nex-N2.6 属于推理模型，思考过程也计入输出预算。后台「测试连接」和批量补全已经为它调大了预算；如果仍返回空内容，说明账户余额或单次预算不足，不是接口地址的问题。

SiliconFlow（硅基流动）的参数是：

| 字段 | 值 |
| --- | --- |
| Base URL | `https://api.siliconflow.cn/v1` |
| 模型 | `deepseek-ai/DeepSeek-V4-Flash`（也可换成已开通的其他模型） |
| API Key | 控制台创建的 `sk-...` |

DeepSeek-V4-Flash 也会输出推理内容，后台会自动剥离 `think` 标签，只保留最终答案。

## 目录结构

```text
.
├─ index.html                 页面外壳
├─ css/styles.css             全部样式（深色 / 浅色主题）
├─ assets/favicon.svg         雷达图标
├─ js/
│  ├─ app.js                  启动、hash 路由、主题、头部统计
│  ├─ board.js                榜单页、雷达、筛选、技能卡片
│  ├─ favorites.js            收藏页
│  ├─ admin.js                管理后台抽屉
│  ├─ data.js                 数据合并、黑名单、榜单排序
│  ├─ store.js                localStorage 状态、收藏、快照、导入导出
│  ├─ view-state.js           路由与筛选状态
│  ├─ taxonomy.js             固定分类、平台检测、规则分类器
│  ├─ llm.js                  OpenAI 兼容客户端
│  ├─ github.js               GraphQL 批量刷新星标
│  ├─ ui.js                   Toast、复制、确认框、图标、格式化
│  └─ config.js               榜单、状态、预设、安装说明
├─ data/
│  ├─ skills.js               每日榜单数据
│  ├─ skills.json             JSON 版本
│  ├─ overrides.js            人工校正（可选）
│  └─ history.json            每日星标快照（同步后生成）
├─ scripts/
│  ├─ build-seed.mjs          生成种子数据
│  ├─ sync.mjs                每日抓取、趋势计算、中文补全
│  ├─ serve.mjs               本地静态服务器
│  └─ github-cache.json       种子数据的 GitHub 元数据缓存
└─ .github/workflows/
   ├─ sync.yml                每日同步
   └─ pages.yml               GitHub Pages 部署
```

## 数据模型

`data/skills.js`：

```js
window.SKILL_RADAR_DATA = {
  version: 1,
  generatedAt: '2026-11-21T00:17:00.000Z',
  date: '2026-11-21',
  estimated: false,
  source: 'GitHub Search API · 132 discovered · 8 translated',
  total: 300,
  categories: [{ id: 'coding', name: '编程开发', en: 'Coding', color: '#60a5fa' }],
  skills: [
    {
      id: 'owner/repo',
      name: 'repo',
      owner: 'owner',
      repo: 'owner/repo',
      url: 'https://github.com/owner/repo',
      description: 'English description',
      descriptionZh: '中文简介',
      reasonZh: '上榜理由',
      stars: 12345,
      starsToday: 321,
      stars7d: 1200,
      trend: [11000, 11200, 11600, 12345],
      forks: 456,
      issues: 12,
      language: 'TypeScript',
      license: 'MIT',
      topics: ['agent-skills'],
      category: 'coding',
      platform: 'universal',
      install: '请帮我安装「repo」技能：https://github.com/owner/repo',
      installKind: 'agent',
      official: false,
      isNew: false,
      rank: 1,
      scores: { rising: 321, popular: 1446, top: 12345 },
      rankDelta: { rising: 3, popular: 0, top: -1 },
      estimated: false
    }
  ]
};
```

卡片展示规则：简介最多 200 字、上榜理由最多 100 字；安装代码是可直接粘贴到 WorkBuddy / Claude / Codex 等智能体的自然语言指令，而不是终端命令。

`data/overrides.js` 用于人工校正，优先级高于自动数据、低于本机后台修改：

```js
window.SKILL_RADAR_OVERRIDES = {
  version: 1,
  categories: [{ id: 'voice', name: '语音交互', en: 'Voice', color: '#8aa4c8' }],
  skills: {
    'owner/repo': {
      descriptionZh: '人工改写的中文简介',
      reasonZh: '人工改写的上榜理由',
      category: 'voice',
      platform: 'universal'
    }
  },
  blacklist: {
    repos: ['owner/repo', 'spam-owner/*'],
    owners: ['spam-owner'],
    keywords: ['airdrop', 'crypto giveaway']
  }
};
```

## 分类与平台

分类白名单在 `js/taxonomy.js`：

智能体、编程开发、设计创意、写作内容、研究检索、数据分析、记忆上下文、自动化、浏览器操作、运维部署、安全审计、效率办公、音视频图像、科研学术、营销增长、职业求职、知识管理、平台工具、资源合集、其他。

每个技能只能属于一个分类。规则分类器只会在白名单里选一个；后台新增分类会写入本机覆盖项，导出 `overrides.js` 后对所有访问者生效。

平台字段保留在数据里用于内部识别（`claude`、`gpt`、`minimax`、`universal`），界面不再展示平台标签。

## 本地状态与隐私

- 收藏、测试状态、笔记、安装复制次数、主题与偏好：`localStorage`，仅本机。
- GitHub Token、大模型 API Key：`localStorage`，仅本机；后台「数据源」只把 Token 发送到 `api.github.com`。
- 公开数据：`data/skills.js` + `data/overrides.js`，随站点一起发布。
- 没有后端、没有数据库、没有统计脚本、没有第三方追踪。

管理后台「备份」页可以导出完整备份（包含 Token / API Key，请妥善保管），或只导出 `overrides.js` 发布人工校正。

## 自定义

- **改主题色**：编辑 `css/styles.css` 顶部的 `:root` 与 `[data-theme="light"]` 变量。
- **改榜单**：`js/config.js` 的 `BOARDS`；普通榜单排序在 `js/data.js` 的 `scoreFor`，今日新发现在 `discoverScore`。
- **改搜索范围**：`scripts/sync.mjs` 顶部的 `SEARCH_QUERIES` 与 `buildSearchQueries()`。
- **改分类规则**：`js/taxonomy.js` 的 `CATEGORIES[].keywords` 与 `classifyCategory`。
- **改每页数量**：后台「界面偏好」或 `js/config.js` 的 `DEFAULT_SETTINGS.pageSize`。

## 常见问题

**页面空白 / 控制台报 CORS 或 MIME 错误？**
用 `npm run serve` 或任意静态服务器打开，不要 `file://` 直接双击。

**同步报 403 rate limit？**
配置 `GITHUB_TOKEN`。未认证的 Search API 每分钟只有 10 次，脚本已经自动放慢速度，但仍建议使用只读 Token。

**今日增量一直是 `—`？**
第一次同步只建立基线，第二次开始才有真实增量。种子数据的「估」标记也会在后续同步中消失。

**点了「刷新全部星标」，为什么数据文件还是旧日期？**
这个按钮只更新浏览器里的星标快照，不会改写 `data/skills.js`。数据文件只能由 `node scripts/sync.mjs` 重新生成，或在后台「导出 skills.js」后手动覆盖。同步后旧的星标快照会自动失效，以新数据文件为准；再点一次刷新星标就会重新生效。

**README 获取失败？**
同步脚本对 README 使用 8 秒超时，失败不影响主流程；分类和翻译会退化为基于仓库描述与 topics。

**管理后台改完分类，别人看不到？**
本机修改只存 `localStorage`。到「备份」页导出 `overrides.js`，替换 `data/overrides.js` 并提交。

**接入 Moss 时「测试连接」失败？**
先确认 Base URL 是 `https://api.mosi.cn/v1`、模型是 `nex-n2.6`。如果提示 402 `insufficient_credits`，说明 Key 有效但账户没有余额，需要到 Moss 控制台充值或开通计费；提示 404 才是地址或模型名写错。用 curl / PowerShell 手测时不要直接拼中文请求体，Windows 控制台可能把 UTF-8 转成 GBK，服务端会返回 `invalid_field_value`，浏览器里不会有这个问题。

**测试连接返回空内容？**
推理模型（如 Nex-N2.6）的思考过程也占用 `max_tokens`。本站已把测试预算调到 400、补全预算调到 1600；如果仍然为空，通常是余额不足或该模型被限流。

## License

MIT
