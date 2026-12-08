import {
  BOARDS,
  FAVORITE_STATUS_MAP,
  LLM_PRESETS,
  PAGE_SIZES
} from './config.js?v=20261127q';
import {
  exportDatasetJs,
  getBlacklistItems,
  getBlacklistSummary,
  getCategories,
  getDataMeta,
  getFavoriteItems,
  getFileOverrides,
  getAllSkills,
  getSkillById,
  getStats,
  getVisibleSkills,
  reloadDataFiles
} from './data.js?v=20261127q';
import { refreshStars } from './github.js?v=20261127q';
import { releaseAutoEnrich, suppressAutoEnrich } from './auto-enrich.js?v=20261127q';
import { enrichSkills, testConnection } from './llm.js?v=20261127q';
import {
  addBlacklist,
  addCustomCategory,
  exportFavorites,
  exportOverridesJs,
  exportState,
  getState,
  importFavorites,
  importState,
  removeBlacklist,
  removeCustomCategory,
  removeFavorite,
  resetState,
  saveStarSnapshot,
  setGithub,
  setLlm,
  setSettings,
  setSkillOverride
} from './store.js?v=20261127q';
import { PLATFORMS } from './taxonomy.js?v=20261127q';
import {
  confirmDialog,
  copyText,
  download,
  escapeAttr,
  escapeHtml,
  fmt,
  formatBytes,
  formatDate,
  icon,
  readJsonFile,
  timeAgo,
  toast
} from './ui.js?v=20261127q';

const SECTIONS = [
  { id: 'overview', name: '概览', icon: 'grid', desc: '数据健康与快捷操作' },
  { id: 'data', name: '数据源', icon: 'database', desc: 'GitHub 星标、快照与数据文件' },
  { id: 'llm', name: '大模型', icon: 'cpu', desc: '翻译简介、生成上榜理由' },
  { id: 'favorites', name: '收藏管理', icon: 'bookmark', desc: '查看、导出与清理收藏' },
  { id: 'blacklist', name: '黑名单', icon: 'shield', desc: '屏蔽仓库、作者或关键词' },
  { id: 'categories', name: '分类管理', icon: 'layers', desc: '固定分类体系与人工校正' },
  { id: 'backup', name: '备份与恢复', icon: 'archive', desc: '本地设置、覆盖项与数据导出' },
  { id: 'deploy', name: '部署指南', icon: 'terminal', desc: '零数据库上线与每日自动同步' }
];

let isOpen = false;
let currentSection = 'overview';
let callbacks = { onRefresh: () => {}, onClose: () => {} };
let overlay = null;
let escHandler = null;
let llmState = {
  running: false,
  done: 0,
  total: 0,
  ok: 0,
  errors: [],
  current: ''
};
let enrichController = null;

export function isAdminOpen() {
  return isOpen;
}

export function openAdmin(initial = 'overview', options = {}) {
  callbacks = { ...callbacks, ...options };
  currentSection = initial;
  isOpen = true;
  mount();
  document.body.classList.add('admin-open');
  document.body.style.overflow = 'hidden';
  escHandler = (event) => {
    if (event.key === 'Escape') closeAdmin();
  };
  document.addEventListener('keydown', escHandler);
  renderContent();
  window.setTimeout(() => overlay?.querySelector('[data-admin-close]')?.focus(), 40);
}

export function closeAdmin() {
  if (!isOpen) return;
  enrichController?.abort();
  isOpen = false;
  if (escHandler) document.removeEventListener('keydown', escHandler);
  escHandler = null;
  overlay?.remove();
  overlay = null;
  document.body.classList.remove('admin-open');
  document.body.style.overflow = '';
  callbacks.onClose?.();
}

export function refreshAdmin() {
  if (isOpen) renderContent();
}

function mount() {
  overlay?.remove();
  overlay = document.createElement('div');
  overlay.className = 'admin-overlay';
  overlay.dataset.adminOverlay = 'true';
  overlay.innerHTML = `
    <div class="admin-panel" role="dialog" aria-modal="true" aria-label="GitHub Skill Radar 管理后台">
      <aside class="admin-side">
        <div class="admin-brand">
          <span class="brand-mark">${icon('radar', 20)}</span>
          <span><strong>GitHub Skill Radar</strong><small>CONTROL ROOM</small></span>
        </div>
        <nav class="admin-nav">
          ${SECTIONS.map((section) => `
            <button data-admin-section="${section.id}" class="${section.id === currentSection ? 'active' : ''}">
              ${icon(section.icon, 17)}<span>${section.name}</span>
            </button>
          `).join('')}
        </nav>
        <div class="admin-side-foot">
          ${icon('lock', 13)}
          <span>所有设置仅保存在本机浏览器，不会上传服务器。</span>
        </div>
      </aside>
      <div class="admin-main">
        <header class="admin-head">
          <div>
            <span class="admin-eyebrow">${icon('sliders', 13)} LOCAL ADMIN</span>
            <h2>管理后台</h2>
          </div>
          <div class="admin-head-actions">
            <a class="btn btn-ghost btn-sm" href="#/board/discover" data-admin-home>${icon('arrowRight', 15)} 返回站点</a>
            <button class="icon-btn admin-close" data-admin-close aria-label="关闭管理后台">${icon('close', 18)}</button>
          </div>
        </header>
        <div class="admin-content" id="adminContent"></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closeAdmin();
  });
  overlay.querySelectorAll('[data-admin-section]').forEach((button) => {
    button.addEventListener('click', () => {
      currentSection = button.dataset.adminSection;
      renderContent();
    });
  });
  overlay.querySelector('[data-admin-close]')?.addEventListener('click', closeAdmin);
  overlay.querySelector('[data-admin-home]')?.addEventListener('click', () => closeAdmin());
}

function setSectionNav() {
  overlay?.querySelectorAll('[data-admin-section]').forEach((button) => {
    button.classList.toggle('active', button.dataset.adminSection === currentSection);
  });
}

function renderContent() {
  if (!overlay) return;
  overlay.querySelector('.note-tooltip')?.remove();
  setSectionNav();
  const content = overlay.querySelector('#adminContent');
  if (!content) return;
  const section = SECTIONS.find((s) => s.id === currentSection) || SECTIONS[0];
  content.innerHTML = `<div class="admin-section-title"><div><span class="admin-eyebrow">${escapeHtml(section.desc)}</span><h3>${escapeHtml(section.name)}</h3></div></div>${sectionHtml()}`;
  content.scrollTop = 0;
  bindCommon(content);
  bindSection(content);
}

function sectionHtml() {
  if (currentSection === 'data') return dataHtml();
  if (currentSection === 'llm') return llmHtml();
  if (currentSection === 'favorites') return favoritesHtml();
  if (currentSection === 'blacklist') return blacklistHtml();
  if (currentSection === 'categories') return categoriesHtml();
  if (currentSection === 'backup') return backupHtml();
  if (currentSection === 'deploy') return deployHtml();
  return overviewHtml();
}

function secretField({ id, value, placeholder, label }) {
  return `
    <label class="field">
      <span>${escapeHtml(label)}</span>
      <div class="secret-row">
        <input id="${id}" type="password" value="${escapeAttr(value || '')}" placeholder="${escapeAttr(placeholder || '')}" autocomplete="off" spellcheck="false" />
        <button class="btn btn-ghost btn-sm" type="button" data-toggle-secret="${id}">${icon('eye', 14)} 显示</button>
      </div>
    </label>
  `;
}

function statBox(label, value, iconName, tone = '') {
  const display = typeof value === 'number' ? fmt(value) : value;
  return `<div class="admin-stat ${tone}"><span class="admin-stat-icon">${icon(iconName, 18)}</span><div><strong>${display}</strong><span>${escapeHtml(label)}</span></div></div>`;
}

/* ------------------------------- 概览 ------------------------------- */

function overviewHtml() {
  const stats = getStats();
  const meta = getDataMeta();
  const state = getState();
  const blacklist = getBlacklistSummary();
  const customCategories = state.overrides.categories.length;
  const hidden = getAllSkills().length - getVisibleSkills().length;
  const tokenReady = Boolean(state.github.token);
  const llmReady = Boolean(state.llm.apiKey || /localhost|127\.0\.0\.1/.test(state.llm.baseUrl));
  const overrideCount = Object.keys(state.overrides.skills).length;

  return `
    <div class="admin-stat-grid">
      ${statBox('收录技能', stats.total, 'database')}
      ${statBox('本地收藏', stats.favorites, 'bookmark', 'gold')}
      ${statBox('安装复制', stats.installs, 'download', 'mint')}
      ${statBox('分类数量', stats.categories, 'layers')}
    </div>

    <div class="admin-grid two">
      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('activity', 17)} 数据健康</h4><span class="admin-tag">${meta.estimated ? '首次快照' : '已校准'}</span></div>
        <ul class="health-list">
          <li><span>数据生成时间</span><strong>${formatDate(meta.generatedAt)} · ${timeAgo(meta.generatedAt)}</strong></li>
          <li><span>数据源</span><strong>${escapeHtml(meta.source || 'GitHub API')}</strong></li>
          <li><span>待翻译 / 待补全</span><strong class="${stats.missingZh ? 'warn-text' : ''}">${stats.missingZh} 个</strong></li>
          <li><span>待尝试（未收藏/未拉黑）</span><strong>${stats.pending} 个</strong></li>
          <li><span>本地覆盖项</span><strong>${overrideCount} 条</strong></li>
          <li><span>黑名单隐藏</span><strong>${hidden} 个${blacklist.repos.length + blacklist.owners.length + blacklist.keywords.length ? ` · ${blacklist.repos.length + blacklist.owners.length + blacklist.keywords.length} 条规则` : ''}</strong></li>
          <li><span>自定义分类</span><strong>${customCategories} 个</strong></li>
          <li><span>本地存储</span><strong>${formatBytes(getStorageBytesSafe())}</strong></li>
        </ul>
      </div>

      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('zap', 17)} 快捷操作</h4></div>
        <div class="quick-grid">
          <button class="quick-btn" data-quick="reload">${icon('refresh', 18)}<span>重新加载数据</span><small>读取最新 skills.js</small></button>
          <button class="quick-btn" data-quick="refresh-stars">${icon('star', 18)}<span>刷新星标</span><small>需要 GitHub Token</small></button>
          <button class="quick-btn" data-quick="llm">${icon('sparkles', 18)}<span>AI 补全中文</span><small>需要大模型 API</small></button>
          <button class="quick-btn" data-quick="export-data">${icon('download', 18)}<span>导出数据</span><small>生成 skills.js</small></button>
        </div>
        <div class="admin-callout ${tokenReady ? 'ok' : ''}">
          ${icon(tokenReady ? 'check' : 'info', 15)}
          <span>${tokenReady ? 'GitHub Token 已配置，可以在「数据源」中刷新星标。' : '尚未配置 GitHub Token；每日自动同步由 GitHub Actions 完成。'}</span>
        </div>
        <div class="admin-callout ${llmReady ? 'ok' : ''}">
          ${icon(llmReady ? 'check' : 'info', 15)}
          <span>${llmReady ? `大模型已配置：${escapeHtml(state.llm.model || '未命名模型')}` : '尚未配置大模型；可在「大模型」中接入 OpenAI / DeepSeek / MiniMax 等兼容接口。'}</span>
        </div>
      </div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('palette', 17)} 界面偏好</h4><span class="admin-tag">本机</span></div>
      <div class="form-grid four">
        <label class="field">
          <span>主题</span>
          <select id="prefTheme">
            <option value="dark" ${state.settings.theme === 'dark' ? 'selected' : ''}>深色</option>
            <option value="light" ${state.settings.theme === 'light' ? 'selected' : ''}>浅色</option>
          </select>
        </label>
        <label class="field">
          <span>默认榜单</span>
          <select id="prefBoard">
            ${BOARDS.map((board) => `<option value="${board.id}" ${state.settings.board === board.id ? 'selected' : ''}>${board.name}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span>每页数量</span>
          <select id="prefPageSize">
            ${PAGE_SIZES.map((size) => `<option value="${size.value}" ${String(state.settings.pageSize) === String(size.value) ? 'selected' : ''}>${size.label}</option>`).join('')}
          </select>
        </label>
        <label class="check-row align-end">
          <input type="checkbox" id="prefTrend" ${state.settings.showTrend ? 'checked' : ''} />
          <span>显示趋势入口</span>
        </label>
      </div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('command', 17)} 下一步</h4></div>
      <div class="step-list">
        <div class="step"><b>01</b><div><strong>先收藏几个技能</strong><p>回到榜单点星标，之后在「收藏」页记录测试状态和笔记。</p></div></div>
        <div class="step"><b>02</b><div><strong>配置大模型</strong><p>接入任意 OpenAI 兼容接口，批量把新收录项目的英文简介翻译成中文，并生成上榜理由。</p></div></div>
        <div class="step"><b>03</b><div><strong>每天自动更新</strong><p>把项目推到 GitHub，启用 Actions，sync.yml 会每天抓取新项目、计算星标增量并提交数据。</p></div></div>
      </div>
    </div>
  `;
}

function getStorageBytesSafe() {
  try {
    return new Blob([JSON.stringify(getState())]).size;
  } catch {
    return 0;
  }
}

/* ------------------------------- 数据源 ------------------------------- */

function dataHtml() {
  const state = getState();
  const meta = getDataMeta();
  const snapshots = Object.keys(state.snapshots).sort().slice(-5).reverse();

  return `
    <div class="admin-grid two">
      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('github', 17)} GitHub Token</h4><span class="admin-tag">只存本机</span></div>
        <p class="admin-hint">用于在浏览器里批量刷新星标。Token 只会发送到 api.github.com；建议使用只读的 fine-grained token。注意：刷新星标只更新本机快照，不会改写 <code>data/skills.js</code>。</p>
        ${secretField({ id: 'ghToken', value: state.github.token, placeholder: 'github_pat_... 或 ghp_...', label: 'Personal Access Token' })}
        <div class="admin-actions">
          <button class="btn btn-ghost btn-sm" data-save-token>${icon('check', 15)} 保存 Token</button>
          <button class="btn btn-primary btn-sm" data-refresh-stars>${icon('refresh', 15)} 刷新全部星标</button>
          <span id="starProgress" class="inline-status"></span>
        </div>
        <p class="admin-hint small">第一次刷新只建立基线；第二次开始才能计算「今日新增」。每日自动同步不依赖这里的 Token。要让「生成时间」和数据文件一起更新，需要运行 <code>node scripts/sync.mjs</code>，或导出后覆盖 <code>data/skills.js</code>。</p>
      </div>

      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('database', 17)} 数据文件</h4><span class="admin-tag">零数据库</span></div>
        <ul class="health-list compact">
          <li><span>生成时间</span><strong>${formatDate(meta.generatedAt)}</strong></li>
          <li><span>数据日期</span><strong>${escapeHtml(meta.date || '—')}</strong></li>
          <li><span>数据版本</span><strong>v${escapeHtml(String(meta.version || 1))}</strong></li>
          <li><span>估算状态</span><strong>${meta.estimated ? '首次快照估算' : '已由真实快照校准'}</strong></li>
        </ul>
        <div class="admin-actions wrap">
          <button class="btn btn-ghost btn-sm" data-reload-data>${icon('refresh', 15)} 重新加载 skills.js</button>
          <button class="btn btn-ghost btn-sm" data-export-data>${icon('download', 15)} 导出 skills.js</button>
          <button class="btn btn-ghost btn-sm" data-export-overrides>${icon('upload', 15)} 导出 overrides.js</button>
        </div>
      </div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('clock', 17)} 星标快照</h4><span class="admin-tag">${Object.keys(state.snapshots).length} 天</span></div>
      ${snapshots.length ? `
        <div class="snapshot-list">
          ${snapshots.map((date) => {
            const count = Object.keys(state.snapshots[date] || {}).length;
            return `<div class="snapshot-row"><span>${escapeHtml(date)}</span><strong>${count} 个仓库</strong><span class="muted">${date === new Date().toISOString().slice(0, 10) ? '今天' : timeAgo(`${date}T00:00:00Z`)}</span></div>`;
          }).join('')}
        </div>
      ` : '<div class="admin-empty">还没有星标快照。点击「刷新全部星标」建立第一条基线。</div>'}
      <p class="admin-hint small">浏览器最多保留最近 30 天快照。每日同步脚本会在仓库里维护更完整的 data/history.json。</p>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('terminal', 17)} 每日自动同步</h4></div>
      <p class="admin-hint">项目自带 <code>scripts/sync.mjs</code> 和 <code>.github/workflows/sync.yml</code>。启用 GitHub Actions 后，每天 UTC 00:17 自动抓取、计算趋势并提交数据，不需要服务器和数据库。</p>
      <div class="code-block">
        <code>node scripts/sync.mjs</code>
        <button class="copy-btn" data-copy-text="node scripts/sync.mjs">${icon('copy', 14)}<span>复制</span></button>
      </div>
      <div class="admin-actions">
        <button class="btn btn-ghost btn-sm" data-goto-deploy>${icon('arrowRight', 15)} 查看部署指南</button>
      </div>
    </div>
  `;
}

/* ------------------------------- 大模型 ------------------------------- */

function llmHtml() {
  const state = getState();
  const skills = getVisibleSkills();
  const missing = skills.filter((skill) => needsEnrichment(skill));
  const preset = LLM_PRESETS.find((p) => p.baseUrl && p.baseUrl === state.llm.baseUrl)
    || LLM_PRESETS.find((p) => p.id === state.llm.provider)
    || LLM_PRESETS[0];

  return `
    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('cpu', 17)} 接口配置</h4><span class="admin-tag">OpenAI 兼容</span></div>
      <p class="admin-hint">支持 OpenAI、DeepSeek、MiniMax、Moonshot、阿里百炼、Ollama 以及任意兼容 <code>/chat/completions</code> 的服务。API Key 只保存在本机浏览器。</p>
      <div class="form-grid">
        <label class="field">
          <span>服务预设</span>
          <select id="llmProvider">
            ${LLM_PRESETS.map((item) => `<option value="${item.id}" ${item.id === preset.id ? 'selected' : ''}>${item.name}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span>模型名称</span>
          <input id="llmModel" value="${escapeAttr(state.llm.model)}" placeholder="例如 gpt-4.1-mini / deepseek-chat" spellcheck="false" />
        </label>
        <label class="field span-2">
          <span>Base URL</span>
          <input id="llmBaseUrl" value="${escapeAttr(state.llm.baseUrl)}" placeholder="https://api.openai.com/v1" spellcheck="false" />
          <small>${escapeHtml(preset.hint)}</small>
        </label>
        <div class="span-2">
          ${secretField({ id: 'llmApiKey', value: state.llm.apiKey, placeholder: 'sk-...（Ollama 可留空）', label: 'API Key' })}
        </div>
      </div>
      <div class="admin-actions">
        <button class="btn btn-primary btn-sm" data-save-llm>${icon('check', 15)} 保存配置</button>
        <button class="btn btn-ghost btn-sm" data-test-llm>${icon('zap', 15)} 测试连接</button>
        <span id="llmTestResult" class="inline-status"></span>
      </div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('sparkles', 17)} 批量补全中文</h4><span class="admin-tag">${missing.length} 个待处理</span></div>
      <p class="admin-hint">配置好模型后，打开榜单会自动翻译缺失中文的条目，并保存到本机覆盖项。下面的按钮用于立即处理全部缺失项或覆盖已有译文；结果可导出成 <code>data/overrides.js</code> 提交。</p>
      <label class="check-row">
        <input type="checkbox" id="llmAutoTranslate" ${state.settings.autoTranslate !== false ? 'checked' : ''} />
        <span>自动翻译榜单条目（打开页面后在后台执行，会消耗模型额度）</span>
      </label>
      <label class="check-row">
        <input type="checkbox" id="llmOverwrite" />
        <span>覆盖已有中文简介与上榜理由（默认只补全缺失项）</span>
      </label>
      <div class="admin-actions">
        <button class="btn btn-primary btn-sm" data-start-enrich ${llmState.running ? 'disabled' : ''}>${icon('wand', 15)} 开始补全</button>
        <button class="btn btn-ghost btn-sm" data-cancel-enrich ${llmState.running ? '' : 'disabled'}>${icon('close', 15)} 取消</button>
        <span id="llmProgressText" class="inline-status">${llmState.running ? `${llmState.done}/${llmState.total}` : ''}</span>
      </div>
      <div class="progress-track ${llmState.running ? 'running' : ''}"><span id="llmProgressBar" style="width:${llmState.total ? Math.round((llmState.done / llmState.total) * 100) : 0}%"></span></div>
      <div id="llmCurrent" class="inline-status current-skill">${llmState.current ? escapeHtml(llmState.current) : ''}</div>
      ${llmState.errors.length ? `
        <div class="admin-error-list">
          <strong>${llmState.errors.length} 个失败</strong>
          ${llmState.errors.slice(0, 8).map((error) => `<div><span>${escapeHtml(error.repo)}</span><small>${escapeHtml(error.message)}</small></div>`).join('')}
        </div>
      ` : ''}
      <div class="admin-callout">
        ${icon('info', 15)}
        <span>模型输出会经过白名单校验：分类只能从固定分类表选择，平台字段只用于内部识别，不再显示标签。</span>
      </div>
    </div>
  `;
}

function needsEnrichment(skill) {
  return !skill.descriptionZh
    || skill.descriptionZh === skill.description
    || skill.descriptionZh.includes('待翻译')
    || !skill.reasonZh
    || skill.reasonZh.includes('等待中文');
}

/* ------------------------------- 收藏管理 ------------------------------- */

function favoritesHtml() {
  const items = getFavoriteItems('recent');
  return `
    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('bookmark', 17)} 收藏列表</h4><span class="admin-tag">${items.length} 个</span></div>
      <p class="admin-hint">这里和「收藏」页使用同一份本地数据。可以快速改状态、重新加入榜单、加入黑名单或导出备份。</p>
      <div class="admin-actions">
        <button class="btn btn-ghost btn-sm" data-export-favs>${icon('download', 15)} 导出收藏</button>
        <button class="btn btn-ghost btn-sm" data-import-favs>${icon('upload', 15)} 导入收藏</button>
        <a class="btn btn-ghost btn-sm" href="#/favorites" data-admin-home>${icon('arrowRight', 15)} 打开收藏页</a>
      </div>
    </div>
    ${items.length ? `
      <div class="admin-table-wrap">
        <table class="admin-table admin-fav-table">
          <thead><tr><th>技能</th><th>状态</th><th>笔记</th><th>收藏时间</th><th class="admin-actions-head"></th></tr></thead>
          <tbody>
            ${items.map((item) => `
              <tr>
                <td><a href="${escapeAttr(item.skill.url || item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.skill.name)}</a><small>${escapeHtml(item.repo)}</small></td>
                <td><span class="status-pill" style="--tag:${FAVORITE_STATUS_MAP[item.status]?.color || '#94a3b8'}"><i></i>${FAVORITE_STATUS_MAP[item.status]?.name || item.status}</span></td>
                <td class="note-cell"><span class="note-text"${item.note ? ` title="${escapeAttr(item.note)}"` : ''}>${escapeHtml(item.note || '—')}</span></td>
                <td class="time-cell">${timeAgo(item.addedAt)}</td>
                <td class="admin-actions-cell">
                  <button class="btn btn-ghost btn-sm" type="button" data-admin-return-fav="${escapeAttr(item.id)}">${icon('arrowRight', 14)} 重新加入榜单</button>
                  <button class="btn btn-ghost btn-sm danger-text" type="button" data-admin-blacklist-fav="${escapeAttr(item.id)}">${icon('shield', 14)} 加入黑名单</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : '<div class="admin-empty">收藏夹还是空的。回到榜单点星标即可收藏。</div>'}
  `;
}

/* ------------------------------- 黑名单 ------------------------------- */

function blacklistHtml() {
  const items = getBlacklistItems();
  const hidden = getAllSkills().length - getVisibleSkills().length;
  const typeLabels = { repos: '仓库', owners: '作者', keywords: '关键词' };

  return `
    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('shield', 17)} 黑名单列表</h4><span class="admin-tag">${items.length} 条规则 · ${hidden} 个技能</span></div>
      <p class="admin-hint">这里和榜单卡片的「黑名单」按钮使用同一份本地数据。点击「重新加入榜单」会移除对应规则，让技能重新回到榜单；导出 overrides.js 后可让所有访问者生效。</p>
    </div>
    ${items.length ? `
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead><tr><th>项目</th><th>类型</th><th>影响</th><th class="admin-actions-head"></th></tr></thead>
          <tbody>
            ${items.map((item) => {
              const label = typeLabels[item.type] || item.type;
              const skill = item.skill;
              const exactRepo = item.type === 'repos' && skill && item.affected.length === 1;
              const project = exactRepo
                ? `<a href="${escapeAttr(skill.url || '#')}" target="_blank" rel="noopener noreferrer">${escapeHtml(skill.name)}</a><small>${escapeHtml(skill.repo)}</small>`
                : `<strong>${escapeHtml(item.value)}</strong><small>${skill ? escapeHtml(skill.name) : '未匹配当前技能'}</small>`;
              return `
                <tr>
                  <td>${project}</td>
                  <td><span class="admin-tag">${label}</span></td>
                  <td>${item.affected.length ? `${item.affected.length} 个技能` : '—'}</td>
                  <td class="admin-actions-cell"><button class="btn btn-ghost btn-sm" type="button" data-return-blacklist="${item.type}" data-value="${escapeAttr(item.value)}">${icon('arrowRight', 14)} 重新加入榜单</button></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    ` : '<div class="admin-empty">黑名单还是空的。在榜单卡片上点「黑名单」即可加入。</div>'}
  `;
}

/* ------------------------------- 分类管理 ------------------------------- */

function categoriesHtml() {
  const categories = getCategories();
  const skills = getVisibleSkills();
  const counts = {};
  for (const skill of skills) counts[skill.category] = (counts[skill.category] || 0) + 1;
  const customIds = new Set(getState().overrides.categories.map((c) => c.id));

  return `
    <div class="admin-callout">
      ${icon('layers', 15)}
      <span>分类是固定白名单，自动同步只会在白名单里选一个。每个技能只能有一个分类；需要新增分类时请在这里显式创建。</span>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('layers', 17)} 分类体系</h4><span class="admin-tag">${categories.length} 个</span></div>
      <div class="category-grid">
        ${categories.map((category) => `
          <div class="category-card" style="--tag:${escapeAttr(category.color)}">
            <span class="category-dot"></span>
            <div><strong>${escapeHtml(category.name)}</strong><small>${escapeHtml(category.id)} · ${counts[category.id] || 0} 个</small></div>
            ${customIds.has(category.id) ? `<button class="icon-btn danger-text" data-remove-category="${escapeAttr(category.id)}" title="删除自定义分类">${icon('trash', 14)}</button>` : '<span class="admin-tag">内置</span>'}
          </div>
        `).join('')}
      </div>
    </div>

    <div class="admin-grid two">
      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('plus', 17)} 新增分类</h4></div>
        <form id="addCategoryForm" class="form-grid">
          <label class="field"><span>分类 ID</span><input name="id" placeholder="例如 voice" pattern="[a-z0-9-]{2,31}" required /></label>
          <label class="field"><span>中文名称</span><input name="name" placeholder="例如 语音交互" maxlength="20" required /></label>
          <label class="field span-2"><span>颜色</span><input name="color" type="color" value="#8aa4c8" /></label>
          <div class="span-2"><button class="btn btn-primary btn-sm" type="submit">${icon('plus', 15)} 创建分类</button></div>
        </form>
        <p class="admin-hint small">分类 ID 只能使用小写字母、数字和连字符。创建后可在下方给技能重新归类。</p>
      </div>

      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('target', 17)} 技能分类校正</h4></div>
        <form id="correctCategoryForm" class="form-grid">
          <label class="field span-2"><span>选择技能</span>
            <select name="skill" id="correctSkill">
              ${getAllSkills().sort((a, b) => a.name.localeCompare(b.name)).map((skill) => `<option value="${escapeAttr(skill.id)}" data-category="${escapeAttr(skill.category)}">${escapeHtml(skill.repo)} — ${escapeHtml(skill.name)}</option>`).join('')}
            </select>
          </label>
          <label class="field span-2"><span>改为分类</span>
            <select name="category" id="correctCategory">
              ${categories.map((category) => `<option value="${escapeAttr(category.id)}">${escapeHtml(category.name)}</option>`).join('')}
            </select>
          </label>
          <div class="span-2"><button class="btn btn-primary btn-sm" type="submit">${icon('check', 15)} 保存校正</button></div>
        </form>
        <p class="admin-hint small">人工校正会写入本机覆盖项，导出 <code>overrides.js</code> 后可发布给所有人。</p>
      </div>
    </div>
  `;
}

/* ------------------------------- 备份 ------------------------------- */

function backupHtml() {
  const state = getState();
  const stats = getStats();
  return `
    <div class="admin-grid two">
      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('archive', 17)} 本地数据</h4><span class="admin-tag">${formatBytes(getStorageBytesSafe())}</span></div>
        <ul class="health-list compact">
          <li><span>收藏</span><strong>${stats.favorites} 个</strong></li>
          <li><span>安装复制</span><strong>${stats.installs} 次</strong></li>
          <li><span>覆盖项</span><strong>${Object.keys(state.overrides.skills).length} 条</strong></li>
          <li><span>星标快照</span><strong>${Object.keys(state.snapshots).length} 天</strong></li>
          <li><span>最后刷新</span><strong>${timeAgo(state.lastStarSync)}</strong></li>
        </ul>
        <div class="admin-actions wrap">
          <button class="btn btn-primary btn-sm" data-export-state>${icon('download', 15)} 导出完整备份</button>
          <button class="btn btn-ghost btn-sm" data-import-state>${icon('upload', 15)} 导入备份</button>
        </div>
        <p class="admin-hint small">完整备份包含 API Key、GitHub Token、收藏和覆盖项。请妥善保管，不要公开分享。</p>
      </div>

      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('upload', 17)} 发布校正</h4></div>
        <p class="admin-hint">把本机的翻译、分类校正和黑名单导出为 <code>data/overrides.js</code>，提交到仓库后所有访问者都会生效。</p>
        <div class="admin-actions wrap">
          <button class="btn btn-primary btn-sm" data-export-overrides>${icon('download', 15)} 导出 overrides.js</button>
          <button class="btn btn-ghost btn-sm" data-export-data>${icon('download', 15)} 导出 skills.js</button>
        </div>
        <div class="code-block"><code>data/overrides.js</code><button class="copy-btn" data-copy-text="data/overrides.js">${icon('copy', 14)}<span>复制路径</span></button></div>
        <p class="admin-hint small">导出的覆盖文件默认不包含星标运行数据，避免把某个时间点的星标数量写死。</p>
      </div>
    </div>

    <div class="admin-card danger-zone">
      <div class="admin-card-head"><h4>${icon('alert', 17)} 危险操作</h4></div>
      <p class="admin-hint">重置会清空本机的收藏、笔记、安装计数、黑名单、覆盖项和 API 配置。此操作不可撤销。</p>
      <button class="btn btn-danger btn-sm" data-reset-state>${icon('trash', 15)} 重置全部本地数据</button>
    </div>
  `;
}

/* ------------------------------- 部署 ------------------------------- */

function deployHtml() {
  return `
    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('globe', 17)} 零数据库部署</h4><span class="admin-tag">GitHub Pages</span></div>
      <p class="admin-hint">整个站点由静态文件组成：HTML / CSS / JS + <code>data/skills.js</code>。没有数据库、没有后端、没有构建步骤。复制到任意静态服务器即可运行。</p>
      <div class="step-list">
        <div class="step"><b>01</b><div><strong>上传到 GitHub</strong><p>新建仓库，把整个目录推上去。默认分支建议使用 <code>main</code>。</p></div></div>
        <div class="step"><b>02</b><div><strong>启用 Pages</strong><p>Settings → Pages → Source 选择 <code>GitHub Actions</code>。仓库自带 <code>.github/workflows/pages.yml</code>。</p></div></div>
        <div class="step"><b>03</b><div><strong>允许 Actions 写入</strong><p>Settings → Actions → General → Workflow permissions 选择 <code>Read and write permissions</code>。</p></div></div>
        <div class="step"><b>04</b><div><strong>配置大模型 Secrets（可选）</strong><p>Settings → Secrets and variables → Actions，添加 <code>LLM_BASE_URL</code>、<code>LLM_API_KEY</code>、<code>LLM_MODEL</code>，每日同步会自动翻译新项目。</p></div></div>
        <div class="step"><b>05</b><div><strong>手动跑一次同步</strong><p>Actions → Sync Skill Radar → Run workflow。之后每天 UTC 00:17 自动运行。</p></div></div>
      </div>
    </div>

    <div class="admin-grid two">
      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('terminal', 17)} 本地预览</h4></div>
        <div class="code-block"><code>npm run serve</code><button class="copy-btn" data-copy-text="npm run serve">${icon('copy', 14)}<span>复制</span></button></div>
        <p class="admin-hint small">打开 <code>http://localhost:4173</code>。不要直接双击 index.html，ES Module 需要 HTTP 环境。</p>
        <div class="code-block"><code>node scripts/sync.mjs</code><button class="copy-btn" data-copy-text="node scripts/sync.mjs">${icon('copy', 14)}<span>复制</span></button></div>
        <p class="admin-hint small">本地手动同步需要设置 <code>GITHUB_TOKEN</code> 环境变量；在 GitHub Actions 中会自动注入。</p>
      </div>

      <div class="admin-card">
        <div class="admin-card-head"><h4>${icon('fileText', 17)} 关键文件</h4></div>
        <ul class="file-list">
          <li><code>data/skills.js</code><span>榜单数据（每日更新）</span></li>
          <li><code>data/overrides.js</code><span>人工校正（可选）</span></li>
          <li><code>js/taxonomy.js</code><span>固定分类与平台规则</span></li>
          <li><code>scripts/sync.mjs</code><span>每日抓取与趋势计算</span></li>
          <li><code>.github/workflows/sync.yml</code><span>每日定时任务</span></li>
          <li><code>.github/workflows/pages.yml</code><span>GitHub Pages 部署</span></li>
        </ul>
      </div>
    </div>

    <div class="admin-card">
      <div class="admin-card-head"><h4>${icon('shield', 17)} 隐私说明</h4></div>
      <ul class="health-list">
        <li><span>收藏 / 笔记 / 安装计数</span><strong>localStorage，仅本机</strong></li>
        <li><span>大模型 API Key / GitHub Token</span><strong>localStorage，仅本机</strong></li>
        <li><span>公开站点数据</span><strong>data/skills.js + overrides.js</strong></li>
        <li><span>后端 / 数据库</span><strong>无</strong></li>
      </ul>
    </div>
  `;
}

/* ------------------------------- 事件绑定 ------------------------------- */

function bindCommon(root) {
  root.querySelectorAll('[data-admin-home]').forEach((link) => {
    link.addEventListener('click', () => closeAdmin());
  });

  root.querySelectorAll('[data-toggle-secret]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = root.querySelector(`#${button.dataset.toggleSecret}`);
      if (!input) return;
      const visible = input.type === 'text';
      input.type = visible ? 'password' : 'text';
      button.innerHTML = `${icon(visible ? 'eye' : 'eyeOff', 14)} ${visible ? '显示' : '隐藏'}`;
    });
  });

  root.querySelectorAll('[data-copy-text]').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await copyText(button.dataset.copyText);
      if (!ok) return toast('复制失败', 'error');
      const old = button.innerHTML;
      button.classList.add('copied');
      button.innerHTML = `${icon('check', 14)}<span>已复制</span>`;
      window.setTimeout(() => {
        button.classList.remove('copied');
        button.innerHTML = old;
      }, 1600);
      toast('已复制', 'success');
    });
  });
}

function bindSection(root) {
  if (currentSection === 'overview') bindOverview(root);
  if (currentSection === 'data') bindData(root);
  if (currentSection === 'llm') bindLlm(root);
  if (currentSection === 'favorites') bindFavoritesAdmin(root);
  if (currentSection === 'blacklist') bindBlacklist(root);
  if (currentSection === 'categories') bindCategories(root);
  if (currentSection === 'backup') bindBackup(root);
  if (currentSection === 'deploy') bindDeploy(root);
}

function bindOverview(root) {
  root.querySelector('#prefTheme')?.addEventListener('change', (event) => {
    setSettings({ theme: event.target.value });
    callbacks.onRefresh?.();
    toast('主题已切换', 'success');
  });
  root.querySelector('#prefBoard')?.addEventListener('change', (event) => {
    setSettings({ board: event.target.value });
    callbacks.onRefresh?.();
  });
  root.querySelector('#prefPageSize')?.addEventListener('change', (event) => {
    const value = event.target.value === 'all' ? 'all' : Number(event.target.value);
    setSettings({ pageSize: value });
    callbacks.onRefresh?.();
  });
  root.querySelector('#prefTrend')?.addEventListener('change', (event) => {
    setSettings({ showTrend: event.target.checked });
    callbacks.onRefresh?.();
  });

  root.querySelectorAll('[data-quick]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.quick;
      if (action === 'reload') return handleReloadData();
      if (action === 'refresh-stars') {
        currentSection = 'data';
        renderContent();
        return;
      }
      if (action === 'llm') {
        currentSection = 'llm';
        renderContent();
        return;
      }
      if (action === 'export-data') return handleExportData();
    });
  });
}

function bindData(root) {
  root.querySelector('[data-save-token]')?.addEventListener('click', () => {
    const input = root.querySelector('#ghToken');
    setGithub({ token: input?.value.trim() || '' });
    toast('GitHub Token 已保存到本机', 'success');
  });

  root.querySelector('[data-refresh-stars]')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const input = root.querySelector('#ghToken');
    const token = input?.value.trim() || getState().github.token;
    if (!token) {
      toast('请先填写 GitHub Token', 'error', 'Token 只保存在本机浏览器');
      return;
    }
    setGithub({ token });
    button.disabled = true;
    button.innerHTML = `${icon('refresh', 15)} 刷新中…`;
    const status = root.querySelector('#starProgress');
    try {
      const map = await refreshStars(token, getVisibleSkills(), ({ done, total }) => {
        if (status) status.textContent = `已刷新 ${done}/${total}`;
      });
      const date = new Date().toISOString().slice(0, 10);
      const result = saveStarSnapshot(date, map);
      callbacks.onRefresh?.();
      renderContent();
      toast(
        `已刷新 ${result.updated} 个仓库`,
        'success',
        result.previousDate ? `已计算相对 ${result.previousDate} 的星标增量` : '基线已建立，下一次刷新开始计算今日增量'
      );
    } catch (error) {
      toast('刷新失败', 'error', error.message);
      button.disabled = false;
      button.innerHTML = `${icon('refresh', 15)} 刷新全部星标`;
    }
  });

  root.querySelector('[data-reload-data]')?.addEventListener('click', handleReloadData);
  root.querySelector('[data-export-data]')?.addEventListener('click', handleExportData);
  root.querySelector('[data-export-overrides]')?.addEventListener('click', handleExportOverrides);
  root.querySelector('[data-goto-deploy]')?.addEventListener('click', () => {
    currentSection = 'deploy';
    renderContent();
  });
}

async function handleReloadData() {
  try {
    await reloadDataFiles();
    callbacks.onRefresh?.();
    renderContent();
    toast('已重新加载 data/skills.js 与 overrides.js', 'success');
  } catch (error) {
    toast('加载失败', 'error', error.message);
  }
}

function handleExportData() {
  download(`skills-${new Date().toISOString().slice(0, 10)}.js`, exportDatasetJs(), 'text/javascript');
  toast('已导出 skills.js', 'success', '替换 data/skills.js 并提交即可发布');
}

function handleExportOverrides() {
  download('overrides.js', exportOverridesJs(getFileOverrides()), 'text/javascript');
  toast('已导出 overrides.js', 'success', '替换 data/overrides.js 并提交即可发布');
}

function bindLlm(root) {
  const provider = root.querySelector('#llmProvider');
  provider?.addEventListener('change', () => {
    const preset = LLM_PRESETS.find((p) => p.id === provider.value);
    if (!preset) return;
    const base = root.querySelector('#llmBaseUrl');
    const model = root.querySelector('#llmModel');
    if (base && preset.baseUrl) base.value = preset.baseUrl;
    if (model && preset.model) model.value = preset.model;
  });

  root.querySelector('[data-save-llm]')?.addEventListener('click', () => {
    const config = readLlmConfig(root);
    setLlm(config);
    toast('大模型配置已保存到本机', 'success');
  });

  root.querySelector('[data-test-llm]')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const result = root.querySelector('#llmTestResult');
    const config = readLlmConfig(root);
    if (!config.baseUrl || !config.model) {
      toast('请先填写 Base URL 和模型名称', 'error');
      return;
    }
    setLlm(config);
    button.disabled = true;
    button.innerHTML = `${icon('refresh', 15)} 测试中…`;
    if (result) result.textContent = '';
    try {
      const reply = await testConnection(config);
      if (result) result.innerHTML = `<span class="ok-text">${icon('check', 14)} 连接成功：${escapeHtml(reply || 'OK')}</span>`;
      toast('连接成功', 'success');
    } catch (error) {
      if (result) result.innerHTML = `<span class="warn-text">${icon('alert', 14)} ${escapeHtml(error.message)}</span>`;
      toast('连接失败', 'error', error.message);
    } finally {
      button.disabled = false;
      button.innerHTML = `${icon('zap', 15)} 测试连接`;
    }
  });

  root.querySelector('#llmAutoTranslate')?.addEventListener('change', (event) => {
    const enabled = Boolean(event.currentTarget.checked);
    setSettings({ autoTranslate: enabled }, { silent: true });
    toast(enabled ? '已开启自动翻译，关闭后台后生效' : '已关闭自动翻译', 'info');
  });

  root.querySelector('[data-start-enrich]')?.addEventListener('click', handleEnrich);
  root.querySelector('[data-cancel-enrich]')?.addEventListener('click', () => {
    enrichController?.abort();
    const text = root.querySelector('#llmProgressText');
    if (text) text.textContent = '正在取消…';
  });
}

function readLlmConfig(root) {
  return {
    provider: root.querySelector('#llmProvider')?.value || 'openai',
    baseUrl: root.querySelector('#llmBaseUrl')?.value.trim() || '',
    model: root.querySelector('#llmModel')?.value.trim() || '',
    apiKey: root.querySelector('#llmApiKey')?.value.trim() || ''
  };
}

async function handleEnrich() {
  if (llmState.running) return;
  const root = overlay?.querySelector('#adminContent');
  if (!root) return;
  const config = readLlmConfig(root);
  if (!config.baseUrl || !config.model) {
    toast('请先填写 Base URL 和模型名称', 'error');
    return;
  }
  setLlm(config);
  const overwrite = Boolean(root.querySelector('#llmOverwrite')?.checked);
  let targets = getVisibleSkills().filter((skill) => overwrite || needsEnrichment(skill));
  if (!targets.length) {
    toast('没有需要补全的技能', 'info', '可以勾选「覆盖已有中文简介」重新生成');
    return;
  }
  if (targets.length > 8) {
    const ok = await confirmDialog({
      title: `补全 ${targets.length} 个技能？`,
      message: '每个技能会调用一次大模型接口，可能产生费用。建议先用少量条目测试效果。',
      confirmText: '开始补全'
    });
    if (!ok) return;
  }

  llmState = { running: true, done: 0, total: targets.length, ok: 0, errors: [], current: '' };
  suppressAutoEnrich({ clear: true });
  enrichController = new AbortController();
  renderContent();

  const currentRoot = overlay?.querySelector('#adminContent');
  const progressBar = currentRoot?.querySelector('#llmProgressBar');
  const progressText = currentRoot?.querySelector('#llmProgressText');
  const currentSkill = currentRoot?.querySelector('#llmCurrent');
  const startButton = currentRoot?.querySelector('[data-start-enrich]');
  const cancelButton = currentRoot?.querySelector('[data-cancel-enrich]');
  if (startButton) startButton.disabled = true;
  if (cancelButton) cancelButton.disabled = false;

  try {
    const { results, errors } = await enrichSkills(config, targets, {
      signal: enrichController.signal,
      onProgress: (progress) => {
        llmState.done = progress.index + 1;
        llmState.current = progress.skill?.repo || '';
        if (progress.status === 'ok') llmState.ok += 1;
        if (progressBar) progressBar.style.width = `${Math.round((llmState.done / llmState.total) * 100)}%`;
        if (progressText) progressText.textContent = `${llmState.done}/${llmState.total} · 成功 ${llmState.ok}`;
        if (currentSkill) {
          currentSkill.textContent = progress.status === 'error'
            ? `${progress.skill?.repo || ''} 失败：${progress.error}`
            : `正在处理 ${progress.skill?.repo || ''}`;
        }
      }
    });

    for (const result of results) {
      setSkillOverride(result.id, {
        descriptionZh: result.descriptionZh,
        reasonZh: result.reasonZh,
        category: result.category,
        platform: result.platform
      }, { silent: true });
    }
    llmState.running = false;
    llmState.errors = errors;
    llmState.ok = results.length;
    callbacks.onRefresh?.();
    renderContent();
    toast(
      `补全完成：成功 ${results.length} 个${errors.length ? `，失败 ${errors.length} 个` : ''}`,
      errors.length ? 'info' : 'success',
      results.length ? '结果已保存到本机覆盖项，记得导出 overrides.js 发布' : ''
    );
  } catch (error) {
    llmState.running = false;
    toast('补全中断', 'error', error.message);
    renderContent();
  } finally {
    enrichController = null;
    releaseAutoEnrich();
  }
}

function bindFavoritesAdmin(root) {
  const overlayEl = root.closest('.admin-overlay') || document.body;
  overlayEl.querySelector('.note-tooltip')?.remove();
  const noteTip = document.createElement('div');
  noteTip.className = 'note-tooltip';
  noteTip.hidden = true;
  overlayEl.appendChild(noteTip);

  root.querySelectorAll('.note-text[title]').forEach((note) => {
    note.addEventListener('mouseenter', () => {
      noteTip.textContent = note.getAttribute('title');
      noteTip.hidden = false;
      const rect = note.getBoundingClientRect();
      const tipRect = noteTip.getBoundingClientRect();
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - tipRect.width - 8);
      let top = rect.bottom + 8;
      if (top + tipRect.height > window.innerHeight - 8) top = rect.top - tipRect.height - 8;
      noteTip.style.left = `${left}px`;
      noteTip.style.top = `${Math.max(8, top)}px`;
    });
    note.addEventListener('mouseleave', () => {
      noteTip.hidden = true;
    });
  });

  root.querySelectorAll('.admin-table-wrap').forEach((wrap) => {
    wrap.addEventListener('scroll', () => {
      noteTip.hidden = true;
    });
  });

  root.querySelectorAll('[data-admin-return-fav]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.adminReturnFav;
      const item = getFavoriteItems('recent').find((fav) => fav.id === id);
      const name = item?.skill?.name || id;
      const ok = await confirmDialog({
        title: '重新加入榜单？',
        message: `「${name}」会从收藏夹移除并回到榜单，测试笔记也会一起消失。`,
        confirmText: '重新加入榜单'
      });
      if (!ok) return;
      removeFavorite(id);
      callbacks.onRefresh?.();
      renderContent();
      toast('已重新加入榜单', 'success');
    });
  });

  root.querySelectorAll('[data-admin-blacklist-fav]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.adminBlacklistFav;
      const item = getFavoriteItems('recent').find((fav) => fav.id === id);
      const name = item?.skill?.name || id;
      const repo = item?.repo || id;
      const ok = await confirmDialog({
        title: '加入黑名单？',
        message: `「${name}」会从收藏夹移除，并且不再出现在榜单中，可在「黑名单」里重新加入榜单。`,
        confirmText: '加入黑名单',
        danger: true
      });
      if (!ok) return;
      addBlacklist('repos', repo);
      callbacks.onRefresh?.();
      renderContent();
      toast('已加入黑名单，可在「黑名单」中恢复', 'success');
    });
  });

  root.querySelector('[data-export-favs]')?.addEventListener('click', () => {
    const payload = exportFavorites();
    download(`skill-radar-favorites-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
    toast(`已导出 ${payload.count} 个收藏`, 'success');
  });

  root.querySelector('[data-import-favs]')?.addEventListener('click', async () => {
    try {
      const { data } = await readJsonFile();
      const added = importFavorites(data);
      callbacks.onRefresh?.();
      renderContent();
      toast(added ? `已导入 ${added} 个收藏` : '没有新的收藏可导入', added ? 'success' : 'info');
    } catch (error) {
      toast('导入失败', 'error', error.message);
    }
  });
}

function bindBlacklist(root) {
  root.querySelectorAll('[data-return-blacklist]').forEach((button) => {
    button.addEventListener('click', () => {
      removeBlacklist(button.dataset.returnBlacklist, button.dataset.value);
      callbacks.onRefresh?.();
      renderContent();
      toast('已移出黑名单，项目已返回榜单', 'success');
    });
  });
}

function bindCategories(root) {
  const form = root.querySelector('#addCategoryForm');
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    try {
      addCustomCategory({
        id: data.get('id'),
        name: data.get('name'),
        color: data.get('color')
      });
      callbacks.onRefresh?.();
      renderContent();
      toast('分类已创建', 'success', '可以给技能重新归类，或导出 overrides.js 发布');
    } catch (error) {
      toast('创建失败', 'error', error.message);
    }
  });

  root.querySelectorAll('[data-remove-category]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.removeCategory;
      const ok = await confirmDialog({
        title: '删除自定义分类？',
        message: `分类 ${id} 会被移除，归在该分类下的技能将回退到「其他」。`,
        confirmText: '删除',
        danger: true
      });
      if (!ok) return;
      removeCustomCategory(id);
      callbacks.onRefresh?.();
      renderContent();
      toast('分类已删除', 'info');
    });
  });

  const skillSelect = root.querySelector('#correctSkill');
  const categorySelect = root.querySelector('#correctCategory');
  if (skillSelect && categorySelect) {
    const syncCategory = () => {
      const option = skillSelect.selectedOptions[0];
      if (option?.dataset.category) categorySelect.value = option.dataset.category;
    };
    syncCategory();
    skillSelect.addEventListener('change', syncCategory);
  }

  root.querySelector('#correctCategoryForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const skillId = skillSelect?.value;
    const category = categorySelect?.value;
    if (!skillId || !category) return;
    const skill = getSkillById(skillId);
    setSkillOverride(skillId, { category });
    callbacks.onRefresh?.();
    renderContent();
    toast(`已将 ${skill?.name || skillId} 归入新分类`, 'success');
  });
}

function bindBackup(root) {
  root.querySelector('[data-export-state]')?.addEventListener('click', () => {
    download(`skill-radar-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(exportState(), null, 2));
    toast('完整备份已导出', 'success', '文件包含 API Key，请妥善保管');
  });

  root.querySelector('[data-import-state]')?.addEventListener('click', async () => {
    try {
      const { data } = await readJsonFile();
      const ok = await confirmDialog({
        title: '导入备份？',
        message: '当前本机的收藏、笔记、设置和覆盖项会被备份文件替换。',
        confirmText: '导入并替换',
        danger: true
      });
      if (!ok) return;
      importState(data);
      callbacks.onRefresh?.();
      renderContent();
      toast('备份已导入', 'success');
    } catch (error) {
      toast('导入失败', 'error', error.message);
    }
  });

  root.querySelector('[data-export-overrides]')?.addEventListener('click', handleExportOverrides);
  root.querySelector('[data-export-data]')?.addEventListener('click', handleExportData);

  root.querySelector('[data-reset-state]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '重置全部本地数据？',
      message: '收藏、笔记、安装计数、黑名单、覆盖项、Token 和 API Key 都会被清空，且无法恢复。',
      confirmText: '全部重置',
      danger: true
    });
    if (!ok) return;
    resetState();
    callbacks.onRefresh?.();
    renderContent();
    toast('本地数据已重置', 'info');
  });
}

function bindDeploy() {
  // 复制按钮由 bindCommon 统一处理
}
