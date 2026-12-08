/**
 * 生成首次可用的 data/skills.js 与 data/skills.json。
 *
 * 数据来源：scripts/github-cache.json（GitHub REST API 快照）
 * 中文简介 / 上榜理由 / 分类 / 平台为人工校订的种子数据。
 * 首次快照的「今日星标」与「排名变化」为估算值，后续由 scripts/sync.mjs
 * 基于每日快照自动校准（数据里会保留 estimated 标记）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, buildAgentInstallPrompt } from '../js/taxonomy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const cache = JSON.parse(fs.readFileSync(path.join(__dirname, 'github-cache.json'), 'utf8'));

const curated = {
  'anthropics/skills': {
    category: 'productivity',
    platform: 'claude',
    official: true,
    today: 768,
    descZh: 'Anthropic 官方 Agent Skills 仓库，提供文档处理、表格、PPT、PDF 等可直接调用的技能包，也是 SKILL.md 规范的最佳参考。',
    reasonZh: '官方出品，定义了 Agent Skills 的事实标准；每次规范更新都会带来一波新的安装与二创。'
  },
  'anthropics/claude-code': {
    category: 'coding',
    platform: 'claude',
    official: true,
    today: 496,
    install: 'npx skills add anthropics/claude-code --skill frontend-design',
    descZh: 'Claude Code 官方仓库，内置 frontend-design、simplify 等技能与插件机制，是搭建 Claude 智能体工作流的起点。',
    reasonZh: '官方主仓，技能、插件与权限模型的风向标，开发者持续跟进。'
  },
  'vercel-labs/skills': {
    category: 'platform',
    platform: 'universal',
    official: true,
    today: 128,
    descZh: 'Vercel 出品的通用 Agent Skills 安装器，一条 npx skills add 就能把技能装进 Claude Code、Codex、Cursor 等客户端。',
    reasonZh: '把技能安装标准化成一条命令，成为 2026 年技能分发的默认入口。'
  },
  'google/skills': {
    category: 'platform',
    platform: 'universal',
    official: true,
    today: 78,
    descZh: 'Google 官方 Agent Skills 合集，覆盖 Gemini、Google Cloud 与 Workspace 等技术栈。',
    reasonZh: '大厂官方技能库，跨代理兼容性好，企业团队采用率高。'
  },
  'NVIDIA/skills': {
    category: 'data',
    platform: 'universal',
    official: true,
    today: 88,
    descZh: 'NVIDIA 官方技能集，把 CUDA、cuOpt 等 GPU 与数值优化能力封装成 Agent 可调用的技能。',
    reasonZh: '把专业 GPU 工具链带进 Agent，科学计算与优化场景的刚需。'
  },
  'MiniMax-AI/mcode-stack': {
    category: 'coding',
    platform: 'minimax',
    official: true,
    isNew: true,
    today: 156,
    install: 'git clone https://github.com/MiniMax-AI/mcode-stack.git && mkdir -p ~/.agents/skills && cp -R mcode-stack/stacks/ronny/skills/* ~/.agents/skills/',
    installKind: 'manual',
    descZh: 'MiniMax 开源的 MCode Stack，包含其 coding 团队日常使用的 15 个 SKILL.md 技能与检查清单。',
    reasonZh: 'MiniMax 官方首次开源内部技能栈，是研究国产 Agent 工程实践的一手样本。'
  },
  'obra/superpowers': {
    category: 'agent',
    platform: 'universal',
    today: 1142,
    descZh: '一套 Agent 技能框架与软件开发方法论，把头脑风暴、计划、TDD、调试、评审串成可复用的工作流。',
    reasonZh: '技能数量与工程完整度兼备，社区口碑带动星标持续攀升。'
  },
  'addyosmani/agent-skills': {
    category: 'coding',
    platform: 'universal',
    today: 528,
    descZh: 'Addy Osmani 整理的面向 AI 编程代理的生产级工程技能，覆盖代码质量、测试、性能与协作。',
    reasonZh: '来自一线工程负责人，内容可直接落地到日常开发。'
  },
  'nextlevelbuilder/ui-ux-pro-max-skill': {
    category: 'design',
    platform: 'universal',
    today: 812,
    descZh: '为 AI 代理注入 UI/UX 设计智能，覆盖多平台的设计规范、组件与视觉决策。',
    reasonZh: '解决 AI 生成界面千篇一律的痛点，设计师与前端团队大量收藏。'
  },
  'emilkowalski/skills': {
    category: 'design',
    platform: 'universal',
    today: 264,
    descZh: '设计师 / 工程师 Emil Kowalski 的技能集，聚焦交互细节、动效与界面质感。',
    reasonZh: '以细节见长，适合想让 AI 产出更有品味的团队。'
  },
  'Nutlope/hallmark': {
    category: 'design',
    platform: 'universal',
    today: 416,
    descZh: '反 AI 味的设计技能，帮助 Claude Code、Cursor、Codex 生成不像模板的界面。',
    reasonZh: '直击 AI 设计同质化，轻量 skill 带来明显的视觉提升。'
  },
  'pbakaus/impeccable': {
    category: 'design',
    platform: 'universal',
    today: 596,
    descZh: '给编程代理的一套设计词汇表，用 polish、bolder、critique 等指令控制视觉质量。',
    reasonZh: '把设计评审变成可执行指令，设计师上手成本低。'
  },
  'Leonxlnx/taste-skill': {
    category: 'design',
    platform: 'universal',
    today: 664,
    descZh: '让编程代理具备审美：艺术指导、参考图与浏览器验收，而不是套模板。',
    reasonZh: '审美类技能稀缺，浏览器验收闭环让它脱颖而出。'
  },
  'cathrynlavery/diagram-design': {
    category: 'design',
    platform: 'universal',
    today: 238,
    descZh: '编辑级图表设计技能，内置 45 种图表类型，输出自包含的 HTML + SVG。',
    reasonZh: '不依赖 Mermaid，出图质感接近专业信息设计。'
  },
  'tt-a1i/archify': {
    category: 'design',
    platform: 'universal',
    today: 438,
    descZh: '把想法、计划或代码库转成可交互的精美架构图，支持 Claude Code、Codex 等客户端。',
    reasonZh: '架构沟通刚需，生成结果可直接分享给团队。'
  },
  'thedotmack/claude-mem': {
    category: 'memory',
    platform: 'universal',
    today: 552,
    descZh: '跨会话持久记忆：自动捕获代理会话内容，压缩后在未来会话中注入相关上下文。',
    reasonZh: '解决 Agent 失忆问题，兼容 Claude Code、Codex、OpenCode 等主流客户端。'
  },
  'Graphify-Labs/graphify': {
    category: 'knowledge',
    platform: 'universal',
    today: 702,
    descZh: '把代码库、文档、SQL、配置与 PDF 转成可查询知识图谱，边关系可解释，无需向量库。',
    reasonZh: '本地确定性解析加可解释图谱，适合大型代码库问答。'
  },
  'Egonex-AI/Understand-Anything': {
    category: 'knowledge',
    platform: 'universal',
    today: 462,
    descZh: '把任意代码转成可探索、可搜索、可提问的交互式知识图谱，支持多个 CLI。',
    reasonZh: '学习陌生代码库的效率工具，跨客户端兼容。'
  },
  'Panniantong/Agent-Reach': {
    category: 'research',
    platform: 'universal',
    today: 574,
    descZh: '给 Agent 装上互联网之眼：一个 CLI 读取 / 搜索 Twitter、Reddit、YouTube、GitHub、B 站、小红书等平台，零 API 费用。',
    reasonZh: '覆盖平台极广且零 API 成本，内容研究与舆情场景爆发。'
  },
  'mvanhorn/last30days-skill': {
    category: 'research',
    platform: 'universal',
    today: 304,
    descZh: '跨 Reddit、X、YouTube、HN、Polymarket 与网页做主题研究，并合成有依据的总结。',
    reasonZh: '把多源检索与摘要打包成一条技能，研究效率提升明显。'
  },
  'K-Dense-AI/scientific-agent-skills': {
    category: 'science',
    platform: 'universal',
    today: 292,
    descZh: '面向科研的 Agent Skills 库，177 个经验证的技能加 100+ 科学数据库，覆盖生物、化学、医学与药物发现。',
    reasonZh: '科研技能垂直度最高，被大量实验室采用。'
  },
  'Imbad0202/academic-research-skills': {
    category: 'science',
    platform: 'claude',
    today: 138,
    descZh: '学术研究全流程技能：调研、写作、评审、修订、定稿。',
    reasonZh: '把论文工作流拆成可复用步骤，研究生群体传播快。'
  },
  'coreyhaines31/marketingskills': {
    category: 'marketing',
    platform: 'universal',
    today: 252,
    descZh: '营销技能包，覆盖 CRO、文案、SEO、分析与增长工程。',
    reasonZh: '增长团队可直接落地的技能组合，商业价值明确。'
  },
  'cloudflare/security-audit-skill': {
    category: 'security',
    platform: 'universal',
    official: true,
    today: 376,
    descZh: '多阶段安全审计技能，输出可独立验证、机器可读的漏洞发现。',
    reasonZh: 'Cloudflare 官方出品，把安全审计做成可复现流程。'
  },
  'blader/humanizer': {
    category: 'writing',
    platform: 'universal',
    today: 304,
    descZh: '去除文本中的 AI 写作痕迹，让输出更像真人写作。',
    reasonZh: '内容创作者刚需，轻量且效果直观。'
  },
  'ayghri/i-have-adhd': {
    category: 'productivity',
    platform: 'universal',
    today: 212,
    descZh: '让编程代理别把答案埋在长篇输出里，以 ADHD 友好的方式先给结论。',
    reasonZh: '一个很小的行为约束，却显著改善日常阅读体验。'
  },
  'JuliusBrussee/caveman': {
    category: 'coding',
    platform: 'universal',
    today: 618,
    descZh: '用更少的 token 说同样的话：技能加本地代理压缩回答与工具输出，原文可恢复。',
    reasonZh: '直接降低 token 成本，开发者对账单高度敏感。'
  },
  'rtk-ai/rtk': {
    category: 'platform',
    platform: 'universal',
    today: 398,
    descZh: '单二进制 CLI 代理，把常见开发命令的 LLM token 消耗降低 60–90%。',
    reasonZh: '零依赖、即装即用，成本优化效果可量化。'
  },
  'headroomlabs-ai/headroom': {
    category: 'platform',
    platform: 'universal',
    today: 174,
    descZh: '在内容进入 LLM 前压缩工具输出、日志、文件与 RAG 片段，JSON 场景可省 60–95% token。',
    reasonZh: '上下文压缩是 2026 年最痛的工程问题之一。'
  },
  'wshobson/agents': {
    category: 'coding',
    platform: 'universal',
    today: 212,
    descZh: '一份 Markdown 写就、可生成适配多客户端的 agents / skills / commands 集合，带校验与评测。',
    reasonZh: '跨客户端适配做得扎实，适合团队统一技能资产。'
  },
  'ComposioHQ/awesome-claude-skills': {
    category: 'collection',
    platform: 'universal',
    today: 96,
    install: 'git clone https://github.com/ComposioHQ/awesome-claude-skills.git',
    installKind: 'clone',
    descZh: '精选 Claude Skills 资源清单，持续收录教程、工具与案例。',
    reasonZh: '新手找技能的第一站，导航价值高。'
  },
  'sickn33/agentic-awesome-skills': {
    category: 'collection',
    platform: 'universal',
    today: 118,
    install: 'npx skills add sickn33/agentic-awesome-skills',
    descZh: '3000+ 可复用 AI Agent 技能，带本地目录发现、代理自选与计划预览。',
    reasonZh: '数量与工具链兼备，一站式技能市场。'
  },
  'VoltAgent/awesome-openclaw-skills': {
    category: 'collection',
    platform: 'universal',
    today: 108,
    install: 'git clone https://github.com/VoltAgent/awesome-openclaw-skills.git',
    installKind: 'clone',
    descZh: 'OpenClaw 技能大全，从官方注册表筛选并分类了 5400+ 技能。',
    reasonZh: 'OpenClaw 生态最大索引，装机前必查。'
  },
  'obsidianmd/obsidian-skills': {
    category: 'productivity',
    platform: 'universal',
    official: true,
    today: 224,
    descZh: '教 Agent 使用 Obsidian 与开放格式（Markdown、Bases、JSON Canvas）。',
    reasonZh: '笔记党刚需，官方维护质量稳定。'
  },
  'shanraisshan/claude-code-best-practice': {
    category: 'collection',
    platform: 'universal',
    today: 148,
    install: 'git clone https://github.com/shanraisshan/claude-code-best-practice.git',
    installKind: 'clone',
    descZh: '从 vibe coding 到 agentic engineering 的 Claude Code 最佳实践合集。',
    reasonZh: '实践导向，适合团队做 Agent 工程规范。'
  },
  'gsd-build/get-shit-done': {
    category: 'coding',
    platform: 'universal',
    today: 162,
    descZh: '轻量但强大的元提示、上下文工程与规格驱动开发系统。',
    reasonZh: '把规格驱动开发做成可执行流程，社区讨论度高。'
  },
  'career-ops-hq/career-ops': {
    category: 'career',
    platform: 'universal',
    today: 318,
    descZh: '开源 AI 求职代理：扫描职位、按简历打分、定制 ATS 简历与求职信、准备面试。',
    reasonZh: '求职季刚需，端到端覆盖投递前所有环节。'
  },
  'ai-job-search-dev/ai-job-search': {
    category: 'career',
    platform: 'claude',
    today: 278,
    descZh: '本地运行的 AI 求职框架，基于 Claude Code 评估职位、改简历、写求职信与面试准备。',
    reasonZh: '隐私友好、可 fork 自持，适合技术岗位。'
  },
  'OpenMontageInc/OpenMontage': {
    category: 'media',
    platform: 'universal',
    today: 332,
    descZh: '开源智能视频制作系统，12 条生产管线、100+ 工具、700+ 技能与制作知识文件。',
    reasonZh: '把编码助手变成视频工作室，技能规模罕见。'
  },
  'heygen-com/hyperframes': {
    category: 'media',
    platform: 'universal',
    today: 354,
    descZh: '可编辑的 AI 视频编辑器，用自然语言描述视频并生成可逐帧修改的工程。',
    reasonZh: '解决 AI 视频不可编辑的痛点，创作链路完整。'
  },
  'alibaba/open-code-review': {
    category: 'coding',
    platform: 'universal',
    official: true,
    today: 186,
    descZh: '阿里巴巴大规模验证的代码评审工具，确定性管线加 LLM Agent，支持多语言规则。',
    reasonZh: '大厂生产级实践，评论可精确到行。'
  },
  'elastic/agent-skills': {
    category: 'data',
    platform: 'universal',
    official: true,
    isNew: true,
    today: 64,
    descZh: 'Elastic 官方 Agent Skills，把 Elasticsearch / ES|QL 能力教给 AI 代理。',
    reasonZh: '官方垂直技能，搜索与可观测场景直接可用。'
  },
  'googleworkspace/cli': {
    category: 'productivity',
    platform: 'universal',
    official: true,
    today: 198,
    descZh: 'Google Workspace 官方 CLI，带 MCP 服务与 Agent Skills，可操作 Drive、Gmail、Calendar、Sheets。',
    reasonZh: '办公套件与 Agent 的官方桥梁，企业场景刚需。'
  },
  'multica-ai/andrej-karpathy-skills': {
    category: 'coding',
    platform: 'claude',
    today: 1036,
    descZh: '一份 CLAUDE.md，把 Andrej Karpathy 对 LLM 编程陷阱的观察变成可执行的编码约束。',
    reasonZh: '单文件、零依赖，却能明显改善 Claude Code 的行为。'
  },
  'DietrichGebert/ponytail': {
    category: 'coding',
    platform: 'universal',
    today: 924,
    descZh: '让 AI 代理像最懒的资深工程师一样思考：最好的代码是没写的代码。',
    reasonZh: '反过度工程理念引发共鸣，传播极快。'
  },
  'affaan-m/ECC': {
    category: 'agent',
    platform: 'universal',
    today: 1286,
    descZh: 'Agent harness 性能优化系统：技能、直觉、记忆、安全与研究优先开发，支持 Claude Code、Codex、OpenCode 等。',
    reasonZh: '覆盖 Agent 工程全链路，跨客户端能力强。'
  },
  'openai/skills': {
    category: 'platform',
    platform: 'gpt',
    official: true,
    today: 286,
    descZh: 'OpenAI 官方 Codex Skills 目录，收录可直接安装到 Codex 的技能与配套说明。',
    reasonZh: 'OpenAI 官方技能入口，Codex 用户的默认起点。'
  },
  'github/awesome-copilot': {
    category: 'collection',
    platform: 'gpt',
    official: true,
    today: 142,
    install: 'git clone https://github.com/github/awesome-copilot.git',
    installKind: 'clone',
    descZh: 'GitHub 官方维护的 Copilot 资源合集，包含社区贡献的 instructions、agents、skills 与配置。',
    reasonZh: 'Copilot 生态最权威的合集，更新频率高。'
  }
};

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return function rnd() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rnd, min, max) {
  return Math.floor(rnd() * (max - min + 1)) + min;
}

const categoryMeta = CATEGORIES.map(({ id, name, en, color }) => ({ id, name, en, color }));

const skills = cache.map((repo) => {
  const c = curated[repo.full_name] || {};
  const rnd = mulberry32(hashString(repo.full_name));
  const today = c.today ?? 0;
  const category = c.category || 'other';
  const platform = c.platform || 'universal';
  const install = buildAgentInstallPrompt({
    repo: repo.full_name,
    name: repo.name || repo.full_name.split('/')[1],
    url: repo.html_url || `https://github.com/${repo.full_name}`
  });

  const trend = [];
  let cursor = repo.stars;
  trend.unshift(cursor);
  for (let i = 1; i < 8; i += 1) {
    cursor -= Math.round(today * (0.72 + rnd() * 0.56));
    trend.unshift(Math.max(0, cursor));
  }

  const isNew = Boolean(c.isNew);
  const rankDelta = isNew
    ? { rising: null, popular: null, top: null }
    : {
        rising: randInt(rnd, -5, 9),
        popular: randInt(rnd, -4, 6),
        top: randInt(rnd, -2, 3)
      };

  return {
    id: repo.full_name,
    name: repo.name || repo.full_name.split('/')[1],
    owner: repo.owner || repo.full_name.split('/')[0],
    repo: repo.full_name,
    url: repo.html_url || `https://github.com/${repo.full_name}`,
    homepage: repo.homepage || '',
    description: repo.description || '',
    descriptionZh: c.descZh,
    reasonZh: c.reasonZh,
    stars: repo.stars,
    starsToday: today,
    stars7d: repo.stars - trend[0],
    trend,
    forks: repo.forks || 0,
    issues: repo.open_issues || 0,
    language: repo.language || '—',
    license: repo.license || '—',
    topics: (repo.topics || []).slice(0, 8),
    createdAt: repo.created_at || '',
    updatedAt: repo.updated_at || '',
    pushedAt: repo.pushed_at || '',
    category,
    platform,
    install,
    installKind: 'agent',
    official: Boolean(c.official),
    isNew,
    rankDelta,
    estimated: true
  };
});

// 排名与综合分
const byStars = [...skills].sort((a, b) => b.stars - a.stars);
byStars.forEach((s, i) => { s.rank = i + 1; });
skills.forEach((s) => {
  s.scores = {
    rising: s.starsToday,
    popular: s.stars7d + s.stars * 0.02,
    top: s.stars
  };
});

const data = {
  version: 1,
  generatedAt: new Date().toISOString(),
  date: new Date().toISOString().slice(0, 10),
  estimated: true,
  source: 'GitHub REST API · curated seed snapshot',
  total: skills.length,
  categories: categoryMeta,
  skills
};

fs.writeFileSync(path.join(root, 'data', 'skills.json'), `${JSON.stringify(data, null, 2)}\n`);
fs.writeFileSync(
  path.join(root, 'data', 'skills.js'),
  `/* 由 scripts/build-seed.mjs 生成。每日更新请运行 scripts/sync.mjs 或 GitHub Actions。 */\nwindow.SKILL_RADAR_DATA = ${JSON.stringify(data, null, 2)};\n`
);

console.log(`generated ${skills.length} skills -> data/skills.js`);
console.log(`top: ${byStars.slice(0, 3).map((s) => `${s.name}(${s.stars})`).join(', ')}`);
