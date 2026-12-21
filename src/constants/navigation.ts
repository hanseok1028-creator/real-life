import type { NavTab } from '../types/game';

export interface NavItemDefinition {
  tab: NavTab;
  label: string;
  /** 화면 제목 */
  title: string;
}

/** 하단 네비게이션 4개 탭 (메인 화면은 탭이 아니라 뒤로가기/활성 탭 재탭으로 복귀) */
export const NAV_ITEMS: NavItemDefinition[] = [
  { tab: 'status', label: '상태', title: '상태' },
  { tab: 'relations', label: '관계', title: '관계' },
  { tab: 'map', label: '지도', title: '지도' },
  { tab: 'settings', label: '설정', title: '설정' },
];
