export const APP_NAME = 'GitHub Skill Radar';
export const APP_TAGLINE = 'AI SKILL INTELLIGENCE';
export const STORAGE_KEY = 'skill-radar.state.v1';
export const DATA_VERSION = 1;

export const BOARDS = [
  {
    id: 'discover',
    name: '今日新发现',
    short: '新发现',
    icon: 'sparkles',
    desc: '跳过已收藏和已拉黑，按新鲜度与增长速度推荐没试过的项目',
    scoreLabel: '推荐分'
  },
  {
    id: 'rising',
    name: '飙升榜',
    short: '飙升',
    icon: 'flame',
    desc: '按 24 小时星标增量排序',
    scoreLabel: '今日新增'
  },
  {
    id: 'popular',
    name: '流行榜',
    short: '流行',
    icon: 'trend',
    desc: '近 7 日新增 + 历史体量的综合热度',
    scoreLabel: '综合热度'
  },
  {
    id: 'top',
    name: 'TOP榜',
    short: 'TOP',
    icon: 'crown',
    desc: '按 GitHub 星标总量排序',
    scoreLabel: '星标总量'
  }
];

export const BOARD_MAP = Object.fromEntries(BOARDS.map((b) => [b.id, b]));

export const FAVORITE_STATUS = [
  { id: 'todo', name: '待测试', color: '#fbbf24', icon: 'clock' },
  { id: 'testing', name: '测试中', color: '#60a5fa', icon: 'play' },
  { id: 'passed', name: '已通过', color: '#34d399', icon: 'check' },
  { id: 'dropped', name: '黑名单', color: '#fb7185', icon: 'shield' }
];

export const FAVORITE_STATUS_MAP = Object.fromEntries(FAVORITE_STATUS.map((s) => [s.id, s]));

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  board: 'discover',
  pageSize: 24,
  showTrend: true,
  compact: false,
  autoTranslate: true,
  defaultPlatform: 'all'
};

export const LLM_PRESETS = [
  {
    id: 'openai',
    name: 'OpenAI / 兼容',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1-mini',
    hint: '任何兼容 /chat/completions 的服务都可以'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    hint: '国内直连，中文翻译质量稳定'
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow 硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'deepseek-ai/DeepSeek-V4-Flash',
    hint: '国内直连，DeepSeek-V4-Flash 性价比高；推理模型建议 max_tokens 留足'
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    baseUrl: 'https://api.minimaxi.com/v1',
    model: 'MiniMax-M2',
    hint: 'MiniMax 开放平台，兼容 OpenAI 协议'
  },
  {
    id: 'moonshot',
    name: 'Moonshot / Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'kimi-k2-0905-preview',
    hint: '长上下文，适合批量处理简介'
  },
  {
    id: 'moss',
    name: 'Moss / Nex-N2.6',
    baseUrl: 'https://api.mosi.cn/v1',
    model: 'nex-n2.6',
    hint: '域名是 api.mosi.cn（不是 platform.moss.cn）；Nex-N2.6 已计费，账户需有余额'
  },
  {
    id: 'dashscope',
    name: '阿里百炼',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    hint: '通义千问兼容模式'
  },
  {
    id: 'ollama',
    name: 'Ollama 本地',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen3:8b',
    hint: '本地模型，API Key 可留空'
  },
  {
    id: 'custom',
    name: '自定义',
    baseUrl: '',
    model: '',
    hint: '填写任意 OpenAI 兼容端点'
  }
];

export const INSTALL_NOTES = {
  agent: '复制后粘贴到 WorkBuddy / Claude / Codex 等智能体对话中执行',
  skill: '复制后粘贴到 WorkBuddy / Claude / Codex 等智能体对话中执行',
  clone: '复制后粘贴到智能体对话中，让它克隆合集并挑选需要的技能',
  manual: '复制后粘贴到智能体对话中，让它按仓库 README 安装'
};

export const PAGE_SIZES = [
  { value: 12, label: '12 条 / 页' },
  { value: 24, label: '24 条 / 页' },
  { value: 48, label: '48 条 / 页' },
  { value: 'all', label: '全部显示' }
];

export const OFFICIAL_ORGS = [
  'anthropics',
  'openai',
  'google',
  'nvidia',
  'github',
  'cloudflare',
  'elastic',
  'obsidianmd',
  'googleworkspace',
  'alibaba',
  'minimax-ai',
  'vercel-labs'
];
