import { BOARD_MAP, BOARDS } from './config.js?v=20261127q';
import { getStats, hasData } from './data.js?v=20261127q';
import { renderBoard } from './board.js?v=20261127q';
import { renderFavorites } from './favorites.js?v=20261127q';
import { getState, setSettings, subscribe } from './store.js?v=20261127q';
import { isAdminOpen, openAdmin } from './admin.js?v=20261127q';
import { fmt, icon, timeAgo, toast } from './ui.js?v=20261127q';
import { viewState } from './view-state.js?v=20261127q';

const app = document.getElementById('app');
let lastRouteKey = '';

function currentBoard() {
  const settings = getState().settings;
  return BOARD_MAP[settings.board] ? settings.board : 'discover';
}

function parseRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  if (parts[0] === 'favorites') return { view: 'favorites' };
  if (parts[0] === 'board') {
    const board = BOARD_MAP[parts[1]] ? parts[1] : currentBoard();
    return { view: 'board', board };
  }
  return { view: 'board', board: currentBoard() };
}

function applyTheme(theme) {
  const value = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = value;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', value === 'light' ? '#eef3f8' : '#060a10');
  const button = document.getElementById('themeToggle');
  if (button) {
    button.innerHTML = icon(value === 'light' ? 'sun' : 'moon', 18);
    button.setAttribute('aria-label', value === 'light' ? '切换到深色主题' : '切换到浅色主题');
    button.title = value === 'light' ? '切换到深色主题' : '切换到浅色主题';
  }
}

function updateHeaderStats() {
  const stats = getStats();
  setStat('statTotal', stats.total);
  setStat('statFavorites', stats.favorites);
  setStat('statPending', stats.pending);
  setStat('statInstalls', stats.installs);

  const updated = document.getElementById('footerUpdated');
  if (updated) {
    updated.textContent = stats.updatedAt
      ? `数据更新于 ${timeAgo(stats.updatedAt)} · ${stats.estimated ? '首次快照估算' : '真实快照'}`
      : '等待数据同步';
  }
}

function setStat(id, value) {
  const el = document.getElementById(id);
  if (!el) return;
  const text = fmt(value);
  if (el.textContent === text) return;
  el.textContent = text;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function fatalState() {
  return `
    <section class="fatal-state">
      <div class="empty-orbit">${icon('alert', 42)}</div>
      <h1>还没有榜单数据</h1>
      <p>请先运行 <code>node scripts/build-seed.mjs</code> 生成 <code>data/skills.js</code>，或运行 <code>node scripts/sync.mjs</code> 从 GitHub 拉取最新数据。</p>
      <div class="hero-actions">
        <button class="btn btn-primary" data-open-admin>${icon('settings', 17)} 打开管理后台</button>
      </div>
    </section>
  `;
}

function scrollInstantly(top) {
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  window.scrollTo(0, top);
  root.style.scrollBehavior = previous;
}

function renderCurrent({ scroll = false } = {}) {
  const state = getState();
  applyTheme(state.settings.theme);
  const route = parseRoute();
  const routeKey = `${route.view}:${route.board || ''}`;
  const routeChanged = Boolean(lastRouteKey && lastRouteKey !== routeKey);
  const jumpTop = scroll || routeChanged;
  // 重渲染会替换整棵 DOM，浏览器可能把滚动位置夹到顶部。
  // 记录当前位置，渲染完再恢复，避免点收藏/筛选时页面跳走。
  const keepScroll = jumpTop ? 0 : window.scrollY;
  if (jumpTop) {
    scrollInstantly(0);
  }
  lastRouteKey = routeKey;

  updateHeaderStats();

  if (!hasData()) {
    app.innerHTML = fatalState();
    bindAppEvents();
    document.title = 'GitHub Skill Radar · AI 技能雷达';
    return;
  }

  const ctx = {
    onChange: () => renderCurrent(),
    openAdmin: (section = 'overview') => openAdmin(section, { onRefresh: () => renderCurrent(), onClose: () => renderCurrent() })
  };

  if (route.view === 'favorites') {
    document.title = '我的收藏 · GitHub Skill Radar';
    renderFavorites(app, ctx);
  } else {
    if (viewState.board !== route.board) {
      viewState.page = 1;
      viewState.discoverBatch = 0;
      viewState.focus = null;
    }
    viewState.board = route.board;
    const board = BOARD_MAP[route.board] || BOARDS[0];
    document.title = `${board.name} · GitHub Skill Radar`;
    renderBoard(app, ctx);
  }

  updateHeaderStats();
  bindAppEvents();
  if (keepScroll > 0) {
    scrollInstantly(keepScroll);
  }
}

function bindAppEvents() {
  app.querySelectorAll('[data-open-admin]').forEach((button) => {
    button.addEventListener('click', () => openAdmin('overview', { onRefresh: () => renderCurrent(), onClose: () => renderCurrent() }));
  });
}

function bindHeader() {
  document.getElementById('themeToggle')?.addEventListener('click', () => {
    const next = getState().settings.theme === 'light' ? 'dark' : 'light';
    setSettings({ theme: next }, { silent: true });
    applyTheme(next);
    toast(next === 'light' ? '已切换到浅色主题' : '已切换到深色主题', 'info');
  });

  document.getElementById('openAdminBtn')?.addEventListener('click', () => {
    openAdmin('overview', { onRefresh: () => renderCurrent(), onClose: () => renderCurrent() });
  });

  document.getElementById('statFavorites')?.closest('.stat-box')?.addEventListener('click', () => {
    window.location.hash = '#/favorites';
  });
  document.getElementById('statPending')?.closest('.stat-box')?.addEventListener('click', () => {
    window.location.hash = '#/board/discover';
  });
  document.getElementById('statTotal')?.closest('.stat-box')?.addEventListener('click', () => {
    window.location.hash = `#/board/${viewState.board || currentBoard()}`;
  });
  document.getElementById('statInstalls')?.closest('.stat-box')?.addEventListener('click', () => {
    toast('安装数量是本机复制智能体安装指令的次数', 'info', '换一台设备或浏览器会重新计数；可导出完整备份迁移。');
  });

  window.addEventListener('hashchange', () => renderCurrent({ scroll: true }));

  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const typing = target instanceof HTMLElement
      && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
    if (event.key === '/' && !typing && !isAdminOpen()) {
      event.preventDefault();
      const search = document.getElementById('skillSearch');
      if (search) {
        search.focus();
        search.select?.();
      } else {
        window.location.hash = `#/board/${viewState.board || currentBoard()}`;
      }
    }
  });
}

function bootstrap() {
  // 关闭浏览器自带的滚动恢复：hash 切换后它会覆盖我们主动的“回到顶部”。
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  applyTheme(getState().settings.theme);
  bindHeader();

  if (!window.location.hash) {
    const board = currentBoard();
    history.replaceState(null, '', `#/board/${board}`);
  }

  subscribe((state, meta) => {
    applyTheme(state.settings.theme);
    updateHeaderStats();
    if (meta?.silent) return;
    if (isAdminOpen()) return;
    renderCurrent();
  });

  const year = document.getElementById('footerYear');
  if (year) year.textContent = String(new Date().getFullYear());

  renderCurrent({ scroll: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
