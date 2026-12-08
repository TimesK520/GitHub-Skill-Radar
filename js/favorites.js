import { FAVORITE_STATUS, FAVORITE_STATUS_MAP, INSTALL_NOTES } from './config.js?v=20261127q';
import { getAllSkills, getFavoriteItems, getVisibleSkills } from './data.js?v=20261127q';
import { buildAgentInstallPrompt } from './taxonomy.js?v=20261127q';
import {
  addBlacklist,
  exportFavorites,
  getState,
  importFavorites,
  recordInstall,
  removeFavorite,
  setFavoriteNote,
  setFavoriteStatus
} from './store.js?v=20261127q';
import {
  clampText,
  confirmDialog,
  copyText,
  debounce,
  download,
  escapeAttr,
  escapeHtml,
  fmt,
  icon,
  readJsonFile,
  safeUrl,
  timeAgo,
  toast
} from './ui.js?v=20261127q';
import { resetFilters, viewState } from './view-state.js?v=20261127q';

function statusChip(status) {
  const meta = FAVORITE_STATUS_MAP[status] || FAVORITE_STATUS[0];
  return `<span class="status-pill" style="--tag:${meta.color}"><i></i>${meta.name}</span>`;
}

function favoriteCard(item) {
  const skill = item.skill;
  const category = skill.categoryMeta || { name: '其他', color: '#94a3b8' };
  const url = safeUrl(skill.url || item.url);
  const install = skill.install || buildAgentInstallPrompt({ repo: item.repo, name: skill.name, url: skill.url || item.url });
  const installKind = skill.installKind || item.installKind || 'agent';
  const note = item.note || '';
  const description = clampText(skill.descriptionZh || item.descriptionZh || '暂无中文简介', 200);

  return `
    <article class="fav-card ${item.missing ? 'missing' : ''}" data-id="${escapeAttr(item.id)}" style="--cat:${escapeAttr(category.color)}">
      <div class="fav-main">
        <div class="fav-top">
          <div class="title-block">
            <div class="title-line">
              <a class="skill-title" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(skill.name)}</a>
              ${statusChip(item.status)}
              ${item.missing ? '<span class="badge badge-warn">已从榜单移除</span>' : ''}
            </div>
            <div class="repo-line">${escapeHtml(item.repo)}</div>
          </div>
          <div class="fav-stars">${icon('starFilled', 15)} ${fmt(skill.stars || item.stars)}</div>
        </div>

        <div class="tag-row">
          <span class="tag cat" style="--tag:${escapeAttr(category.color)}"><i></i>${escapeHtml(category.name)}</span>
          <span class="tag muted">${icon('clock', 12)} 收藏于 ${timeAgo(item.addedAt)}</span>
        </div>

        <p class="skill-desc">${escapeHtml(description)}</p>

        <div class="install-code fav-install">
          <span class="prompt">AI</span>
          <code title="${escapeAttr(install)}">${escapeHtml(install)}</code>
          <button class="copy-btn" type="button" data-copy="${escapeAttr(item.id)}">${icon('copy', 14)}<span>复制</span></button>
        </div>
        <span class="install-note">${escapeHtml(INSTALL_NOTES[installKind] || INSTALL_NOTES.agent || INSTALL_NOTES.skill)}</span>
      </div>

      <aside class="fav-side">
        <label class="field compact">
          <span>测试状态</span>
          <select data-status="${escapeAttr(item.id)}">
            ${FAVORITE_STATUS.map((status) => `<option value="${status.id}" ${status.id === item.status ? 'selected' : ''}>${status.name}</option>`).join('')}
          </select>
        </label>
        <label class="field compact grow">
          <span>测试笔记 <em class="save-state" data-save-state="${escapeAttr(item.id)}"></em></span>
          <textarea rows="4" data-note="${escapeAttr(item.id)}" placeholder="记录坑点、适用场景、和哪个客户端配合最好…">${escapeHtml(note)}</textarea>
        </label>
        <div class="fav-actions">
          <a class="btn btn-ghost btn-sm" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">${icon('github', 14)} 仓库</a>
          <button class="btn btn-ghost btn-sm danger-text" type="button" data-remove="${escapeAttr(item.id)}">${icon('trash', 14)} 移除</button>
        </div>
      </aside>
    </article>
  `;
}

export function renderFavorites(root, ctx) {
  const all = getFavoriteItems(viewState.favSort);
  const counts = Object.fromEntries(FAVORITE_STATUS.map((status) => [status.id, all.filter((item) => item.status === status.id).length]));
  const filtered = viewState.favStatus === 'all' ? all : all.filter((item) => item.status === viewState.favStatus);
  const todo = counts.todo || 0;
  const passed = counts.passed || 0;
  const blacklistHidden = getAllSkills().length - getVisibleSkills().length;

  const statusTabs = `
    <button class="chip ${viewState.favStatus === 'all' ? 'active' : ''}" data-fav-status="all">全部 <b>${all.length}</b></button>
    ${FAVORITE_STATUS.map((status) => {
      const isBlacklist = status.id === 'dropped';
      const count = isBlacklist ? blacklistHidden : counts[status.id] || 0;
      const active = !isBlacklist && viewState.favStatus === status.id;
      return `
      <button class="chip ${active ? 'active' : ''}" data-fav-status="${status.id}" style="--tag:${status.color}" ${isBlacklist ? 'title="打开黑名单管理"' : ''}>
        <i></i>${status.name} <b>${count}</b>
      </button>
    `;
    }).join('')}
  `;

  const list = filtered.length
    ? filtered.map(favoriteCard).join('')
    : `<div class="empty-state fav-empty">
        <div class="empty-orbit">${icon('bookmark', 42)}</div>
        <h3>${all.length ? '这个状态下还没有技能' : '收藏夹还是空的'}</h3>
        <p>${all.length ? '切换一个状态看看，或者继续去榜单挖掘。' : '在榜单里点一下星标，就能把心动的技能收进来，等有空再测试。'}</p>
        <a class="btn btn-primary" href="#/board/discover">${icon('sparkles', 16)} 去发现新技能</a>
      </div>`;

  root.innerHTML = `
    <section class="fav-hero">
      <div>
        <div class="eyebrow"><span class="live-dot"></span> YOUR COLLECTION <span class="sep">/</span> LOCAL ONLY</div>
        <h1>我的收藏</h1>
        <p>先把心动技能收进来，等有空再逐个测试。收藏、状态和笔记只保存在本机浏览器，不会上传到任何服务器。</p>
      </div>
      <div class="fav-stat-grid">
        <div class="fav-stat"><strong>${all.length}</strong><span>已收藏</span></div>
        <div class="fav-stat"><strong>${todo}</strong><span>待测试</span></div>
        <div class="fav-stat"><strong>${passed}</strong><span>已通过</span></div>
      </div>
    </section>

    <section class="fav-toolbar">
      <div class="chip-scroll">${statusTabs}</div>
      <div class="toolbar-actions">
        <select id="favSort" class="select-inline" aria-label="收藏排序">
          <option value="recent" ${viewState.favSort === 'recent' ? 'selected' : ''}>最近收藏</option>
          <option value="stars" ${viewState.favSort === 'stars' ? 'selected' : ''}>星标最多</option>
          <option value="name" ${viewState.favSort === 'name' ? 'selected' : ''}>名称 A–Z</option>
        </select>
        <button class="btn btn-ghost btn-sm" data-export-favs>${icon('download', 15)} 导出</button>
        <button class="btn btn-ghost btn-sm" data-import-favs>${icon('upload', 15)} 导入</button>
      </div>
    </section>

    <div class="fav-list">${list}</div>
  `;

  bindFavorites(root, ctx, all);
}

function bindFavorites(root, ctx, all) {
  root.querySelectorAll('[data-fav-status]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.favStatus === 'dropped') {
        ctx.openAdmin('blacklist');
        return;
      }
      viewState.favStatus = button.dataset.favStatus;
      ctx.onChange();
    });
  });

  const sort = root.querySelector('#favSort');
  if (sort) {
    sort.addEventListener('change', () => {
      viewState.favSort = sort.value;
      ctx.onChange();
    });
  }

  root.querySelectorAll('[data-status]').forEach((select) => {
    select.addEventListener('change', () => {
      const id = select.dataset.status;
      if (select.value === 'dropped') {
        const item = all.find((entry) => entry.id === id);
        if (!item) return;
        try {
          addBlacklist('repos', item.repo);
          removeFavorite(id, { silent: true });
        } catch (error) {
          toast('移入黑名单失败', 'error', error.message);
          select.value = item.status;
          return;
        }
        toast('已移入黑名单', 'success', `${item.repo} 已从收藏夹移除`);
        ctx.openAdmin('blacklist');
        return;
      }
      setFavoriteStatus(id, select.value);
      toast(`状态已更新为「${FAVORITE_STATUS_MAP[select.value]?.name || select.value}」`, 'success');
    });
  });

  root.querySelectorAll('[data-note]').forEach((textarea) => {
    const id = textarea.dataset.note;
    const saveState = root.querySelector(`[data-save-state="${id}"]`);
    const save = debounce(() => {
      setFavoriteNote(id, textarea.value, { silent: true });
      if (saveState) saveState.textContent = '已保存';
      window.setTimeout(() => {
        if (saveState) saveState.textContent = '';
      }, 1400);
    }, 320);
    textarea.addEventListener('input', () => {
      if (saveState) saveState.textContent = '保存中…';
      save();
    });
  });

  root.querySelectorAll('[data-remove]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.remove;
      const item = all.find((entry) => entry.id === id);
      const ok = await confirmDialog({
        title: '移除收藏？',
        message: `「${item?.skill?.name || id}」会从收藏夹中删除，测试笔记也会一起消失，并回到榜单列表。`,
        confirmText: '移除',
        danger: true
      });
      if (!ok) return;
      removeFavorite(id, { silent: true });
      resetFilters();
      toast('已从收藏夹移除，已返回榜单', 'info');
      const board = viewState.board || getState().settings.board || 'discover';
      window.location.hash = `#/board/${board}`;
    });
  });

  root.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const item = all.find((entry) => entry.id === button.dataset.copy);
      if (!item) return;
      const command = item.skill.install || buildAgentInstallPrompt({ repo: item.repo, name: item.skill.name, url: item.skill.url || item.url });
      const ok = await copyText(command);
      if (!ok) {
        toast('复制失败', 'error');
        return;
      }
      recordInstall(item.id);
      button.classList.add('copied');
      button.innerHTML = `${icon('check', 14)}<span>已复制</span>`;
      window.setTimeout(() => {
        button.classList.remove('copied');
        button.innerHTML = `${icon('copy', 14)}<span>复制</span>`;
      }, 1800);
      toast('安装指令已复制', 'success');
    });
  });

  const exportBtn = root.querySelector('[data-export-favs]');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const payload = exportFavorites();
      download(`skill-radar-favorites-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
      toast(`已导出 ${payload.count} 个收藏`, 'success');
    });
  }

  const importBtn = root.querySelector('[data-import-favs]');
  if (importBtn) {
    importBtn.addEventListener('click', async () => {
      try {
        const { data } = await readJsonFile();
        const added = importFavorites(data);
        toast(added ? `已导入 ${added} 个收藏` : '没有新的收藏可导入', added ? 'success' : 'info');
      } catch (error) {
        toast('导入失败', 'error', error.message);
      }
    });
  }
}
