/**
 * 每日同步：从 GitHub 发现 AI Skill 项目，计算星标增量与排名变化。
 *
 *   GITHUB_TOKEN=ghp_xxx node scripts/sync.mjs
 *   GITHUB_TOKEN=... LLM_BASE_URL=... LLM_API_KEY=... LLM_MODEL=... node scripts/sync.mjs
 *
 * 可选参数：
 *   --no-llm     跳过中文补全
 *   --dry-run    只打印结果，不写文件
 *   --plan       只打印搜索计划，不访问网络
 *   --max=300    最多保留多少条
 *
 * 输出：
 *   data/skills.json   结构化数据
 *   data/skills.js     window.SKILL_RADAR_DATA = ...
 *   data/history.json  每日星标快照（用于计算增量）
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  CATEGORIES,
  PLATFORMS,
  buildInstallCommand,
  classifyCategory,
  detectPlatform
} from '../js/taxonomy.js';
import { OFFICIAL_ORGS } from '../js/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');
const skillsJsonPath = path.join(dataDir, 'skills.json');
const skillsJsPath = path.join(dataDir, 'skills.js');
const historyPath = path.join(dataDir, 'history.json');

const args = process.argv.slice(2);
const NO_LLM = args.includes('--no-llm');
const DRY_RUN = args.includes('--dry-run');
const maxArg = args.find((arg) => arg.startsWith('--max='));
const MAX_SKILLS = Math.max(40, Number(maxArg?.split('=')[1] || process.env.MAX_SKILLS || 300));

const GITHUB_TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const LLM_BASE_URL = (process.env.LLM_BASE_URL || '').replace(/\/+$/, '');
const LLM_API_KEY = process.env.LLM_API_KEY || '';
const LLM_MODEL = process.env.LLM_MODEL || '';
const LLM_MAX_ITEMS = Math.max(0, Number(process.env.LLM_MAX_ITEMS || 30));
const LLM_READY = Boolean(!NO_LLM && LLM_BASE_URL && LLM_MODEL && (LLM_API_KEY || /localhost|127\.0\.0\.1/.test(LLM_BASE_URL)));

const TODAY = new Date().toISOString().slice(0, 10);
const HISTORY_DAYS = 120;
const MAX_TREND_POINTS = 8;
const CATEGORY_IDS = new Set(CATEGORIES.map((category) => category.id));
const PLATFORM_IDS = new Set(Object.keys(PLATFORMS));

const SEARCH_QUERIES = [
  { q: 'topic:agent-skills', pages: 2 },
  { q: 'topic:claude-skills', pages: 2 },
  { q: 'topic:ai-skills', pages: 2 },
  { q: 'topic:codex-skills' },
  { q: 'topic:skill-md' },
  { q: '"agent skills" in:name,description,readme stars:>10' },
  { q: '"claude skills" in:name,description,readme stars:>10' },
  { q: '"SKILL.md" in:readme stars:>5' },
  { q: '"skills" "claude code" in:name,description,readme stars:>20' },
  { q: '"skills" codex in:name,description,readme stars:>10' },
  { q: 'minimax skills in:name,description,readme' },
  { q: 'skills cli agent in:name,description stars:>25' }
];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...values) => console.log('[sync]', ...values);
const warn = (...values) => console.warn('[sync]', ...values);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function dateMinus(date, days) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}

function daysBetween(from, to = TODAY) {
  if (!from) return Infinity;
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();
  return Math.round((end - start) / 86400000);
}

// 搜索计划：核心查询翻页，另加“最近新建 / 最近活跃”查询，专门捞成长型项目。
function buildSearchQueries() {
  const d7 = dateMinus(TODAY, 7);
  const d30 = dateMinus(TODAY, 30);
  return [
    ...SEARCH_QUERIES,
    { q: `topic:agent-skills created:>=${d30}`, pages: 2 },
    { q: `topic:claude-skills created:>=${d30}`, pages: 2 },
    { q: `"claude skills" created:>=${d30}` },
    { q: `"SKILL.md" created:>=${d30}` },
    { q: `agent skills created:>=${d30} stars:>3` },
    { q: `topic:agent-skills pushed:>=${d7}` },
    { q: `topic:claude-skills pushed:>=${d7}` }
  ];
}

/* ----------------------------- 覆盖文件 ----------------------------- */

function loadOverrides() {
  try {
    const text = fs.readFileSync(path.join(dataDir, 'overrides.js'), 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(text, sandbox, { timeout: 1000 });
    const value = sandbox.window.SKILL_RADAR_OVERRIDES;
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

const overrides = loadOverrides();
const blacklist = {
  repos: (overrides.blacklist?.repos || []).map((v) => String(v).trim().toLowerCase().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '')),
  owners: (overrides.blacklist?.owners || []).map((v) => String(v).trim().toLowerCase().replace(/^@/, '')),
  keywords: (overrides.blacklist?.keywords || []).map((v) => String(v).trim().toLowerCase())
};
// keep：后台导出的收藏列表，同步时永久保留，不参与 240/300 条裁剪。
const keep = new Set(
  (Array.isArray(overrides.keep) ? overrides.keep : [])
    .map((v) => String(v).trim().toLowerCase().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, ''))
    .filter(Boolean)
);

function isKept(id) {
  return keep.has(String(id || '').toLowerCase());
}

function isBlacklisted(repo) {
  const full = String(repo.full_name || '').toLowerCase();
  const owner = full.split('/')[0];
  const text = [repo.name, repo.description, ...(repo.topics || [])].join(' ').toLowerCase();
  if (blacklist.owners.includes(owner)) return true;
  for (const pattern of blacklist.repos) {
    if (pattern.endsWith('/*') && owner === pattern.slice(0, -2)) return true;
    if (pattern === full) return true;
  }
  return blacklist.keywords.some((keyword) => keyword && text.includes(keyword));
}

/* ------------------------------ GitHub ------------------------------ */

async function githubJson(url, { retries = 2 } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'skill-radar-sync',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (GITHUB_TOKEN) headers.Authorization = `Bearer ${GITHUB_TOKEN}`;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    let response;
    try {
      response = await fetch(url, { headers, signal: AbortSignal.timeout(35000) });
    } catch (error) {
      if (attempt >= retries) throw error;
      await sleep(2500 * (attempt + 1));
      continue;
    }

    if (response.ok) return response.json();

    const remaining = response.headers.get('x-ratelimit-remaining');
    const reset = Number(response.headers.get('x-ratelimit-reset') || 0) * 1000;
    const isLimit = response.status === 403 || response.status === 429;
    const body = await response.text().catch(() => '');

    if (isLimit && attempt < retries) {
      const waitMs = reset > Date.now()
        ? Math.min(65000, reset - Date.now() + 1500)
        : 20000 * (attempt + 1);
      warn(`GitHub ${response.status} (remaining=${remaining ?? '?'}), waiting ${Math.round(waitMs / 1000)}s...`);
      await sleep(waitMs);
      continue;
    }

    throw new Error(`GitHub ${response.status}: ${body.slice(0, 180)}`);
  }

  throw new Error('GitHub request failed');
}

function looksLikeSkillRepo(repo) {
  if (!repo?.full_name || repo.archived || repo.fork) return false;
  const stars = Number(repo.stargazers_count) || 0;
  if (stars < 5) return false;

  const text = [repo.name, repo.description, ...(repo.topics || [])].join(' ').toLowerCase();
  const hasSkill = /\bskills?\b/.test(text);
  const hasAgent = /agent|claude|codex|copilot|minimax|anthropic|openai|\bmcp\b|llm|prompt/.test(text);
  if (!hasSkill) {
    if (!hasAgent) return false;
    const hasAiContext = /\bai\b|llm|prompt|agent|claude|codex|copilot|anthropic|openai|minimax/.test(text);
    if (!hasAiContext) return false;
  }
  return true;
}

async function discoverRepos() {
  const found = new Map();
  const delay = GITHUB_TOKEN ? 1800 : 6500;
  const queries = buildSearchQueries();
  const totalRequests = queries.reduce((sum, item) => sum + Math.max(1, item.pages || 1), 0);
  let requestIndex = 0;

  for (const [index, item] of queries.entries()) {
    const pages = Math.max(1, Math.min(3, item.pages || 1));
    let added = 0;
    let totalCount = '?';

    for (let page = 1; page <= pages; page += 1) {
      const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(`${item.q} archived:false fork:false`)}&sort=stars&order=desc&per_page=50&page=${page}`;
      try {
        const result = await githubJson(url);
        totalCount = result.total_count ?? totalCount;
        for (const repo of result.items || []) {
          if (!looksLikeSkillRepo(repo) || isBlacklisted(repo)) continue;
          if (!found.has(repo.full_name)) {
            found.set(repo.full_name, repo);
            added += 1;
          }
        }
      } catch (error) {
        warn(`search failed: ${item.q} page ${page} — ${error.message}`);
        break;
      }

      requestIndex += 1;
      if (requestIndex < totalRequests) await sleep(delay);
    }

    log(`search ${index + 1}/${queries.length}: +${added} (${totalCount} matches) — ${item.q}`);
  }

  return found;
}

/* ------------------------------- README ----------------------------- */

function stripReadme(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|-]{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchReadme(fullName) {
  for (const name of ['README.md', 'readme.md']) {
    try {
      const response = await fetch(`https://raw.githubusercontent.com/${fullName}/HEAD/${name}`, {
        headers: { 'User-Agent': 'skill-radar-sync' },
        signal: AbortSignal.timeout(8000)
      });
      if (response.ok) {
        const text = await response.text();
        return stripReadme(text).slice(0, 6000);
      }
    } catch {
      // README 可选，失败不影响同步
    }
  }
  return '';
}

/* -------------------------------- LLM ------------------------------- */

function parseJsonObject(text) {
  const cleaned = String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('模型没有返回 JSON');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function llmContent(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((part) => part?.text || '').join('');
  return '';
}

function buildLlmPrompt(skill, readme) {
  const categoryList = CATEGORIES
    .filter((category) => category.id !== 'other')
    .map((category) => `${category.id}=${category.name}`)
    .join('、');
  return [
    `仓库：${skill.repo}`,
    `名称：${skill.name}`,
    `英文简介：${skill.description || '（无）'}`,
    `Topics：${(skill.topics || []).join(', ') || '（无）'}`,
    `语言：${skill.language || '未知'}，星标：${skill.stars}`,
    readme ? `README 摘要：${readme.slice(0, 3200)}` : 'README 摘要：（未获取）',
    '',
    `固定分类（只能选一个，返回 id）：${categoryList}、other=其他`,
    '平台（只能选一个，返回 id）：claude=Claude 专属、gpt=GPT/Codex 专属、minimax=MiniMax 专属、universal=通用',
    '',
    '请输出严格 JSON，不要 Markdown 代码块：',
    '{"descriptionZh":"不超过 200 字的中文简介，说清楚它是什么、解决什么问题","reasonZh":"不超过 100 字的中文上榜理由，说明为什么值得关注","category":"分类 id","platform":"平台 id"}'
  ].join('\n');
}

async function enrichWithLlm(skill, readme) {
  const endpoint = /\/chat\/completions$/.test(LLM_BASE_URL)
    ? LLM_BASE_URL
    : `${LLM_BASE_URL}/chat/completions`;
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'skill-radar-sync'
  };
  if (LLM_API_KEY) headers.Authorization = `Bearer ${LLM_API_KEY}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: LLM_MODEL,
      temperature: 0.25,
      max_tokens: 420,
      messages: [
        {
          role: 'system',
          content: '你是 AI 技能雷达的中文编辑。只输出严格 JSON，不要解释，不要 Markdown。分类与平台必须从给定白名单中选择。'
        },
        { role: 'user', content: buildLlmPrompt(skill, readme) }
      ]
    }),
    signal: AbortSignal.timeout(60000)
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`LLM ${response.status}: ${body.slice(0, 160)}`);
  }

  const payload = await response.json();
  const parsed = parseJsonObject(llmContent(payload));
  const descriptionZh = String(parsed.descriptionZh || '').trim().slice(0, 200);
  const reasonZh = String(parsed.reasonZh || '').trim().slice(0, 100);
  if (!descriptionZh || !reasonZh) throw new Error('模型返回的中文内容为空');

  return {
    descriptionZh,
    reasonZh,
    category: CATEGORY_IDS.has(parsed.category) ? parsed.category : skill.category,
    platform: PLATFORM_IDS.has(parsed.platform) ? parsed.platform : skill.platform
  };
}

/* ------------------------------ 数据处理 ---------------------------- */

const previousData = readJson(skillsJsonPath, { skills: [] });
const existingSkills = Array.isArray(previousData.skills) ? previousData.skills : [];
const existingById = new Map(existingSkills.map((skill) => [skill.id, skill]));

const history = readJson(historyPath, { version: 1, updatedAt: null, days: {} });
if (!history.days || typeof history.days !== 'object') history.days = {};

const pastDates = Object.keys(history.days).filter((date) => date < TODAY).sort();
const previousDate = pastDates[pastDates.length - 1] || '';
const previousPreviousDate = pastDates[pastDates.length - 2] || '';
const previousSevenDate = previousDate
  ? [...pastDates].reverse().find((date) => date <= dateMinus(previousDate, 7)) || ''
  : '';

function latestSnapshotFor(id) {
  for (let index = pastDates.length - 1; index >= 0; index -= 1) {
    const date = pastDates[index];
    const stars = history.days[date]?.[id];
    if (Number.isFinite(Number(stars))) return { date, stars: Number(stars) };
  }
  return null;
}

function snapshotAtOrBefore(id, date) {
  if (!date) return null;
  for (let index = pastDates.length - 1; index >= 0; index -= 1) {
    const day = pastDates[index];
    if (day > date) continue;
    const stars = history.days[day]?.[id];
    if (Number.isFinite(Number(stars))) return { date: day, stars: Number(stars) };
  }
  return null;
}

function trendFor(id, currentStars) {
  const points = [];
  for (const date of pastDates.slice(-(MAX_TREND_POINTS - 1))) {
    const stars = history.days[date]?.[id];
    if (Number.isFinite(Number(stars))) points.push(Number(stars));
  }
  points.push(currentStars);
  return points.slice(-MAX_TREND_POINTS);
}

function normalizeRepo(repo) {
  const rawLicense = repo.license;
  const license = rawLicense?.spdx_id && rawLicense.spdx_id !== 'NOASSERTION'
    ? rawLicense.spdx_id
    : typeof rawLicense === 'string'
      ? rawLicense
      : rawLicense?.name || '—';
  return {
    full_name: repo.full_name || repo.repo,
    name: repo.name || String(repo.full_name || repo.repo || '').split('/')[1] || '',
    owner: repo.owner?.login || String(repo.full_name || repo.repo || '').split('/')[0] || '',
    description: repo.description || '',
    html_url: repo.html_url || repo.url || `https://github.com/${repo.full_name || repo.repo}`,
    homepage: repo.homepage || '',
    stargazers_count: Number(repo.stargazers_count ?? repo.stars) || 0,
    forks_count: Number(repo.forks_count ?? repo.forks) || 0,
    open_issues_count: Number(repo.open_issues_count ?? repo.issues) || 0,
    language: repo.language || '—',
    license,
    topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 10) : [],
    created_at: repo.created_at || repo.createdAt || '',
    updated_at: repo.updated_at || repo.updatedAt || '',
    pushed_at: repo.pushed_at || repo.pushedAt || '',
    archived: Boolean(repo.archived),
    fork: Boolean(repo.fork)
  };
}

function buildSkill(repo, existing, fresh = true) {
  const normalized = normalizeRepo(repo);
  const id = normalized.full_name;
  const stars = normalized.stargazers_count;
  const previous = latestSnapshotFor(id);
  const weekAgo = snapshotAtOrBefore(id, dateMinus(TODAY, 7));
  const gap = fresh && previous ? daysBetween(previous.date) : Infinity;

  // 如果中间漏跑了一两天，用区间日均值近似“今日”，避免把两天的增量直接算成一天。
  let starsToday = gap >= 1 && gap <= 3
    ? Math.max(0, Math.round((stars - previous.stars) / gap))
    : null;
  let estimated = true;
  if (starsToday === null && existing && Number.isFinite(Number(existing.starsToday))) {
    starsToday = Math.max(0, Number(existing.starsToday));
  }
  if (starsToday !== null && gap <= 3) estimated = false;

  const weekGap = fresh && weekAgo ? daysBetween(weekAgo.date) : Infinity;
  const stars7d = fresh && weekAgo && weekGap > 0
    ? Math.max(0, Math.round(((stars - weekAgo.stars) * 7) / weekGap))
    : Math.max(0, Number(existing?.stars7d) || 0);

  const category = existing?.category || classifyCategory(normalized);
  const platform = existing?.platform || detectPlatform(normalized);
  const installInfo = buildInstallCommand(
    { ...normalized, install: existing?.install, installKind: existing?.installKind },
    category
  );
  const firstSeen = existing
    ? (existing.firstSeen || (existing.isNew ? TODAY : ''))
    : TODAY;
  const isNew = firstSeen ? daysBetween(firstSeen) <= 2 : false;
  const official = OFFICIAL_ORGS.includes(normalized.owner.toLowerCase());

  return {
    id,
    name: normalized.name,
    owner: normalized.owner,
    repo: id,
    url: normalized.html_url,
    homepage: normalized.homepage,
    description: normalized.description,
    descriptionZh: existing?.descriptionZh || '',
    reasonZh: existing?.reasonZh || '',
    stars,
    starsToday,
    stars7d,
    trend: fresh ? trendFor(id, stars) : (existing?.trend || trendFor(id, stars)),
    forks: normalized.forks_count,
    issues: normalized.open_issues_count,
    language: normalized.language,
    license: normalized.license === '—' ? (existing?.license || '—') : normalized.license,
    topics: normalized.topics.length ? normalized.topics : (existing?.topics || []),
    createdAt: normalized.created_at || existing?.createdAt || '',
    updatedAt: normalized.updated_at || existing?.updatedAt || '',
    pushedAt: normalized.pushed_at || existing?.pushedAt || '',
    category,
    platform,
    install: installInfo.command,
    installKind: installInfo.kind,
    official,
    isNew,
    firstSeen,
    rankDelta: existing?.rankDelta || { rising: null, popular: null, top: null },
    rank: 0,
    scores: { rising: 0, popular: 0, top: 0 },
    estimated
  };
}

/* -------------------------------- 主流程 ---------------------------- */

async function main() {
  log(`start ${TODAY} · token=${GITHUB_TOKEN ? 'yes' : 'no'} · llm=${LLM_READY ? LLM_MODEL : 'off'}`);

  if (args.includes('--plan')) {
    const queries = buildSearchQueries();
    const requests = queries.reduce((sum, item) => sum + Math.max(1, item.pages || 1), 0);
    log(`plan: ${queries.length} queries · ${requests} requests · max=${MAX_SKILLS} · keep=${keep.size}`);
    for (const item of queries) log(`  [${Math.max(1, item.pages || 1)}p] ${item.q}`);
    return;
  }

  const discovered = await discoverRepos();
  log(`discovered ${discovered.size} candidate repos`);

  const merged = new Map();
  for (const skill of existingSkills) {
    if (!skill?.id || isBlacklisted({ full_name: skill.id, name: skill.name, description: skill.description, topics: skill.topics })) continue;
    merged.set(skill.id, { repo: skill, existing: skill, fresh: false });
  }
  // 已收录项目也要用本次 API 的最新星标覆盖旧快照，否则每日增量永远是 0。
  for (const [id, repo] of discovered) {
    merged.set(id, { repo, existing: existingById.get(id) || null, fresh: true });
  }

  let skills = Array.from(merged.values()).map(({ repo, existing, fresh }) => buildSkill(repo, existing, fresh));

  // 新项目补中文（可选）
  let enriched = 0;
  if (LLM_READY) {
    const targets = skills
      .filter((skill) => !skill.descriptionZh || !skill.reasonZh || skill.descriptionZh === skill.description)
      .sort((a, b) => (b.starsToday || 0) - (a.starsToday || 0))
      .slice(0, LLM_MAX_ITEMS);

    if (targets.length) {
      log(`enriching ${targets.length} skills with ${LLM_MODEL}...`);
      for (const [index, skill] of targets.entries()) {
        try {
          const readme = await fetchReadme(skill.repo);
          const result = await enrichWithLlm(skill, readme);
          skill.descriptionZh = result.descriptionZh;
          skill.reasonZh = result.reasonZh;
          skill.category = result.category;
          skill.platform = result.platform;
          enriched += 1;
          log(`  ${index + 1}/${targets.length} ok ${skill.repo}`);
        } catch (error) {
          warn(`  ${index + 1}/${targets.length} fail ${skill.repo} — ${error.message}`);
        }
        await sleep(900);
      }
    }
  } else if (LLM_BASE_URL || LLM_API_KEY) {
    warn('LLM 配置不完整（需要 LLM_BASE_URL、LLM_MODEL、LLM_API_KEY），跳过中文补全');
  }

  // 兜底文案
  for (const skill of skills) {
    if (!skill.descriptionZh) skill.descriptionZh = skill.description || '暂无中文简介';
    if (!skill.reasonZh) skill.reasonZh = '等待中文编辑补全上榜理由。';
  }

  // 保留策略：收藏永久保留；最近 30 天新发现的项目占多数名额；其余按综合价值补齐。
  const retentionScore = (skill) => {
    const today = Math.max(0, skill.starsToday || 0);
    const base = Math.max(1, skill.stars - today);
    const rate = Math.min(0.5, today / base) * 150;
    const growth = Math.log10(today + 1) * 18;
    const quality = Math.log10(skill.stars + 10) * 8;
    const age = daysBetween(skill.firstSeen);
    const fresh = age <= 3 ? 80 : age <= 7 ? 55 : age <= 30 ? 30 : 0;
    return fresh + growth + quality + rate;
  };
  const ranked = [...skills].sort((a, b) => retentionScore(b) - retentionScore(a) || b.stars - a.stars);

  if (ranked.length > MAX_SKILLS) {
    const picked = [];
    const pickedIds = new Set();
    const take = (skill) => {
      if (!skill || pickedIds.has(skill.id)) return false;
      picked.push(skill);
      pickedIds.add(skill.id);
      return true;
    };

    // 1) 收藏永久保留，不占普通名额
    for (const skill of skills) if (isKept(skill.id)) take(skill);
    const keptCount = picked.length;

    // 2) 给最近 30 天首次发现的项目预留 60% 名额，避免被老牌大项目全部挤出
    const freshQuota = Math.max(0, Math.floor(MAX_SKILLS * 0.6) - keptCount);
    let freshCount = 0;
    for (const skill of ranked) {
      if (freshCount >= freshQuota) break;
      if (daysBetween(skill.firstSeen) <= 30 && take(skill)) freshCount += 1;
    }

    // 3) 剩余名额按综合价值补齐（老牌高价值项目仍有机会留下）
    for (const skill of ranked) {
      if (picked.length >= MAX_SKILLS) break;
      take(skill);
    }

    log(`trim ${ranked.length} -> ${picked.length} skills (keep=${keptCount}, fresh=${freshCount})`);
    skills = picked;
  } else {
    skills = ranked;
  }

  // 当前分数与排名
  const boards = ['rising', 'popular', 'top'];
  for (const skill of skills) {
    skill.scores = {
      rising: Math.max(0, skill.starsToday || 0),
      popular: Math.max(0, skill.stars7d || 0) + skill.stars * 0.02,
      top: skill.stars
    };
  }
  const currentRanks = {};
  for (const board of boards) {
    const ordered = [...skills].sort((a, b) => b.scores[board] - a.scores[board] || b.stars - a.stars || a.name.localeCompare(b.name));
    ordered.forEach((skill, index) => {
      currentRanks[skill.id] = currentRanks[skill.id] || {};
      currentRanks[skill.id][board] = index + 1;
    });
  }

  // 前一日排名（用于计算名次变化）
  const previousRanks = {};
  if (previousDate) {
    const prevStars = history.days[previousDate] || {};
    const prevPrevStars = previousPreviousDate ? history.days[previousPreviousDate] || {} : {};
    const prevSevenStars = previousSevenDate ? history.days[previousSevenDate] || {} : {};
    const prevScores = [];
    for (const [id, rawStars] of Object.entries(prevStars)) {
      const stars = Number(rawStars);
      if (!Number.isFinite(stars)) continue;
      const before = Number(prevPrevStars[id]);
      const week = Number(prevSevenStars[id]);
      prevScores.push({
        id,
        rising: Number.isFinite(before) ? Math.max(0, stars - before) : 0,
        popular: (Number.isFinite(week) ? Math.max(0, stars - week) : 0) + stars * 0.02,
        top: stars
      });
    }
    for (const board of boards) {
      if (board === 'rising' && !previousPreviousDate) continue;
      if (board === 'popular' && !previousSevenDate) continue;
      prevScores
        .sort((a, b) => b[board] - a[board])
        .forEach((entry, index) => {
          previousRanks[entry.id] = previousRanks[entry.id] || {};
          previousRanks[entry.id][board] = index + 1;
        });
    }
  }

  for (const skill of skills) {
    const deltas = {};
    for (const board of boards) {
      const before = previousRanks[skill.id]?.[board];
      const now = currentRanks[skill.id]?.[board];
      if (!before || !now || skill.isNew) {
        deltas[board] = skill.rankDelta?.[board] ?? null;
      } else {
        deltas[board] = before - now;
      }
    }
    skill.rankDelta = deltas;
  }

  // 星标总榜 rank
  [...skills]
    .sort((a, b) => b.stars - a.stars)
    .forEach((skill, index) => {
      skill.rank = index + 1;
    });

  skills.sort((a, b) => b.stars - a.stars);

  const output = {
    version: 1,
    generatedAt: new Date().toISOString(),
    date: TODAY,
    estimated: !previousDate,
    source: `GitHub Search API · ${discovered.size} discovered · ${enriched} translated`,
    total: skills.length,
    categories: CATEGORIES.map(({ id, name, en, color }) => ({ id, name, en, color })),
    skills
  };

  // 历史快照
  history.days[TODAY] = Object.fromEntries(skills.map((skill) => [skill.id, skill.stars]));
  history.updatedAt = new Date().toISOString();
  history.version = 1;
  const cutoff = dateMinus(TODAY, HISTORY_DAYS);
  for (const date of Object.keys(history.days)) {
    if (date < cutoff) delete history.days[date];
  }

  const topRisers = [...skills]
    .sort((a, b) => (b.starsToday || 0) - (a.starsToday || 0))
    .slice(0, 5);
  log(`total=${skills.length} · translated=${enriched} · history days=${Object.keys(history.days).length}`);
  log(`top risers: ${topRisers.map((skill) => `${skill.name} +${skill.starsToday ?? 0}`).join(', ')}`);

  if (DRY_RUN) {
    log('dry run: no files written');
    return;
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(skillsJsonPath, `${JSON.stringify(output, null, 2)}\n`);
  fs.writeFileSync(
    skillsJsPath,
    `/* 由 scripts/sync.mjs 生成于 ${output.generatedAt}。请勿手动编辑。 */\nwindow.SKILL_RADAR_DATA = ${JSON.stringify(output, null, 2)};\n`
  );
  fs.writeFileSync(historyPath, `${JSON.stringify(history, null, 2)}\n`);
  log(`wrote data/skills.js (${skills.length} skills), data/skills.json, data/history.json`);
}

main().catch((error) => {
  console.error('[sync] failed:', error);
  process.exitCode = 1;
});
