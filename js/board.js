import { autoTranslateEnabled, needsTranslation, scheduleAutoEnrich } from './auto-enrich.js?v=20261127q';
import { BOARDS, BOARD_MAP, INSTALL_NOTES } from './config.js?v=20261127q';
import { getBoardData, getCategories, getStats } from './data.js?v=20261127q';
import { addBlacklist, getState, recordInstall, removeFavorite, toggleFavorite } from './store.js?v=20261127q';
import {
  clampText,
  confirmDialog,
  copyText,
  debounce,
  escapeAttr,
  escapeHtml,
  fmt,
  icon,
  safeUrl,
  timeAgo,
  toast
} from './ui.js?v=20261127q';
import { viewState } from './view-state.js?v=20261127q';

function deltaInfo(skill) {
  if (skill.isNew) return { cls: 'new', text: '今日 NEW' };
  if (skill.boardDeltaText) return { cls: skill.boardDeltaCls || 'up', text: skill.boardDeltaText };
  if (skill.boardDelta === null || skill.boardDelta === undefined) return { cls: 'flat', text: '今日 —' };
  if (skill.boardDelta > 0) return { cls: 'up', text: `今日 ↑${skill.boardDelta}` };
  if (skill.boardDelta < 0) return { cls: 'down', text: `今日 ↓${Math.abs(skill.boardDelta)}` };
  return { cls: 'flat', text: '今日 持平' };
}

function rankClass(rank) {
  if (rank === 1) return 'rank-1';
  if (rank === 2) return 'rank-2';
  if (rank === 3) return 'rank-3';
  return '';
}

function skillCard(skill) {
  const delta = deltaInfo(skill);
  const fav = Boolean(getState().favorites[skill.id]);
  const category = skill.categoryMeta || { name: '其他', color: '#94a3b8' };
  const url = safeUrl(skill.url);
  const todayText = skill.starsToday === null ? '' : `今日 +${fmt(skill.starsToday)}`;
  const license = skill.license && skill.license !== '—' ? `<span class="tag license">${escapeHtml(skill.license)}</span>` : '';
  const fullDescription = String(skill.descriptionZh || '');
  const fullReason = String(skill.reasonZh || '');
  const description = clampText(fullDescription, 200);
  const reason = clampText(fullReason, 100);
  const descriptionTitle = description !== fullDescription ? ` title="${escapeAttr(fullDescription)}"` : '';
  const reasonTitle = reason !== fullReason ? ` title="${escapeAttr(fullReason)}"` : '';
  const trend = getState().settings.showTrend
    ? `<button class="trend-trigger" type="button" data-trend-repo="${escapeAttr(skill.repo)}" data-trend-name="${escapeAttr(skill.name)}" aria-haspopup="dialog" aria-controls="trendPopover" aria-expanded="false" title="悬浮查看 ${escapeAttr(skill.repo)} 的星标趋势">${icon('trend', 13)}<span>趋势</span></button>`
    : '';

  return `
    <article class="skill-card ${rankClass(skill.boardRank)}" data-skill-id="${escapeAttr(skill.id)}" style="--cat:${escapeAttr(category.color)}; --i:${Math.min(skill.boardRank, 12)}">
      <div class="rank-col">
        <span class="rank-num">${String(skill.boardRank).padStart(2, '0')}</span>
        <span class="rank-label">RANK</span>
      </div>
      <div class="card-body">
        <header class="card-head">
          <div class="title-block">
            <div class="title-line">
              <a class="skill-title" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(skill.name)}</a>
            </div>
            <div class="repo-line">
              <span>${escapeHtml(skill.owner)} / ${escapeHtml(skill.repo.split('/')[1] || '')}</span>
              ${skill.language && skill.language !== '—' ? `<span class="dot">·</span><span>${escapeHtml(skill.language)}</span>` : ''}
            </div>
          </div>
          <div class="star-block">
            <div class="star-main">${icon('starFilled', 17)}<strong>${fmt(skill.stars)}</strong></div>
            ${todayText ? `<div class="star-today">${icon('flame', 13)}${todayText}</div>` : ''}
          </div>
        </header>

        <div class="tag-row">
          <span class="tag delta ${delta.cls}">${delta.text}</span>
          <span class="tag cat" style="--tag:${escapeAttr(category.color)}"><i></i>${escapeHtml(category.name)}</span>
          ${skill.official ? '<span class="tag official">官方</span>' : ''}
          ${license}
        </div>

        <p class="skill-desc"${descriptionTitle}>${escapeHtml(description)}</p>

        <div class="reason-box">
          <span class="reason-label">上榜理由</span>
          <p${reasonTitle}>${escapeHtml(reason)}</p>
        </div>

        <div class="card-foot">
          <div class="install-wrap">
            <div class="install-code">
              <span class="prompt">AI</span>
              <code title="${escapeAttr(skill.install)}">${escapeHtml(skill.install)}</code>
              <button class="copy-btn" type="button" data-copy="${escapeAttr(skill.id)}" aria-label="复制智能体安装指令">
                ${icon('copy', 14)}<span>复制</span>
              </button>
            </div>
            <span class="install-note">${escapeHtml(INSTALL_NOTES[skill.installKind] || INSTALL_NOTES.agent || INSTALL_NOTES.skill)}</span>
          </div>
          <div class="card-actions">
            <button class="fav-btn ${fav ? 'active' : ''}" type="button" data-fav="${escapeAttr(skill.id)}" aria-pressed="${fav}">
              ${icon(fav ? 'starFilled' : 'star', 16)}<span>${fav ? '已收藏' : '收藏'}</span>
            </button>
            <a class="gh-link" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">
              ${icon('github', 16)}<span>GitHub</span>${icon('arrowUpRight', 13)}
            </a>
            <button class="blacklist-btn" type="button" data-blacklist="${escapeAttr(skill.id)}" title="加入黑名单，不再显示该项目">
              ${icon('shield', 16)}<span>黑名单</span>
            </button>
          </div>
        </div>

        <footer class="card-meta">
          <span class="meta-item">${icon('gitFork', 13)} ${fmt(skill.forks)}</span>
          <span class="meta-item">${icon('alert', 13)} ${fmt(skill.issues)} issues</span>
          <span class="meta-item">${icon('clock', 13)} 更新于 ${timeAgo(skill.pushedAt || skill.updatedAt)}</span>
          ${trend}
        </footer>
      </div>
    </article>
  `;
}

function radarBlips(skills) {
  const positions = [
    [62, 30], [38, 48], [70, 62], [30, 28], [55, 72], [78, 44]
  ];
  return skills.slice(0, 6).map((skill, index) => {
    const [x, y] = positions[index];
    return `<span class="radar-blip" style="--x:${x}%;--y:${y}%;animation-delay:${(index * 0.55).toFixed(2)}s" title="${escapeAttr(skill.name)}"></span>`;
  }).join('');
}

export function renderBoard(root, ctx) {
  const state = getState();
  const board = BOARD_MAP[viewState.board] || BOARDS[0];
  const data = getBoardData(board.id, viewState);
  const stats = getStats();
  const boardNewCount = data.all.filter((skill) => skill.isNew).length;
  const settings = state.settings;
  const isDiscover = board.id === 'discover';
  const pageSize = settings.pageSize === 'all' ? data.total : Number(settings.pageSize) || 24;
  const batchSize = Math.max(1, pageSize);
  const batch = isDiscover ? Math.max(0, Number(viewState.discoverBatch) || 0) : 0;
  const shownCount = isDiscover
    ? Math.min(data.total, (batch + 1) * batchSize)
    : Math.min(data.total, Math.max(pageSize, viewState.page * pageSize));
  const shown = isDiscover
    ? data.filtered.slice(batch * batchSize, shownCount)
    : data.filtered.slice(0, shownCount);
  const remaining = isDiscover ? Math.max(0, data.total - shownCount) : data.total - shown.length;
  const categories = getCategories();
  const hasFilters = viewState.category !== 'all' || viewState.query || viewState.newOnly;
  const searchMode = viewState.searchMode === 'github' ? 'github' : 'site';
  const searchValue = searchMode === 'github' ? viewState.githubQuery : viewState.query;
  const narrowScreen = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(max-width: 540px)').matches
    : false;
  const topRiser = stats.topRiser;
  const autoActive = autoTranslateEnabled() && data.all.some((skill) => needsTranslation(skill));

  const tabs = BOARDS.map((item) => `
    <a class="board-tab ${item.id === board.id ? 'active' : ''}" href="#/board/${item.id}" data-board-tab="${item.id}">
      ${icon(item.icon, 16)}<span>${item.name}</span>
    </a>
  `).join('');

  const categoryChips = `
    <button class="chip ${viewState.category === 'all' ? 'active' : ''}" data-category="all">全部 <b>${data.all.length}</b></button>
    ${categories.map((category) => `
      <button class="chip ${viewState.category === category.id ? 'active' : ''}" data-category="${escapeAttr(category.id)}" style="--tag:${escapeAttr(category.color)}">
        <i></i>${escapeHtml(category.name)} <b>${data.categoryCounts[category.id] || 0}</b>
      </button>
    `).join('')}
  `;

  const list = shown.length
    ? shown.map((skill) => skillCard(skill)).join('')
    : `<div class="empty-state">
        <div class="empty-orbit">${icon('radar', 44)}</div>
        <h3>没有匹配的技能</h3>
        <p>${viewState.newOnly ? '当前筛选条件下没有新面孔，试试清除筛选。' : '试试清除分类筛选，或者换一个关键词。'}</p>
        <button class="btn btn-primary" data-clear-filters>清除筛选</button>
      </div>`;

  const loadMore = isDiscover
    ? (() => {
      const hasPrev = batch > 0;
      const hasNext = remaining > 0;
      if (!hasPrev && !hasNext) {
        return data.total ? `<div class="list-end">今日共 ${data.total} 个待尝试项目</div>` : '';
      }
      return `<div class="load-more-wrap discover-pager">
        ${hasPrev ? `<button class="btn btn-ghost" data-discover-prev>${icon('arrowUp', 16)} 上一批</button>` : ''}
        ${hasNext ? `<button class="btn btn-primary" data-discover-next>${icon('refresh', 16)} 换一批（剩余 ${remaining}）</button>` : ''}
      </div>`;
    })()
    : remaining > 0
      ? `<div class="load-more-wrap"><button class="btn btn-ghost load-more" data-load-more>${icon('chevronDown', 16)} 显示更多（剩余 ${remaining}）</button></div>`
      : (data.total > 0 ? `<div class="list-end">已显示全部 ${data.total} 个技能</div>` : '');

  root.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow"><span class="live-dot"></span> DAILY SIGNAL <span class="sep">/</span> ${escapeHtml(stats.date || '')}</div>
        <h1>GitHub Skill <em>Radar</em></h1>
        <p>发现好用的 AI 技能</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="#/board/discover" data-browse-board>${icon('sparkles', 17)} 今日新发现</a>
          <button class="hero-new-tag ${viewState.newOnly ? 'active' : ''}" type="button" data-new-only aria-pressed="${viewState.newOnly}" title="只看最近加入的新面孔">
            ${icon('sparkles', 15)} <b>${boardNewCount}</b> 个新面孔
          </button>
        </div>
        <div class="hero-foot">
          <span>${icon('database', 14)} 收录 ${stats.total} 个技能</span>
          <span>${icon('layers', 14)} ${stats.categories} 个分类</span>
        </div>
      </div>
      <div class="radar-card">
        <div class="radar">
          <div class="radar-grid"></div>
          <div class="radar-ring r1"></div>
          <div class="radar-ring r2"></div>
          <div class="radar-ring r3"></div>
          <div class="radar-axis a1"></div>
          <div class="radar-axis a2"></div>
          <div class="radar-sweep"></div>
          ${radarBlips(data.all)}
          <span class="radar-core"></span>
        </div>
        <div class="radar-meta">
          <div><span>今日扫描</span><strong>${stats.total}</strong></div>
          <div><span>最强信号</span><strong class="accent">${topRiser ? `+${fmt(topRiser.starsToday || 0)}` : '—'}</strong></div>
        </div>
      </div>
    </section>

    <section class="board">
      <div class="board-head">
        <div class="board-tabs">${tabs}</div>
        <div class="board-caption">
          <span>${escapeHtml(board.desc)}</span>
          <span class="caption-dot">·</span>
          <span>更新于 ${timeAgo(stats.updatedAt)}</span>
          ${stats.estimated ? `<span class="est-pill" title="首次快照的今日增量与排名变化为估算值，下一次同步后自动校准">首次快照估算</span>` : ''}
        </div>
      </div>

      <div class="filter-bar">
        <div class="filter-top">
          <label class="search-box" for="skillSearch">
            ${icon('search', 18)}
            <input id="skillSearch" type="search" autocomplete="off" spellcheck="false" enterkeyhint="${searchMode === 'github' ? 'go' : 'search'}" placeholder="${searchMode === 'github' ? '输入关键词，回车跳转 GitHub 搜索…' : narrowScreen ? '搜索技能、仓库、分类…' : '搜索本站技能、仓库、分类、关键词…'}" value="${escapeAttr(searchValue)}" />
            <kbd>${searchMode === 'github' ? '↵' : '/'}</kbd>
          </label>
          <div class="seg-group search-mode" role="group" aria-label="搜索范围">
            <button class="seg ${searchMode === 'site' ? 'active' : ''}" type="button" data-search-mode="site" aria-pressed="${searchMode === 'site'}">${icon('search', 14)} 本站搜索</button>
            <button class="seg ${searchMode === 'github' ? 'active' : ''}" type="button" data-search-mode="github" aria-pressed="${searchMode === 'github'}" title="输入关键词后按 Enter 跳转 GitHub 仓库搜索">${icon('github', 14)} GitHub 搜索 ${icon('arrowUpRight', 12)}</button>
          </div>
        </div>
        <div class="filter-bottom">
          <div class="chip-wrap" role="group" aria-label="分类筛选">${categoryChips}</div>
          <div class="filter-tools">
            ${hasFilters ? `<button class="clear-filters" data-clear-filters>${icon('close', 13)} 清除</button>` : ''}
          </div>
        </div>
      </div>

      <div class="list-head">
        <div class="result-count">
          ${isDiscover
            ? `<strong>${data.total}</strong> 个待尝试 <span class="muted">· 第 ${batch + 1} 批 · 显示 ${shown.length} 个</span>`
            : `<strong>${data.total}</strong> ${viewState.newOnly ? '个新面孔' : '个结果'} <span class="muted">· 显示 ${shown.length} 个</span>`}
        </div>
        <div class="list-hint">
          ${icon('info', 13)}
          <span>${isDiscover ? '收藏或拉黑后会从队列消失，明天自动换新的一批' : '点击标题跳转 GitHub，复制安装指令粘贴到智能体即可试用'}</span>
          <span id="autoTranslateStatus" class="auto-translate-status"${autoActive ? '' : ' hidden'}>AI 自动翻译中…</span>
        </div>
      </div>

      <div class="skill-list">${list}</div>
      ${loadMore}

      <div class="trend-popover" id="trendPopover" role="dialog" aria-label="星标趋势预览" hidden>
        <div class="trend-pop-head">
          <strong class="trend-pop-title">星标趋势</strong>
          <a class="trend-pop-link" href="#" target="_blank" rel="noopener noreferrer">完整趋势 ${icon('arrowUpRight', 12)}</a>
        </div>
        <div class="trend-pop-body">
          <div class="trend-pop-loading">正在加载趋势图…</div>
          <img class="trend-pop-img" alt="" decoding="async" hidden />
          <div class="trend-pop-fallback" hidden>趋势图加载失败，点击「趋势」打开完整图表。</div>
        </div>
        <div class="trend-pop-foot">数据来自 Star History · 基于 GitHub 星标历史</div>
      </div>
    </section>
  `;

  bindBoardEvents(root, ctx, data);

  if (autoActive) {
    scheduleAutoEnrich([...shown, ...data.all], {
      onUpdate: (id, result) => patchTranslatedCard(root, id, result),
      onStatus: (status) => updateAutoTranslateStatus(root, status)
    });
  }

  if (viewState.focus?.id) {
    const input = root.querySelector(`#${viewState.focus.id}`);
    if (input) {
      input.focus();
      const pos = viewState.focus.pos;
      if (typeof pos === 'number' && input.setSelectionRange) {
        try { input.setSelectionRange(pos, pos); } catch { /* ignore */ }
      }
    }
    viewState.focus = null;
  }
}

function patchTranslatedCard(root, id, result) {
  const card = Array.from(root.querySelectorAll('.skill-card'))
    .find((el) => el.dataset.skillId === id);
  if (!card) return;

  const description = card.querySelector('.skill-desc');
  if (description && result.descriptionZh) {
    description.textContent = clampText(result.descriptionZh, 200);
    description.removeAttribute('title');
  }

  const reason = card.querySelector('.reason-box p');
  if (reason && result.reasonZh) {
    reason.textContent = clampText(result.reasonZh, 100);
    reason.removeAttribute('title');
  }

  if (result.category) {
    const meta = getCategories().find((category) => category.id === result.category);
    if (meta) {
      card.style.setProperty('--cat', meta.color);
      const tag = card.querySelector('.tag.cat');
      if (tag) {
        tag.style.setProperty('--tag', meta.color);
        tag.innerHTML = `<i></i>${escapeHtml(meta.name)}`;
      }
    }
  }
}

function updateAutoTranslateStatus(root, status) {
  if (!status) return;
  const el = root.querySelector('#autoTranslateStatus');
  if (!el) return;
  if (status.running) {
    el.hidden = false;
    el.textContent = `AI 自动翻译中 · 剩 ${status.remaining} 条`;
    return;
  }
  if (status.halted) {
    el.hidden = false;
    el.textContent = 'AI 自动翻译已暂停';
    return;
  }
  if (status.done) {
    el.hidden = false;
    el.textContent = `AI 本次已翻译 ${status.done} 条`;
    return;
  }
  el.hidden = true;
}

function trendPageUrl(repo) {
  const [owner, name] = String(repo || '').split('/');
  if (!owner || !name) return '';
  return `https://star-history.com/#${owner}/${name}&Date`;
}

function trendImageUrl(repo) {
  const [owner, name] = String(repo || '').split('/');
  if (!owner || !name) return '';
  return `https://api.star-history.com/svg?repos=${encodeURIComponent(owner)}/${encodeURIComponent(name)}&type=Date`;
}

function bindTrendPopover(root) {
  const pop = root.querySelector('#trendPopover');
  if (!pop) return;
  const title = pop.querySelector('.trend-pop-title');
  const link = pop.querySelector('.trend-pop-link');
  const img = pop.querySelector('.trend-pop-img');
  const loading = pop.querySelector('.trend-pop-loading');
  const fallback = pop.querySelector('.trend-pop-fallback');
  let active = null;
  let hideTimer = 0;
  let loadToken = 0;

  const hide = () => {
    window.clearTimeout(hideTimer);
    if (active) active.setAttribute('aria-expanded', 'false');
    active = null;
    pop.hidden = true;
  };
  const scheduleHide = () => {
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(hide, 180);
  };
  const cancelHide = () => window.clearTimeout(hideTimer);

  const positionPopover = (trigger) => {
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(420, window.innerWidth - 24);
    pop.style.width = `${width}px`;
    const height = pop.offsetHeight;
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const gap = 10;
    const spaceAbove = rect.top - gap - 12;
    const spaceBelow = window.innerHeight - rect.bottom - gap - 12;
    const placeAbove = spaceAbove >= height || (spaceBelow < height && spaceAbove > spaceBelow);
    let top = placeAbove ? rect.top - gap - height : rect.bottom + gap;
    top = Math.max(12, Math.min(top, window.innerHeight - height - 12));
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    pop.style.transform = 'none';
  };

  const show = (trigger) => {
    cancelHide();
    const repo = trigger.dataset.trendRepo || '';
    const name = trigger.dataset.trendName || repo;
    active = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    title.textContent = `${name} · 星标趋势`;
    link.href = trendPageUrl(repo);
    pop.setAttribute('aria-label', `${name} 的星标趋势预览`);
    img.alt = `${name} 的星标趋势图`;

    const src = trendImageUrl(repo);
    const token = ++loadToken;
    if (img.getAttribute('src') === src && img.complete && img.naturalWidth) {
      loading.hidden = true;
      fallback.hidden = true;
      img.hidden = false;
    } else {
      img.hidden = true;
      fallback.hidden = true;
      loading.hidden = false;
      img.onload = () => {
        if (token !== loadToken) return;
        loading.hidden = true;
        fallback.hidden = true;
        img.hidden = false;
        if (active) positionPopover(active);
      };
      img.onerror = () => {
        if (token !== loadToken) return;
        loading.hidden = true;
        img.hidden = true;
        fallback.hidden = false;
        if (active) positionPopover(active);
      };
      if (src) {
        img.src = src;
      } else {
        loading.hidden = true;
        fallback.hidden = false;
      }
    }

    pop.hidden = false;
    pop.style.visibility = 'hidden';
    positionPopover(trigger);
    pop.style.visibility = 'visible';
  };

  root.querySelectorAll('[data-trend-repo]').forEach((trigger) => {
    trigger.addEventListener('mouseenter', () => show(trigger));
    trigger.addEventListener('focus', () => show(trigger));
    trigger.addEventListener('mouseleave', scheduleHide);
    trigger.addEventListener('blur', scheduleHide);
    trigger.addEventListener('click', () => {
      const repo = trigger.dataset.trendRepo || '';
      if (window.matchMedia?.('(hover: hover)')?.matches) {
        window.open(trendPageUrl(repo), '_blank', 'noopener,noreferrer');
        return;
      }
      if (active === trigger && !pop.hidden) hide();
      else show(trigger);
    });
  });

  pop.addEventListener('mouseenter', cancelHide);
  pop.addEventListener('mouseleave', scheduleHide);
  pop.addEventListener('focusin', cancelHide);
  pop.addEventListener('focusout', scheduleHide);
}

function bindBoardEvents(root, ctx, data) {
  const rerender = () => ctx.onChange();

  root.querySelectorAll('[data-category]').forEach((button) => {
    button.addEventListener('click', () => {
      viewState.category = button.dataset.category;
      viewState.page = 1;
      viewState.discoverBatch = 0;
      viewState.focus = null;
      rerender();
    });
  });

  root.querySelector('[data-new-only]')?.addEventListener('click', () => {
    const next = !viewState.newOnly;
    viewState.newOnly = next;
    if (next) {
      viewState.category = 'all';
      viewState.platform = 'all';
      viewState.query = '';
      viewState.onlyFavorites = false;
    }
    viewState.page = 1;
    viewState.discoverBatch = 0;
    viewState.focus = null;
    rerender();
    if (next) {
      requestAnimationFrame(() => {
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        root.querySelector('.board')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      });
    }
  });

  const browse = root.querySelector('[data-browse-board]');
  if (browse) {
    browse.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const sameBoard = browse.getAttribute('href') === window.location.hash;
      if (!viewState.newOnly && !(sameBoard && viewState.discoverBatch > 0)) return;
      viewState.newOnly = false;
      viewState.page = 1;
      viewState.discoverBatch = 0;
      viewState.focus = null;
      if (sameBoard) {
        event.preventDefault();
        rerender();
      }
    });
  }

  root.querySelectorAll('[data-search-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      const next = button.dataset.searchMode === 'github' ? 'github' : 'site';
      if (next === viewState.searchMode) return;
      const input = root.querySelector('#skillSearch');
      const currentValue = input ? input.value : '';
      if (next === 'github') {
        viewState.githubQuery = currentValue;
      } else {
        viewState.query = currentValue;
      }
      viewState.searchMode = next;
      viewState.page = 1;
      viewState.discoverBatch = 0;
      viewState.focus = { id: 'skillSearch', pos: currentValue.length };
      rerender();
    });
  });

  root.querySelectorAll('[data-clear-filters]').forEach((button) => {
    button.addEventListener('click', () => {
      viewState.category = 'all';
      viewState.platform = 'all';
      viewState.query = '';
      viewState.githubQuery = '';
      viewState.onlyFavorites = false;
      viewState.newOnly = false;
      viewState.page = 1;
      viewState.discoverBatch = 0;
      viewState.focus = null;
      rerender();
    });
  });

  const search = root.querySelector('#skillSearch');
  if (search) {
    const run = debounce(() => {
      if (viewState.searchMode === 'github') return;
      viewState.query = search.value.trim();
      viewState.page = 1;
      viewState.discoverBatch = 0;
      viewState.focus = { id: 'skillSearch', pos: search.selectionStart };
      rerender();
    }, 140);
    search.addEventListener('input', () => {
      if (viewState.searchMode === 'github') {
        viewState.githubQuery = search.value;
        return;
      }
      run();
    });
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && viewState.searchMode === 'github') {
        event.preventDefault();
        const query = search.value.trim() || 'AI skills';
        window.open(`https://github.com/search?q=${encodeURIComponent(query)}&type=repositories`, '_blank', 'noopener,noreferrer');
        return;
      }
      if (event.key === 'Escape') {
        search.value = '';
        if (viewState.searchMode === 'github') {
          viewState.githubQuery = '';
          viewState.focus = { id: 'skillSearch', pos: 0 };
          rerender();
        } else {
          viewState.query = '';
          viewState.page = 1;
          viewState.discoverBatch = 0;
          viewState.focus = { id: 'skillSearch', pos: 0 };
          rerender();
        }
      }
    });
  }

  const loadMore = root.querySelector('[data-load-more]');
  if (loadMore) {
    loadMore.addEventListener('click', () => {
      viewState.page += 1;
      rerender();
    });
  }

  const nextBatch = root.querySelector('[data-discover-next]');
  if (nextBatch) {
    nextBatch.addEventListener('click', () => {
      viewState.discoverBatch = (Number(viewState.discoverBatch) || 0) + 1;
      rerender();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  const prevBatch = root.querySelector('[data-discover-prev]');
  if (prevBatch) {
    prevBatch.addEventListener('click', () => {
      viewState.discoverBatch = Math.max(0, (Number(viewState.discoverBatch) || 0) - 1);
      rerender();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  root.querySelectorAll('[data-open-admin]').forEach((button) => {
    button.addEventListener('click', () => ctx.openAdmin());
  });

  root.querySelectorAll('[data-fav]').forEach((button) => {
    button.addEventListener('click', () => {
      const skill = data.all.find((item) => item.id === button.dataset.fav);
      if (!skill) return;
      const result = toggleFavorite(skill);
      toast(
        result.favorited ? '已加入收藏' : '已取消收藏',
        result.favorited ? 'success' : 'info',
        result.favorited ? `收藏夹中共 ${result.total} 个技能，可在顶部「收藏数量」中查看` : ''
      );
    });
  });

  root.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const skill = data.all.find((item) => item.id === button.dataset.copy);
      if (!skill) return;
      const ok = await copyText(skill.install);
      if (!ok) {
        toast('复制失败', 'error', '请手动选中代码块复制');
        return;
      }
      recordInstall(skill.id);
      button.classList.add('copied');
      button.innerHTML = `${icon('check', 14)}<span>已复制</span>`;
      window.setTimeout(() => {
        button.classList.remove('copied');
        button.innerHTML = `${icon('copy', 14)}<span>复制</span>`;
      }, 1800);
      toast('安装指令已复制', 'success', '粘贴到智能体对话中即可安装');
    });
  });

  root.querySelectorAll('[data-blacklist]').forEach((button) => {
    button.addEventListener('click', async () => {
      const skill = data.all.find((item) => item.id === button.dataset.blacklist);
      if (!skill) return;
      const ok = await confirmDialog({
        title: '加入黑名单',
        message: `确定将 ${skill.repo} 加入黑名单？加入后本站不再显示该项目，可在管理后台移除。`,
        confirmText: '加入黑名单',
        danger: true
      });
      if (!ok) return;
      try {
        addBlacklist('repos', skill.repo);
        removeFavorite(skill.id, { silent: true });
        toast('已加入黑名单', 'success', `${skill.repo} 已从榜单隐藏，可在管理后台「黑名单」中查看`);
      } catch (error) {
        toast('加入失败', 'error', error.message);
      }
    });
  });

  bindTrendPopover(root);
}
