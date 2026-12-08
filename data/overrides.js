/* 人工校正文件（可选）。
 *
 * 管理后台「备份」页可以导出一份覆盖本文件；也可以手动编辑。
 * 覆盖项不会影响每日同步写入的星标数据，只在浏览器端合并。
 *
 * 结构：
 * window.SKILL_RADAR_OVERRIDES = {
 *   version: 1,
 *   categories: [{ id: 'voice', name: '语音交互', en: 'Voice', color: '#8aa4c8' }],
 *   skills: {
 *     'owner/repo': {
 *       descriptionZh: '中文简介',
 *       reasonZh: '上榜理由',
 *       category: 'coding',
 *       platform: 'universal'
 *     }
 *   },
 *   blacklist: {
 *     repos: ['owner/repo', 'owner/*'],
 *     owners: ['some-org'],
 *     keywords: ['crypto', 'airdrop']
 *   },
 *   // 收藏过的仓库：同步时永久保留，不参与条数上限裁剪
 *   keep: ['owner/repo']
 * };
 */
window.SKILL_RADAR_OVERRIDES = {
  version: 1,
  categories: [],
  skills: {},
  blacklist: {
    repos: [],
    owners: [],
    keywords: []
  },
  keep: []
};
