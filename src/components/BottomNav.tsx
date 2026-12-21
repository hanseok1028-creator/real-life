import type { ComponentType, SVGProps } from 'react';
import { NAV_ITEMS } from '../constants/navigation';
import { useGameState } from '../state/useGameState';
import type { NavTab } from '../types/game';
import { MapIcon, RelationsIcon, SettingsIcon, StatusIcon } from './Icons';

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

const TAB_ICONS: Record<NavTab, IconComponent> = {
  status: StatusIcon,
  relations: RelationsIcon,
  map: MapIcon,
  settings: SettingsIcon,
};

/**
 * 하단 네비게이션 — 상태 / 관계 / 지도 / 설정 4개 탭.
 * - 탭을 누르면 해당 서브 화면으로 이동
 * - 활성 탭을 다시 누르면 메인(홈) 화면으로 복귀 (중복된 '홈' 버튼 없음)
 */
export function BottomNav() {
  const { state, actions } = useGameState();

  return (
    <nav className="bottom-nav" aria-label="주요 메뉴">
      <ul className="bottom-nav__list">
        {NAV_ITEMS.map((item) => {
          const Icon = TAB_ICONS[item.tab];
          const isActive = state.activeTab === item.tab;
          return (
            <li key={item.tab} className="bottom-nav__item">
              <button
                type="button"
                className={`bottom-nav__button${isActive ? ' is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                aria-label={
                  isActive ? `${item.label} 탭 (다시 누르면 메인으로)` : `${item.label} 탭`
                }
                data-tab={item.tab}
                onClick={() => actions.selectTab(item.tab)}
              >
                <span className="bottom-nav__icon">
                  <Icon size={24} />
                </span>
                <span className="bottom-nav__label">{item.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
