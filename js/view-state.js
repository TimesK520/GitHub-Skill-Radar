export const viewState = {
  board: 'discover',
  category: 'all',
  platform: 'all',
  query: '',
  githubQuery: '',
  searchMode: 'site',
  onlyFavorites: false,
  newOnly: false,
  page: 1,
  discoverBatch: 0,
  favStatus: 'all',
  favSort: 'recent',
  focus: null
};

export function resetFilters() {
  viewState.category = 'all';
  viewState.platform = 'all';
  viewState.query = '';
  viewState.githubQuery = '';
  viewState.onlyFavorites = false;
  viewState.newOnly = false;
  viewState.page = 1;
  viewState.discoverBatch = 0;
  viewState.focus = null;
}

export function resetPaging() {
  viewState.page = 1;
}
