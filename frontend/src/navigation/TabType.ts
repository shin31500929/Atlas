type TabParamList = {
  Home: undefined;
  /** q を渡すとその語で検索した状態で開く（詳細画面のタグから） */
  Search: { q?: string } | undefined;
  Post: undefined;
  Recording: undefined;
  Profile: undefined;
};

export default TabParamList;
