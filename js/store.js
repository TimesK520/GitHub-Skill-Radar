import { DEFAULT_SETTINGS, FAVORITE_STATUS_MAP, STORAGE_KEY } from './config.js?v=20261127q';

const listeners = new Set();

function defaults() {
  return {
    version: 1,
    favorites: {},
    installs: {},
    blacklist: { repos: [], owners: [], keywords: [] },
    overrides: { categories: [], skills: {} },
    settings: { ...DEFAULT_SETTINGS },
    llm: {
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      model: 'gpt-4.1-mini'
    },
    github: { token: '' },
    snapshots: {},
    lastStarSync: null
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanObject(value) {
  if (!isPlainObject(value)) return {};
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = v;
  }
  return out;
}

function normalizeRepo(value) {
  return String(value || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
}

function favoriteMatchesRule(fav, type, value) {
  const repo = normalizeRepo(fav.repo || fav.id || '');
  if (!repo) return false;
  const owner = repo.split('/')[0].toLowerCase();
  const name = String(fav.name || '').toLowerCase();
  const description = String(fav.descriptionZh || '').toLowerCase();

  if (type === 'repos') {
    const pattern = normalizeRepo(value);
    if (!pattern) return false;
    if (pattern.endsWith('/*')) return owner === pattern.slice(0, -2).toLowerCase();
    return repo.toLowerCase() === pattern.toLowerCase();
  }
  if (type === 'owners') {
    return owner === String(value || '').replace(/^@/, '').toLowerCase();
  }
  if (type === 'keywords') {
    return [repo, name, description].join(' ').toLowerCase().includes(String(value || '').toLowerCase());
  }
  return false;
}

function mergeState(raw) {
  const base = defaults();
  if (!isPlainObject(raw)) return base;
  const merged = {
    ...base,
    ...raw,
    favorites: cleanObject(raw.favorites),
    installs: cleanObject(raw.installs),
    blacklist: {
      repos: Array.isArray(raw.blacklist?.repos) ? raw.blacklist.repos.filter(Boolean) : [],
      owners: Array.isArray(raw.blacklist?.owners) ? raw.blacklist.owners.filter(Boolean) : [],
      keywords: Array.isArray(raw.blacklist?.keywords) ? raw.blacklist.keywords.filter(Boolean) : []
    },
    overrides: {
      categories: Array.isArray(raw.overrides?.categories) ? raw.overrides.categories.filter(Boolean) : [],
      skills: cleanObject(raw.overrides?.skills)
    },
    settings: { ...base.settings, ...(isPlainObject(raw.settings) ? raw.settings : {}) },
    llm: { ...base.llm, ...(isPlainObject(raw.llm) ? raw.llm : {}) },
    github: { ...base.github, ...(isPlainObject(raw.github) ? raw.github : {}) },
    snapshots: cleanObject(raw.snapshots),
    lastStarSync: typeof raw.lastStarSync === 'string' ? raw.lastStarSync : null
  };
  // 老用户默认仍停在「飙升榜」时，一次性切到新的「今日新发现」；手动切换过则保留选择。
  if (merged.settings.board === 'rising' && !merged.settings.boardTouched) {
    merged.settings.board = 'discover';
  }
  // 清理收藏项：旧的“已弃用”迁移到黑名单；与黑名单冲突的收藏自动移除
  for (const [id, fav] of Object.entries(merged.favorites)) {
    if (!isPlainObject(fav)) {
      delete merged.favorites[id];
      continue;
    }
    const repo = normalizeRepo(fav.repo || id);
    if (fav.status === 'dropped') {
      if (repo) {
        const exists = merged.blacklist.repos.some((value) => normalizeRepo(value).toLowerCase() === repo.toLowerCase());
        if (!exists) merged.blacklist.repos.push(repo);
      }
      delete merged.favorites[id];
      continue;
    }
    const blocked = ['repos', 'owners', 'keywords'].some((type) =>
      merged.blacklist[type].some((value) => favoriteMatchesRule({ ...fav, repo }, type, value))
    );
    if (blocked) {
      delete merged.favorites[id];
      continue;
    }
    merged.favorites[id] = {
      id,
      repo: fav.repo || id,
      name: fav.name || id.split('/')[1] || id,
      url: fav.url || `https://github.com/${fav.repo || id}`,
      descriptionZh: fav.descriptionZh || '',
      stars: Number(fav.stars) || 0,
      category: fav.category || 'other',
      platform: fav.platform || 'universal',
      install: fav.install || '',
      installKind: fav.installKind || 'skill',
      addedAt: fav.addedAt || new Date().toISOString(),
      status: FAVORITE_STATUS_MAP[fav.status] ? fav.status : 'todo',
      note: typeof fav.note === 'string' ? fav.note.slice(0, 2000) : ''
    };
  }
  // 清理安装计数
  for (const [id, value] of Object.entries(merged.installs)) {
    const count = typeof value === 'number' ? value : Number(value?.count) || 0;
    if (count <= 0) delete merged.installs[id];
    else merged.installs[id] = { count, lastAt: value?.lastAt || null };
  }
  return merged;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults();
    return mergeState(JSON.parse(raw));
  } catch (error) {
    console.warn('[skill-radar] 读取本地设置失败', error);
    return defaults();
  }
}

let state = load();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('[skill-radar] 保存本地设置失败（可能是存储空间不足）', error);
  }
}

function emit(meta = {}) {
  for (const fn of listeners) {
    try {
      fn(state, meta);
    } catch (error) {
      console.error('[skill-radar] listener error', error);
    }
  }
}

function commit(mutator, meta = {}) {
  if (typeof mutator === 'function') mutator(state);
  persist();
  emit(meta);
}

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* ----------------------------- 收藏 ----------------------------- */

export function isFavorite(id) {
  return Boolean(state.favorites[id]);
}

export function getFavorite(id) {
  return state.favorites[id] || null;
}

export function toggleFavorite(skill) {
  const id = skill.id;
  if (state.favorites[id]) {
    delete state.favorites[id];
    commit({}, { type: 'favorite', id, favorited: false });
    return { favorited: false, total: Object.keys(state.favorites).length };
  }
  state.favorites[id] = {
    id,
    repo: skill.repo,
    name: skill.name,
    url: skill.url,
    descriptionZh: skill.descriptionZh || skill.description || '',
    stars: skill.stars,
    category: skill.category,
    platform: skill.platform,
    install: skill.install || '',
    installKind: skill.installKind || 'skill',
    addedAt: new Date().toISOString(),
    status: 'todo',
    note: ''
  };
  persist();
  emit({ type: 'favorite', id, favorited: true });
  return { favorited: true, total: Object.keys(state.favorites).length };
}

export function setFavoriteStatus(id, status) {
  const fav = state.favorites[id];
  if (!fav || !FAVORITE_STATUS_MAP[status]) return;
  fav.status = status;
  commit({}, { type: 'favorite-status', id, status });
}

export function setFavoriteNote(id, note, { silent = true } = {}) {
  const fav = state.favorites[id];
  if (!fav) return;
  fav.note = String(note || '').slice(0, 2000);
  if (silent) {
    persist();
  } else {
    commit({}, { type: 'favorite-note', id });
  }
}

export function removeFavorite(id, { silent = false } = {}) {
  if (!state.favorites[id]) return;
  delete state.favorites[id];
  if (silent) {
    persist();
  } else {
    commit({}, { type: 'favorite', id, favorited: false });
  }
}

export function importFavorites(payload) {
  const list = Array.isArray(payload) ? payload : payload?.favorites;
  if (!Array.isArray(list)) throw new Error('收藏文件格式不正确：缺少 favorites 数组');
  let added = 0;
  for (const item of list) {
    if (!isPlainObject(item)) continue;
    const repo = String(item.repo || item.id || '').trim();
    if (!repo || !repo.includes('/')) continue;
    if (item.status === 'dropped') {
      const normalized = normalizeRepo(repo);
      if (normalized && !state.blacklist.repos.some((value) => normalizeRepo(value).toLowerCase() === normalized.toLowerCase())) {
        state.blacklist.repos.push(normalized);
      }
      continue;
    }
    if (state.favorites[repo]) continue;
    const blocked = ['repos', 'owners', 'keywords'].some((type) =>
      state.blacklist[type].some((value) => favoriteMatchesRule({ repo, name: item.name, descriptionZh: item.descriptionZh }, type, value))
    );
    if (blocked) continue;
    state.favorites[repo] = {
      id: repo,
      repo,
      name: item.name || repo.split('/')[1],
      url: item.url || `https://github.com/${repo}`,
      descriptionZh: item.descriptionZh || '',
      stars: Number(item.stars) || 0,
      category: item.category || 'other',
      platform: item.platform || 'universal',
      install: item.install || '',
      installKind: item.installKind || 'skill',
      addedAt: item.addedAt || new Date().toISOString(),
      status: FAVORITE_STATUS_MAP[item.status] ? item.status : 'todo',
      note: typeof item.note === 'string' ? item.note.slice(0, 2000) : ''
    };
    added += 1;
  }
  commit({}, { type: 'favorites-import' });
  return added;
}

export function exportFavorites() {
  return {
    app: 'GitHub Skill Radar',
    version: 1,
    exportedAt: new Date().toISOString(),
    count: Object.keys(state.favorites).length,
    favorites: Object.values(state.favorites)
  };
}

/* ----------------------------- 安装计数 ----------------------------- */

export function recordInstall(id) {
  const current = state.installs[id] || { count: 0, lastAt: null };
  state.installs[id] = { count: current.count + 1, lastAt: new Date().toISOString() };
  persist();
  emit({ type: 'install', id, silent: true });
  return state.installs[id].count;
}

export function getInstallCount(id) {
  return state.installs[id]?.count || 0;
}

/* ----------------------------- 黑名单 ----------------------------- */

export function addBlacklist(type, value) {
  const raw = String(value || '').trim();
  if (!raw) throw new Error('请输入要屏蔽的内容');
  if (!['repos', 'owners', 'keywords'].includes(type)) throw new Error('未知的黑名单类型');
  let normalized = raw;
  if (type === 'repos') normalized = normalizeRepo(raw);
  if (type === 'owners') normalized = raw.replace(/^@/, '').toLowerCase();
  if (type === 'keywords') normalized = raw.toLowerCase();
  const list = state.blacklist[type];
  if (!list.some((value) => String(value).toLowerCase() === normalized.toLowerCase())) list.push(normalized);

  // 黑名单项目不再保留在收藏夹，避免同一项目同时出现在两个页面
  for (const [id, fav] of Object.entries(state.favorites)) {
    if (favoriteMatchesRule(fav, type, normalized)) delete state.favorites[id];
  }

  commit({}, { type: 'blacklist' });
  return normalized;
}

export function removeBlacklist(type, value) {
  if (!state.blacklist[type]) return;
  const target = type === 'repos'
    ? normalizeRepo(value).toLowerCase()
    : String(value || '').replace(/^@/, '').toLowerCase();
  state.blacklist[type] = state.blacklist[type].filter((v) => {
    const normalized = type === 'repos'
      ? normalizeRepo(v).toLowerCase()
      : String(v || '').replace(/^@/, '').toLowerCase();
    return normalized !== target;
  });
  commit({}, { type: 'blacklist' });
}

/* ----------------------------- 覆盖项 / 分类 ----------------------------- */

const OVERRIDE_KEYS = [
  'descriptionZh',
  'reasonZh',
  'category',
  'platform',
  'stars',
  'starsToday',
  'stars7d',
  'trend',
  'forks',
  'updatedAt',
  'estimated',
  'install',
  'installKind',
  'official',
  'isNew',
  'rankDelta'
];

export function setSkillOverride(id, patch, { silent = false } = {}) {
  if (!id || !isPlainObject(patch)) return;
  const clean = {};
  for (const key of OVERRIDE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) clean[key] = patch[key];
  }
  if (!Object.keys(clean).length) return;
  state.overrides.skills[id] = { ...(state.overrides.skills[id] || {}), ...clean };
  if (silent) {
    persist();
    emit({ type: 'override', id, silent: true });
  } else {
    commit({}, { type: 'override', id });
  }
}

export function clearSkillOverride(id) {
  if (!state.overrides.skills[id]) return;
  delete state.overrides.skills[id];
  commit({}, { type: 'override', id });
}

export function addCustomCategory({ id, name, color }) {
  const cleanId = String(id || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(cleanId)) {
    throw new Error('分类 ID 只能包含小写字母、数字和连字符，长度 2–31');
  }
  if (!cleanName || cleanName.length > 20) throw new Error('分类名称需为 1–20 个字符');
  if (state.overrides.categories.some((c) => c.id === cleanId)) throw new Error('分类 ID 已存在');
  state.overrides.categories.push({
    id: cleanId,
    name: cleanName,
    en: cleanName,
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : '#94a3b8'
  });
  commit({}, { type: 'categories' });
}

export function removeCustomCategory(id) {
  state.overrides.categories = state.overrides.categories.filter((c) => c.id !== id);
  commit({}, { type: 'categories' });
}

/* ----------------------------- 设置 ----------------------------- */

export function setSettings(patch, { silent = false } = {}) {
  if (!isPlainObject(patch)) return;
  state.settings = { ...state.settings, ...patch };
  if ('board' in patch) state.settings.boardTouched = true;
  if (silent) persist();
  else commit({}, { type: 'settings' });
}

export function setLlm(patch) {
  if (!isPlainObject(patch)) return;
  state.llm = { ...state.llm, ...patch };
  persist();
  emit({ type: 'llm' });
}

export function setGithub(patch) {
  if (!isPlainObject(patch)) return;
  state.github = { ...state.github, ...patch };
  persist();
  emit({ type: 'github' });
}

/* ----------------------------- 星标快照 ----------------------------- */

function dayString(date) {
  return date.toISOString().slice(0, 10);
}

function shiftDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return dayString(d);
}

export function saveStarSnapshot(date, map) {
  if (!isPlainObject(map)) return { updated: 0, previousDate: null };
  state.snapshots[date] = map;

  const dates = Object.keys(state.snapshots).sort();
  while (dates.length > 30) {
    const oldest = dates.shift();
    delete state.snapshots[oldest];
  }
  const currentIndex = dates.indexOf(date);
  const previousDate = currentIndex > 0 ? dates[currentIndex - 1] : null;
  const target7 = shiftDays(date, -7);
  const past7 = dates.filter((d) => d <= target7);
  const base7Date = past7.length ? past7[past7.length - 1] : null;

  let updated = 0;
  for (const [id, value] of Object.entries(map)) {
    if (!value || typeof value.stars !== 'number') continue;
    const patch = {
      stars: value.stars,
      forks: Number(value.forks) || 0,
      updatedAt: value.updatedAt || '',
      estimated: false
    };
    if (previousDate && state.snapshots[previousDate]?.[id]) {
      const prev = state.snapshots[previousDate][id];
      patch.starsToday = value.stars - prev.stars;
    }
    if (base7Date && state.snapshots[base7Date]?.[id]) {
      patch.stars7d = value.stars - state.snapshots[base7Date][id].stars;
    }
    const trendDates = dates.slice(-8);
    const trend = trendDates
      .map((d) => state.snapshots[d]?.[id]?.stars)
      .filter((v) => typeof v === 'number');
    if (trend.length >= 2) patch.trend = trend;
    state.overrides.skills[id] = { ...(state.overrides.skills[id] || {}), ...patch };
    updated += 1;
  }

  state.lastStarSync = new Date().toISOString();
  commit({}, { type: 'snapshot', updated, previousDate });
  return { updated, previousDate, base7Date };
}

/* ----------------------------- 导入导出 ----------------------------- */

function stripRuntime(patch) {
  const copy = { ...patch };
  for (const key of ['stars', 'starsToday', 'stars7d', 'trend', 'forks', 'updatedAt', 'estimated', 'rankDelta']) {
    delete copy[key];
  }
  return copy;
}

export function exportOverrides(fileOverrides = {}, { includeRuntime = false } = {}) {
  const file = isPlainObject(fileOverrides) ? fileOverrides : {};
  const categories = new Map();
  for (const c of file.categories || []) if (c?.id) categories.set(c.id, c);
  for (const c of state.overrides.categories || []) if (c?.id) categories.set(c.id, c);

  const skills = {};
  for (const [id, patch] of Object.entries(file.skills || {})) {
    skills[id] = includeRuntime ? { ...patch } : stripRuntime(patch);
  }
  for (const [id, patch] of Object.entries(state.overrides.skills || {})) {
    skills[id] = { ...(skills[id] || {}), ...(includeRuntime ? patch : stripRuntime(patch)) };
  }

  const blacklist = {
    repos: Array.from(new Set([...(file.blacklist?.repos || []), ...(state.blacklist.repos || [])])),
    owners: Array.from(new Set([...(file.blacklist?.owners || []), ...(state.blacklist.owners || [])])),
    keywords: Array.from(new Set([...(file.blacklist?.keywords || []), ...(state.blacklist.keywords || [])]))
  };

  // keep：收藏过的仓库。同步脚本会优先保留它们，不会因为 240 条上限被裁掉。
  const keep = Array.from(new Set([
    ...(Array.isArray(file.keep) ? file.keep : []),
    ...Object.values(state.favorites || {})
      .map((fav) => normalizeRepo(fav?.repo || fav?.id || ''))
      .filter(Boolean)
  ]));

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    categories: Array.from(categories.values()),
    skills,
    blacklist,
    keep
  };
}

export function exportOverridesJs(fileOverrides = {}) {
  const data = exportOverrides(fileOverrides);
  return `/* 由 GitHub Skill Radar 管理后台导出。提交到仓库即可让所有访问者看到这些校正。 */\nwindow.SKILL_RADAR_OVERRIDES = ${JSON.stringify(data, null, 2)};\n`;
}

export function exportState() {
  return {
    app: 'GitHub Skill Radar',
    version: 1,
    exportedAt: new Date().toISOString(),
    state
  };
}

export function importState(payload) {
  const raw = isPlainObject(payload?.state) ? payload.state : payload;
  if (!isPlainObject(raw)) throw new Error('备份文件格式不正确');
  state = mergeState(raw);
  persist();
  emit({ type: 'state-import' });
}

export function resetState() {
  state = defaults();
  persist();
  emit({ type: 'reset' });
}

export function getStorageBytes() {
  try {
    return new Blob([JSON.stringify(state)]).size;
  } catch {
    return JSON.stringify(state).length;
  }
}
