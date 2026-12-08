import { CATEGORIES, PLATFORMS } from './taxonomy.js?v=20261127q';

function normalizeBase(baseUrl) {
  return String(baseUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
}

function buildHeaders(config) {
  const headers = { 'Content-Type': 'application/json' };
  if (config.apiKey && config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }
  return headers;
}

async function doRequest(config, payload, { timeout = 60000, signal } = {}) {
  const base = normalizeBase(config.baseUrl);
  if (!base) throw new Error('请先填写 Base URL（例如 https://api.openai.com/v1）');
  if (!config.model) throw new Error('请先填写模型名称');

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      // 非 JSON 响应，保留原文用于报错
    }
    return { response, text, json };
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('请求超时或被取消');
    throw new Error(`无法连接大模型服务：${error.message}`);
  } finally {
    window.clearTimeout(timer);
  }
}

// 推理模型有时会把 think 标签留在 content 里（例如 `OK</think`>OK`），
// 统一剥掉完整推理块和残留标签，避免污染测试结果和 JSON 解析。
function stripReasoning(text) {
  let out = String(text || '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
  // 残留的闭合标签：标签之后才是最终答案，例如 `OK</think`>OK`
  const strayClose = /<\/think(?:ing)?[^>]{0,4}>/i;
  if (strayClose.test(out)) {
    const parts = out.split(/<\/think(?:ing)?[^>]{0,4}>/i);
    out = parts[parts.length - 1];
  }
  return out.replace(/<\/?think(?:ing)?[^>]{0,4}>/gi, '').trim();
}

function extractContent(json) {
  const message = json?.choices?.[0]?.message;
  const content = message?.content;
  if (typeof content === 'string') return stripReasoning(content);
  if (Array.isArray(content)) {
    return stripReasoning(content.map((part) => (typeof part === 'string' ? part : part?.text || '')).join(''));
  }
  if (typeof json?.output_text === 'string') return stripReasoning(json.output_text);
  return '';
}

function errorFromResponse({ response, text, json }) {
  const apiMessage = json?.error?.message || json?.message || text || '';
  const status = response.status;
  if (status === 401) return '鉴权失败（401）：API Key 不正确或没有权限';
  if (status === 402) return `账户余额不足（402）：Key 本身有效，但账户没有可用额度。请到服务商控制台充值或开通计费后再试。${apiMessage ? ` ${String(apiMessage).slice(0, 180)}` : ''}`;
  if (status === 403) return `没有权限（403）：Key 可能未开通该模型，或模型需要单独申请。${apiMessage ? ` ${String(apiMessage).slice(0, 180)}` : ''}`;
  if (status === 404) return `接口不存在（404）：请检查 Base URL 是否包含 /v1，以及模型名是否正确。${apiMessage ? ` ${String(apiMessage).slice(0, 180)}` : ''}`;
  if (status === 429) return '请求过于频繁（429）：请稍后再试或检查额度';
  return `大模型请求失败（${status}）${apiMessage ? `：${String(apiMessage).slice(0, 240)}` : ''}`;
}

function emptyContentError(json) {
  const finish = json?.choices?.[0]?.finish_reason;
  if (finish === 'length') {
    return '模型返回了空内容：输出预算被推理过程用完。推理模型（如 Nex-N2.6、o 系列）需要更大的 max_tokens，或改用非推理模型。';
  }
  return '模型返回了空内容';
}

export async function chatCompletion(config, messages, { json = false, maxTokens = 800, timeout = 60000, signal } = {}) {
  const payload = {
    model: config.model,
    messages,
    temperature: 0.2,
    max_tokens: maxTokens
  };
  if (json) payload.response_format = { type: 'json_object' };

  let result = await doRequest(config, payload, { timeout, signal });
  if (!result.response.ok && json && [400, 422].includes(result.response.status)) {
    // 部分兼容端点不支持 response_format，去掉后重试一次
    delete payload.response_format;
    result = await doRequest(config, payload, { timeout, signal });
  }
  if (!result.response.ok) throw new Error(errorFromResponse(result));
  const content = extractContent(result.json);
  if (!content) throw new Error(emptyContentError(result.json));
  return content;
}

export async function testConnection(config) {
  const content = await chatCompletion(
    config,
    [
      { role: 'system', content: '你是一个连接测试助手。' },
      { role: 'user', content: '只回复两个字符：OK' }
    ],
    { json: false, maxTokens: 400, timeout: 60000 }
  );
  return content.trim().slice(0, 80);
}

export function categoryPromptList() {
  return CATEGORIES.map((c) => `${c.id}=${c.name}`).join('，');
}

export function buildSkillPrompt(skill) {
  const platformList = Object.values(PLATFORMS).map((p) => `${p.id}=${p.name}`).join('，');
  return `你是「GitHub Skill Radar」的中文编辑，负责把 GitHub 上的 AI 技能项目介绍给中文开发者。
请阅读仓库信息，输出一个 JSON 对象，不要输出 Markdown、代码围栏或任何解释。

字段要求：
- descriptionZh：不超过 200 个汉字，建议 40–90 字。说明它是什么、解决什么问题、怎么用。保留品牌名、产品名和命令。
- reasonZh：不超过 100 个汉字，建议 30–70 字。说明它为什么值得上榜（例如官方背景、稀缺能力、成本优化、跨客户端兼容、工程完整度），不要编造具体增长数字。
- category：只能从下面的固定分类中选一个，禁止新建分类：
  ${categoryPromptList()}
- platform：只能从 ${platformList} 中选一个。只有明确只支持某一个客户端时才选专属，否则选 universal。

如果信息不足，请基于仓库名、描述和 topics 做保守判断，不要编造功能。

仓库：${skill.repo}
原始描述：${skill.description || '（无）'}
Topics：${(skill.topics || []).join(', ') || '（无）'}
主语言：${skill.language || '未知'}
星标：${skill.stars}
今日新增：${skill.starsToday ?? '未知'}
当前分类：${skill.category}
当前平台：${skill.platform}`;
}

export function parseJsonObject(content) {
  let text = String(content || '').trim();
  text = text.replace(/^\uFEFF/, '');
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('模型没有返回 JSON 对象');
  const raw = text.slice(start, end + 1);
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`模型返回的 JSON 无法解析：${error.message}`);
  }
}

export async function enrichSkill(config, skill, { signal } = {}) {
  const prompt = buildSkillPrompt(skill);
  let content = await chatCompletion(
    config,
    [
      { role: 'system', content: '你只输出严格合法的 JSON 对象，不添加任何额外文本。' },
      { role: 'user', content: prompt }
    ],
    { json: true, maxTokens: 1600, timeout: 90000, signal }
  );

  let parsed;
  try {
    parsed = parseJsonObject(content);
  } catch (firstError) {
    content = await chatCompletion(
      config,
      [
        { role: 'system', content: '你只输出严格合法的 JSON 对象。' },
        { role: 'user', content: `${prompt}\n\n上一次输出无法解析。请只输出 JSON，键名必须为 descriptionZh、reasonZh、category、platform。` }
      ],
      { json: true, maxTokens: 1600, timeout: 90000, signal }
    );
    try {
      parsed = parseJsonObject(content);
    } catch {
      throw firstError;
    }
  }

  const categoryIds = new Set(CATEGORIES.map((c) => c.id));
  const platformIds = new Set(Object.keys(PLATFORMS));
  const descriptionZh = String(parsed.descriptionZh || '').trim();
  const reasonZh = String(parsed.reasonZh || '').trim();
  if (descriptionZh.length < 8) throw new Error('模型返回的中文简介过短');
  if (reasonZh.length < 6) throw new Error('模型返回的上榜理由过短');

  return {
    descriptionZh: descriptionZh.slice(0, 200),
    reasonZh: reasonZh.slice(0, 100),
    category: categoryIds.has(parsed.category) ? parsed.category : skill.category,
    platform: platformIds.has(parsed.platform) ? parsed.platform : skill.platform
  };
}

export async function enrichSkills(config, skills, { onProgress, signal } = {}) {
  const results = [];
  const errors = [];
  for (let index = 0; index < skills.length; index += 1) {
    if (signal?.aborted) break;
    const skill = skills[index];
    onProgress?.({ index, total: skills.length, skill, status: 'running' });
    try {
      const result = await enrichSkill(config, skill, { signal });
      results.push({ id: skill.id, ...result });
      onProgress?.({ index, total: skills.length, skill, status: 'ok', result });
    } catch (error) {
      errors.push({ id: skill.id, repo: skill.repo, message: error.message });
      onProgress?.({ index, total: skills.length, skill, status: 'error', error: error.message });
    }
  }
  return { results, errors };
}
