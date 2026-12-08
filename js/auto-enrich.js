import { enrichSkill } from './llm.js?v=20261127q';
import { getState, setSkillOverride } from './store.js?v=20261127q';
import { toast } from './ui.js?v=20261127q';

// 配置好大模型后，打开榜单就在后台补齐缺失的中文简介与上榜理由。
// 结果写入本机覆盖项，和手动「开始补全」完全一致，可随 overrides.js 一起发布。
const CONCURRENCY = 2;
const MAX_FAILURE_STREAK = 4;
const STOP_PATTERN = /鉴权|余额|权限|接口不存在|过于频繁|无法连接|超时|网络|failed to fetch/i;

const queue = [];
const queued = new Set();
const attempted = new Set();
const stats = { done: 0, failed: 0, total: 0 };

let active = 0;
let suppressed = false;
let halted = false;
let failureStreak = 0;
let notified = false;
let onUpdate = null;
let onStatus = null;

export function needsTranslation(skill) {
  if (!skill) return false;
  return !skill.descriptionZh
    || skill.descriptionZh === skill.description
    || skill.descriptionZh.includes('待翻译')
    || !skill.reasonZh
    || skill.reasonZh.includes('等待中文');
}

export function llmReady() {
  const llm = getState().llm || {};
  return Boolean(String(llm.baseUrl || '').trim() && String(llm.model || '').trim());
}

export function autoTranslateEnabled() {
  return getState().settings.autoTranslate !== false && llmReady();
}

export function suppressAutoEnrich({ clear = false } = {}) {
  suppressed = true;
  if (clear) {
    queue.length = 0;
    queued.clear();
  }
  emitStatus();
}

export function releaseAutoEnrich() {
  suppressed = false;
  failureStreak = 0;
  pump();
}

function emitStatus(running) {
  onStatus?.({
    ...stats,
    remaining: queue.length + active,
    running: running === undefined ? active > 0 || queue.length > 0 : Boolean(running),
    halted
  });
}

export function scheduleAutoEnrich(skills, options = {}) {
  if (options.onUpdate) onUpdate = options.onUpdate;
  if (options.onStatus) onStatus = options.onStatus;

  if (suppressed || halted || !autoTranslateEnabled()) {
    emitStatus(false);
    return;
  }

  let added = 0;
  for (const skill of skills || []) {
    if (!skill?.id || queued.has(skill.id) || attempted.has(skill.id)) continue;
    if (!needsTranslation(skill)) continue;
    queued.add(skill.id);
    queue.push(skill);
    added += 1;
  }
  if (added) stats.total += added;
  emitStatus();
  pump();
}

function pump() {
  if (suppressed || halted || !autoTranslateEnabled()) {
    if (!autoTranslateEnabled() && queue.length) {
      queue.length = 0;
      queued.clear();
    }
    emitStatus(false);
    return;
  }

  while (active < CONCURRENCY && queue.length) {
    const skill = queue.shift();
    active += 1;
    runJob(skill)
      .catch(() => {})
      .finally(() => {
        active -= 1;
        queued.delete(skill.id);
        emitStatus();
        pump();
      });
  }
  emitStatus();
}

async function runJob(skill) {
  attempted.add(skill.id);
  try {
    const config = { ...getState().llm };
    const result = await enrichSkill(config, skill);
    setSkillOverride(skill.id, {
      descriptionZh: result.descriptionZh,
      reasonZh: result.reasonZh,
      category: result.category,
      platform: result.platform
    }, { silent: true });
    stats.done += 1;
    failureStreak = 0;
    onUpdate?.(skill.id, result);
  } catch (error) {
    stats.failed += 1;
    failureStreak += 1;
    const message = String(error?.message || error || '');
    if (STOP_PATTERN.test(message) || failureStreak >= MAX_FAILURE_STREAK) {
      halted = true;
      notifyStopped(message);
    } else {
      console.warn('[skill-radar] 自动翻译跳过', skill.repo, message);
    }
  }
}

function notifyStopped(message) {
  if (notified) return;
  notified = true;
  toast('自动翻译已暂停', 'error', `${message}（可在管理后台检查大模型配置）`);
}
