import { useGameState } from '../state/useGameState';
import { BackIcon } from './Icons';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
}

/** 서브 화면 상단: 뒤로가기(홈 복귀) + 화면 제목 */
export function ScreenHeader({ title, subtitle }: ScreenHeaderProps) {
  const { actions } = useGameState();

  return (
    <header className="screen-header">
      <button
        type="button"
        className="screen-header__back"
        aria-label="메인 화면으로 돌아가기"
        onClick={actions.goHome}
      >
        <BackIcon size={22} />
        <span>홈</span>
      </button>
      <div className="screen-header__titles">
        <h1 className="screen-header__title">{title}</h1>
        {subtitle ? <p className="screen-header__subtitle">{subtitle}</p> : null}
      </div>
      <span className="screen-header__spacer" aria-hidden="true" />
    </header>
  );
}
