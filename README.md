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

Windows 用户也可以直接双击项目根目录的 **`Start preview.bat`**：它会启动本地服务器并自动打开浏览器。关闭弹出的命令行窗口即可停止服务。

> 不要直接双击 `index.html`。ES Module 必须通过 HTTP 加载。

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

## 可选：大模型中文补全

同步脚本与浏览器后台都支持任意 OpenAI 兼容的 `/chat/completions` 接口。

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

## License

MIT
