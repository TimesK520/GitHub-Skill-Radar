/**
 * GitHub Skill Radar — 固定分类体系
 *
 * 规则：
 * 1. 每个技能只能属于一个分类（category 是字符串，不是数组）。
 * 2. 自动分类只能从下面的 CATEGORIES 中选择，不能在同步时凭空创建分类。
 * 3. 管理员可以在后台「分类管理」中显式新增分类，或对单个技能做人工校正。
 */

export const CATEGORIES = [
  {
    id: 'agent',
    name: '智能体',
    en: 'Agents',
    color: '#a78bfa',
    keywords: ['multi-agent', 'agent framework', 'agent harness', 'orchestration', 'swarm', 'autonomous agent', 'agentic framework', 'harness']
  },
  {
    id: 'coding',
    name: '编程开发',
    en: 'Coding',
    color: '#60a5fa',
    keywords: ['code review', 'coding agent', 'codebase', 'refactor', 'debug', 'tdd', 'spec-driven', 'software development', 'developer', 'code generation', 'engineering skill', 'coding skill', 'codex', 'claude code']
  },
  {
    id: 'design',
    name: '设计创意',
    en: 'Design',
    color: '#f472b6',
    keywords: ['design', 'ui/ux', 'figma', 'css', 'diagram', 'visual', 'animation', 'frontend design', 'art direction', 'taste', 'anti-slop', 'design system', 'motion']
  },
  {
    id: 'writing',
    name: '写作内容',
    en: 'Writing',
    color: '#fbbf24',
    keywords: ['writing', 'copywriting', 'humanize', 'seo', 'content', 'blog', 'editing', 'rewrite', '文案', '写作']
  },
  {
    id: 'research',
    name: '研究检索',
    en: 'Research',
    color: '#38bdf8',
    keywords: ['research', 'web search', 'reddit', 'twitter', 'youtube', 'academic research', 'literature', 'search engine', 'information retrieval', 'last30days', 'social media research']
  },
  {
    id: 'data',
    name: '数据分析',
    en: 'Data',
    color: '#34d399',
    keywords: ['data analysis', 'sql', 'analytics', 'database', 'elasticsearch', 'visualization', 'chart', 'pandas', 'data science', 'cuda', 'gpu']
  },
  {
    id: 'memory',
    name: '记忆上下文',
    en: 'Memory',
    color: '#c084fc',
    keywords: ['memory', 'persistent context', 'session memory', 'recall', 'context compression', 'context engineering', 'long-term memory']
  },
  {
    id: 'automation',
    name: '自动化',
    en: 'Automation',
    color: '#facc15',
    keywords: ['automation', 'workflow automation', 'cron', 'rpa', 'pipeline', 'scheduled task', 'browser automation']
  },
  {
    id: 'browser',
    name: '浏览器操作',
    en: 'Browser',
    color: '#22d3ee',
    keywords: ['browser use', 'playwright', 'puppeteer', 'scraping', 'web automation', 'browser automation', 'headless browser']
  },
  {
    id: 'devops',
    name: '运维部署',
    en: 'DevOps',
    color: '#fb923c',
    keywords: ['docker', 'kubernetes', 'ci/cd', 'deploy', 'cloud infrastructure', 'devops', 'terraform', 'observability', 'monitoring']
  },
  {
    id: 'security',
    name: '安全审计',
    en: 'Security',
    color: '#f87171',
    keywords: ['security', 'audit', 'pentest', 'penetration', 'vulnerability', 'reverse engineering', 'malware', 'threat', 'security research']
  },
  {
    id: 'productivity',
    name: '效率办公',
    en: 'Productivity',
    color: '#2dd4bf',
    keywords: ['productivity', 'office', 'notion', 'obsidian', 'email', 'calendar', 'workspace', 'pdf', 'pptx', 'xlsx', 'document', 'slides', 'spreadsheet', 'drive', 'gmail']
  },
  {
    id: 'media',
    name: '音视频图像',
    en: 'Media',
    color: '#e879f9',
    keywords: ['video', 'audio', 'image generation', 'ffmpeg', 'remotion', 'motion graphics', 'video editing', 'image editing', 'media production']
  },
  {
    id: 'science',
    name: '科研学术',
    en: 'Science',
    color: '#818cf8',
    keywords: ['scientific', 'science', 'biology', 'chemistry', 'medicine', 'drug discovery', 'bioinformatics', 'academic writing', 'paper', 'phd', 'research pipeline']
  },
  {
    id: 'marketing',
    name: '营销增长',
    en: 'Marketing',
    color: '#fb7185',
    keywords: ['marketing', 'growth', 'cro', 'ads', 'copywriting', 'social media', 'seo', 'brand', 'campaign']
  },
  {
    id: 'career',
    name: '职业求职',
    en: 'Career',
    color: '#a3e635',
    keywords: ['job search', 'resume', 'interview', 'career', 'ats', 'cover letter', 'job application', 'recruiting']
  },
  {
    id: 'knowledge',
    name: '知识管理',
    en: 'Knowledge',
    color: '#67e8f9',
    keywords: ['knowledge graph', 'knowledge base', 'notes', 'documentation', 'rag', 'codebase analysis', 'code graph', 'second brain']
  },
  {
    id: 'platform',
    name: '平台工具',
    en: 'Platform',
    color: '#94a3b8',
    keywords: ['cli', 'sdk', 'gateway', 'proxy', 'installer', 'toolkit', 'catalog', 'marketplace', 'package manager', 'skills cli']
  },
  {
    id: 'collection',
    name: '资源合集',
    en: 'Collections',
    color: '#f59e0b',
    keywords: ['awesome', 'curated list', 'collection', 'resources', 'best practices', 'catalog', 'directory']
  },
  {
    id: 'other',
    name: '其他',
    en: 'Other',
    color: '#9ca3af',
    keywords: []
  }
];

export const PLATFORMS = {
  claude: { id: 'claude', name: 'Claude', short: 'Claude', color: '#e07a5f', desc: 'Claude Code / Anthropic 专属' },
  gpt: { id: 'gpt', name: 'GPT / Codex', short: 'GPT', color: '#10b981', desc: 'OpenAI Codex / ChatGPT 专属' },
  minimax: { id: 'minimax', name: 'MiniMax', short: 'MiniMax', color: '#ff5c35', desc: 'MiniMax Code 专属' },
  universal: { id: 'universal', name: '通用', short: '通用', color: '#8aa4c8', desc: '跨 Claude / GPT / MiniMax 等客户端' }
};

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

const COLLECTION_HINTS = ['awesome', 'curated list', 'collection of', 'best practices', 'resources for', 'skills catalog', 'directory of'];

function textOf(repo = {}) {
  return [
    repo.name || '',
    repo.full_name || '',
    repo.description || '',
    ...(repo.topics || []),
    repo.readme || ''
  ].join(' ').toLowerCase();
}

/**
 * 规则分类器：只在固定分类表里选一个，永不新建分类。
 * 返回 category id。
 */
export function classifyCategory(repo = {}) {
  const text = textOf(repo);
  const name = String(repo.name || repo.full_name || '').toLowerCase();
  const desc = String(repo.description || '').toLowerCase();

  // 资源合集优先，避免 awesome 列表被归到具体功能
  if (COLLECTION_HINTS.some((h) => name.includes(h) || desc.includes(h))) return 'collection';

  let best = { id: 'other', score: 0 };
  for (const cat of CATEGORIES) {
    if (cat.id === 'other') continue;
    let score = 0;
    for (const kw of cat.keywords) {
      const k = kw.toLowerCase();
      if (!text.includes(k)) continue;
      score += 1;
      if (name.includes(k)) score += 2;
      if (desc.includes(k)) score += 1;
      if ((repo.topics || []).some((t) => String(t).toLowerCase() === k)) score += 1;
    }
    if (score > best.score) best = { id: cat.id, score };
  }
  return best.score > 0 ? best.id : 'other';
}

/**
 * 平台/专属标签检测：claude | gpt | minimax | universal
 * 同时支持两个及以上客户端时标记为「通用」。
 */
export function detectPlatform(repo = {}) {
  const text = textOf(repo);
  const hasMini = /minimax|mcode|mini\s*max/.test(text);
  const hasClaude = /claude|anthropic/.test(text);
  const hasGpt = /openai|chatgpt|codex|github copilot|\bcopilot\b/.test(text);
  const hasOther = /gemini|cursor|opencode|openclaw|antigravity|kiro|\bcline\b|windsurf|qwen|kimi|glm|hermes|pi agent/.test(text);

  const families = [hasClaude, hasGpt, hasOther, hasMini].filter(Boolean).length;
  if (families >= 2) return 'universal';
  if (hasMini) return 'minimax';
  if (hasClaude) return 'claude';
  if (hasGpt) return 'gpt';
  return 'universal';
}

/**
 * 安装指令：生成可直接粘贴到 WorkBuddy / Claude / Codex 等智能体里的自然语言指令，
 * 不再提供终端命令。这样用户复制后交给智能体执行即可。
 */
export function buildAgentInstallPrompt(repo = {}) {
  const full = String(repo.repo || repo.full_name || `${repo.owner || ''}/${repo.name || ''}`)
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/^\/+|\/+$/g, '');
  const url = repo.url || repo.html_url || (full ? `https://github.com/${full}` : '');
  const name = String(repo.name || full.split('/')[1] || '这个技能').trim();
  return url
    ? `请帮我安装「${name}」技能：${url}`
    : `请帮我安装「${name}」技能`;
}

/**
 * 兼容旧调用：同步脚本仍使用 buildInstallCommand，但输出统一为智能体安装指令。
 */
export function buildInstallCommand(repo = {}) {
  return { command: buildAgentInstallPrompt(repo), kind: 'agent' };
}

export function categoryName(id) {
  return CATEGORY_MAP[id]?.name || '其他';
}

export function isKnownCategory(id) {
  return Boolean(CATEGORY_MAP[id]);
}
