const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

async function fetchWithTimeout(url, options, timeout = 45000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 用 GitHub GraphQL 批量刷新星标。
 * 只向 api.github.com 发送请求，Token 仅保存在本机浏览器。
 */
export async function refreshStars(token, skills, onProgress) {
  if (!token || !token.trim()) throw new Error('请先在「数据源」中填写 GitHub Token');
  const valid = skills.filter((s) => /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(s.repo || ''));
  if (!valid.length) throw new Error('没有可刷新的仓库');

  const groups = chunk(valid, 40);
  const result = {};
  let done = 0;

  for (const group of groups) {
    const aliases = group.map((skill, index) => {
      const [owner, name] = skill.repo.split('/');
      return `r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { stargazerCount forkCount updatedAt }`;
    }).join('\n');

    const response = await fetchWithTimeout(GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `bearer ${token.trim()}`,
        'Content-Type': 'application/json',
        'User-Agent': 'skill-radar'
      },
      body: JSON.stringify({ query: `query {\n${aliases}\n}` })
    });

    if (response.status === 401) throw new Error('GitHub Token 无效或已过期（401）');
    if (response.status === 403) throw new Error('GitHub API 拒绝请求（403），可能是 Token 权限不足或触发限流');
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`GitHub 请求失败（${response.status}）${text ? `：${text.slice(0, 180)}` : ''}`);
    }

    const json = await response.json();
    if (json.errors?.length && !json.data) {
      throw new Error(`GitHub GraphQL 错误：${json.errors.map((e) => e.message).join('; ').slice(0, 240)}`);
    }

    group.forEach((skill, index) => {
      const node = json.data?.[`r${index}`];
      if (!node) return;
      result[skill.id] = {
        stars: node.stargazerCount,
        forks: node.forkCount,
        updatedAt: node.updatedAt
      };
    });

    done += group.length;
    onProgress?.({ done, total: valid.length });
  }

  return result;
}

/**
 * 用 GitHub Search API 抓取候选技能（浏览器端可选能力）。
 * 返回去重后的仓库列表。
 */
export async function searchSkills(token, { topics = [], minStars = 80, perPage = 30, signal } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'skill-radar'
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const queries = [
    ...topics.map((topic) => `topic:${topic}`),
    '"agent skills" in:name,description',
    '"claude skills" in:name,description',
    'skill agent in:name,description'
  ];

  const map = new Map();
  for (const query of queries) {
    const q = `${query} stars:>=${minStars} archived:false`;
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${perPage}`;
    const response = await fetchWithTimeout(url, { headers, signal }, 30000);
    if (!response.ok) {
      if (response.status === 403) throw new Error('GitHub Search 限流（403），请稍后再试或填写 Token');
      throw new Error(`GitHub Search 失败（${response.status}）`);
    }
    const json = await response.json();
    for (const repo of json.items || []) {
      if (!repo?.full_name || repo.archived || repo.fork) continue;
      if (!map.has(repo.full_name)) map.set(repo.full_name, repo);
    }
  }
  return Array.from(map.values());
}
