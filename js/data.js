import { CATEGORIES, PLATFORMS, buildAgentInstallPrompt, categoryName } from './taxonomy.js?v=20261127q';
import { getState } from './store.js?v=20261127q';

function baseData() {
  return window.SKILL_RADAR_DATA || {
    version: 0,
    generatedAt: null,
    date: '',
    estimated: false,
    total: 0,
    categories: [],
    skills: []
  };
}

export function hasData() {
  return Array.isArray(window.SKILL_RADAR_DATA?.skills) && window.SKILL_RADAR_DATA.skills.length > 0;
}

export function getFileOverrides() {
  return window.SKILL_RADAR_OVERRIDES && typeof window.SKILL_RADAR_OVERRIDES === 'object'
    ? window.SKILL_RADAR_OVERRIDES
    : {};
}

export function getCategories() {
  const file = getFileOverrides();
  const state = getState();
  const map = new Map(CATEGORIES.map((c) => [c.id, { ...c }]));
  for (const custom of [...(file.categories || []), ...(state.overrides.categories || [])]) {
    if (!custom?.id) continue;
    map.set(custom.id, { ...(map.get(custom.id) || {}), ...custom });
  }
  return Array.from(map.values());
}

export function getCategoryMap() {
  return Object.fromEntries(getCategories().map((c) => [c.id, c]));
}

const STAR_PATCH_KEYS = new Set(['stars', 'forks', 'starsToday', 'stars7d', 'trend', 'estimated', 'updatedAt']);

function mergeSkill(skill, categoryMap) {
  const state = getState();
  const file = getFileOverrides();
  const filePatch = file.skills?.[skill.id] || {};
  const localPatch = state.overrides.skills?.[skill.id] || {};
  // 数据文件比本机星标快照新时（例如刚跑完同步），忽略旧的星标字段，
  // 只保留本机补全的中文简介等文本覆盖，避免旧排名盖住新数据。
  const dataAt = Date.parse(baseData().generatedAt) || 0;
  const starAt = Date.parse(state.lastStarSync) || 0;
  const staleStars = Boolean(starAt && dataAt && starAt < dataAt);
  const localSafe = staleStars
    ? Object.fromEntries(Object.entries(localPatch).filter(([key]) => !STAR_PATCH_KEYS.has(key)))
    : localPatch;
  const merged = { ...skill, ...filePatch, ...localSafe };

  if (!categoryMap[merged.category]) merged.category = 'other';
  if (!PLATFORMS[merged.platform]) merged.platform = 'universal';
  merged.stars = Number(merged.stars) || 0;
  merged.starsToday = merged.starsToday === null || merged.starsToday === undefined
    ? null
    : Number(merged.starsToday);
  merged.stars7d = Number(merged.stars7d) || 0;
  merged.descriptionZh = merged.descriptionZh || merged.description || '暂无中文简介';
  merged.reasonZh = merged.reasonZh || '等待中文编辑补全上榜理由。';
  merged.install = buildAgentInstallPrompt(merged);
  merged.installKind = 'agent';
  merged.categoryMeta = categoryMap[merged.category] || categoryMap.other;
  merged.platformMeta = PLATFORMS[merged.platform] || PLATFORMS.universal;
  merged.searchText = [
    merged.repo,
    merged.name,
    merged.owner,
    merged.description,
    merged.descriptionZh,
    merged.reasonZh,
    merged.categoryMeta?.name,
    merged.platformMeta?.name,
    ...(merged.topics || [])
  ].join(' ').toLowerCase();
  return merged;
}

function getBlacklist() {
  const state = getState();
  const file = getFileOverrides();
  const uniq = (arr) => Array.from(new Set((arr || []).map((v) => String(v).trim()).filter(Boolean)));
  return {
    repos: uniq([...(file.blacklist?.repos || []), ...state.blacklist.repos]).map((v) => v.toLowerCase().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '')),
    owners: uniq([...(file.blacklist?.owners || []), ...state.blacklist.owners]).map((v) => v.toLowerCase().replace(/^@/, '')),
    keywords: uniq([...(file.blacklist?.keywords || []), ...state.blacklist.keywords]).map((v) => v.toLowerCase())
  };
}

export function getBlacklistSummary() {
  return getBlacklist();
}

// 黑名单页使用：把规则展开成可操作的列表项，并附带当前受影响的技能。
export function getBlacklistItems() {
  const blacklist = getBlacklist();
  const all = getAllSkills();
  const items = [];
  const types = ['repos', 'owners', 'keywords'];

  for (const type of types) {
    for (const value of blacklist[type]) {
      const affected = all.filter((skill) => {
        const repo = String(skill.repo || '').toLowerCase();
        const owner = String(skill.owner || repo.split('/')[0]).toLowerCase();
        if (type === 'repos') {
          const pattern = String(value || '').toLowerCase();
          if (!pattern) return false;
          if (pattern.endsWith('/*')) return owner === pattern.slice(0, -2);
          return repo === pattern;
        }
        if (type === 'owners') {
          return owner === String(value || '').replace(/^@/, '').toLowerCase();
        }
        if (type === 'keywords') {
          return String(skill.searchText || '').toLowerCase().includes(String(value || '').toLowerCase());
        }
        return false;
      });
      items.push({
        type,
        value,
        affected,
        skill: affected[0] || null
      });
    }
  }

  return items;
}

function isBlacklisted(skill, blacklist) {
  const repo = String(skill.repo || '').toLowerCase();
  const owner = String(skill.owner || '').toLowerCase();
  for (const pattern of blacklist.repos) {
    if (pattern.endsWith('/*')) {
      if (owner === pattern.slice(0, -2)) return true;
    } else if (repo === pattern) {
      return true;
    }
  }
  if (blacklist.owners.includes(owner)) return true;
  return blacklist.keywords.some((keyword) => String(skill.searchText || '').includes(keyword));
}

export function getVisibleSkills() {
  const categoryMap = getCategoryMap();
  const blacklist = getBlacklist();
  return baseData()
    .skills.map((skill) => mergeSkill(skill, categoryMap))
    .filter((skill) => !isBlacklisted(skill, blacklist));
}

export function getAllSkills() {
  const categoryMap = getCategoryMap();
  return baseData().skills.map((skill) => mergeSkill(skill, categoryMap));
}

// 榜单只展示未收藏、未黑名单的项目；收藏和黑名单各自有独立页面。
export function getBoardSkills() {
  const state = getState();
  return getVisibleSkills().filter((skill) => !state.favorites[skill.id]);
}

function scoreFor(skill, board) {
  if (board === 'discover') return discoverScore(skill);
  if (board === 'rising') return Math.max(0, skill.starsToday || 0);
  if (board === 'popular') return (skill.stars7d || 0) + skill.stars * 0.02;
  return skill.stars;
}

/* --------------------------- 今日新发现排序 --------------------------- */

const DAY_MS = 86400000;

function daysSince(dateStr, now = Date.now()) {
  if (!dateStr) return Infinity;
  const time = new Date(dateStr).getTime();
  if (!Number.isFinite(time)) return Infinity;
  return Math.max(0, Math.floor((now - time) / DAY_MS));
}

function hashString(value) {
  let hash = 2166136261;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// 新鲜度：优先用雷达首次发现时间，种子数据没有 firstSeen 时退回仓库创建时间。
function freshnessOf(skill) {
  const age = daysSince(skill.firstSeen || skill.createdAt);
  if (age <= 3) return 45;
  if (age <= 7) return 30;
  if (age <= 30) return 15;
  return 0;
}

// 推荐分：更看重“相对增长速度”，让小项目涨 50 星也能排在大项目涨 500 星前面。
function discoverScore(skill) {
  const today = Math.max(0, skill.starsToday || 0);
  const base = Math.max(1, skill.stars - today);
  const growthRate = Math.min(0.5, today / base);
  const volume = Math.log10(today + 1) * 12;
  const quality = Math.log10(skill.stars + 10) * 8;
  const jitter = (hashString(`${skill.id}:${todaySeed()}`) % 1000) / 1000 * 18;
  return growthRate * 1500 + volume + quality + freshnessOf(skill) + (skill.isNew ? 20 : 0) + jitter;
}

// 用本机日期做种子：同一天刷新顺序稳定，跨天自动微调，保证每天都有新面孔。
function todaySeed() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function discoverRank(skill) {
  return hashString(`${skill.id}:${todaySeed()}`);
}

function growthLabel(skill) {
  const today = Math.max(0, skill.starsToday || 0);
  const base = Math.max(1, skill.stars - today);
  if (!today) return { cls: 'flat', text: '今日 待观察' };
  const pct = (today / base) * 100;
  if (pct >= 1) return { cls: 'up', text: `今日 +${pct.toFixed(1)}%` };
  if (pct >= 0.1) return { cls: 'up', text: `今日 +${pct.toFixed(2)}%` };
  return { cls: 'flat', text: `今日 +${today}` };
}

export function getBoardData(board = 'discover', filters = {}) {
  const visible = getBoardSkills();
  const categoryCounts = {};
  const platformCounts = {};
  for (const skill of visible) {
    categoryCounts[skill.category] = (categoryCounts[skill.category] || 0) + 1;
    platformCounts[skill.platform] = (platformCounts[skill.platform] || 0) + 1;
  }

  const scored = board === 'discover'
    ? visible
      .map((skill) => ({ ...skill, score: discoverScore(skill) }))
      .sort((a, b) => b.score - a.score || discoverRank(a) - discoverRank(b) || b.stars - a.stars)
    : visible
      .map((skill) => ({ ...skill, score: scoreFor(skill, board) }))
      .sort((a, b) => b.score - a.score || b.stars - a.stars || a.name.localeCompare(b.name));

  scored.forEach((skill, index) => {
    skill.boardRank = index + 1;
    if (board === 'discover') {
      const growth = growthLabel(skill);
      skill.boardDelta = null;
      skill.boardDeltaText = growth.text;
      skill.boardDeltaCls = growth.cls;
      return;
    }
    const delta = skill.rankDelta?.[board];
    skill.boardDelta = skill.isNew || delta === null || delta === undefined ? null : Number(delta);
  });

  const query = String(filters.query || '').trim().toLowerCase();
  const category = filters.category || 'all';
  const platform = filters.platform || 'all';
  const newOnly = Boolean(filters.newOnly);

  const filtered = scored.filter((skill) => {
    if (category !== 'all' && skill.category !== category) return false;
    if (platform !== 'all' && skill.platform !== platform) return false;
    if (newOnly && !skill.isNew) return false;
    if (query && !skill.searchText.includes(query)) return false;
    return true;
  });

  return {
    all: scored,
    filtered,
    categoryCounts,
    platformCounts,
    total: filtered.length
  };
}

export function getStats() {
  const visible = getVisibleSkills();
  const state = getState();
  const installs = Object.values(state.installs).reduce((sum, item) => sum + (Number(item?.count) || 0), 0);
  const topRiser = visible.reduce((best, skill) => {
    if (!best) return skill;
    return (skill.starsToday || 0) > (best.starsToday || 0) ? skill : best;
  }, null);
  const categories = new Set(visible.map((s) => s.category));
  return {
    total: visible.length,
    favorites: getFavoriteItems().length,
    pending: getBoardSkills().length,
    installs,
    categories: categories.size,
    newCount: visible.filter((s) => s.isNew).length,
    missingZh: visible.filter((s) => !s.descriptionZh || s.descriptionZh === s.description).length,
    topRiser,
    updatedAt: baseData().generatedAt,
    date: baseData().date,
    estimated: Boolean(baseData().estimated)
  };
}

export function getFavoriteItems(sort = 'recent') {
  const state = getState();
  const blacklist = getBlacklist();
  const categoryMap = getCategoryMap();
  const skillMap = new Map(getVisibleSkills().map((s) => [s.id, s]));
  const allMap = new Map(getAllSkills().map((s) => [s.id, s]));
  const items = Object.values(state.favorites)
    .map((fav) => {
      const current = skillMap.get(fav.id) || allMap.get(fav.id) || null;
      const repo = fav.repo || fav.id || '';
      const categoryMeta = categoryMap[fav.category] || categoryMap.other;
      const platformMeta = PLATFORMS[fav.platform] || PLATFORMS.universal;
      return {
        ...fav,
        current,
        missing: !current,
        skill: current || {
          ...fav,
          id: fav.id,
          repo,
          owner: repo.split('/')[0] || '',
          name: fav.name,
          url: fav.url,
          descriptionZh: fav.descriptionZh,
          stars: fav.stars,
          starsToday: null,
          category: fav.category,
          platform: fav.platform,
          categoryMeta,
          platformMeta,
          install: buildAgentInstallPrompt({ ...fav, repo, name: fav.name, url: fav.url }),
          installKind: 'agent',
          searchText: [repo, fav.name, fav.descriptionZh, categoryMeta?.name, platformMeta?.name]
            .join(' ')
            .toLowerCase()
        }
      };
    })
    .filter((item) => !isBlacklisted(item.skill, blacklist));
  if (sort === 'stars') items.sort((a, b) => (b.skill.stars || 0) - (a.skill.stars || 0));
  else if (sort === 'name') items.sort((a, b) => a.skill.name.localeCompare(b.skill.name));
  else items.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
  return items;
}

export function getSkillById(id) {
  return getAllSkills().find((s) => s.id === id) || null;
}

export function getDataMeta() {
  const data = baseData();
  return {
    version: data.version,
    generatedAt: data.generatedAt,
    date: data.date,
    estimated: data.estimated,
    source: data.source,
    total: data.total
  };
}

export function exportDataset() {
  const skills = getAllSkills()
    .map((skill) => {
      const { categoryMeta, platformMeta, searchText, boardRank, boardDelta, score, ...rest } = skill;
      return rest;
    })
    .sort((a, b) => b.stars - a.stars)
    .map((skill, index) => ({ ...skill, rank: index + 1 }));
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    date: new Date().toISOString().slice(0, 10),
    estimated: false,
    source: 'GitHub Skill Radar local export',
    total: skills.length,
    categories: getCategories().map(({ id, name, en, color }) => ({ id, name, en, color })),
    skills
  };
}

export function exportDatasetJs() {
  return `/* 由 GitHub Skill Radar 管理后台导出。替换 data/skills.js 并提交即可发布。 */\nwindow.SKILL_RADAR_DATA = ${JSON.stringify(exportDataset(), null, 2)};\n`;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${src}?t=${Date.now()}`;
    script.onload = () => {
      script.remove();
      resolve();
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(`加载失败：${src}`));
    };
    document.head.appendChild(script);
  });
}

export async function reloadDataFiles() {
  await loadScript('./data/skills.js');
  try {
    await loadScript('./data/overrides.js');
  } catch {
    // overrides.js 可选
  }
}

export { categoryName };
