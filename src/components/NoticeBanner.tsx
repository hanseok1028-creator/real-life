import type { ReactNode } from 'react';
import { InfoIcon } from './Icons';

interface NoticeBannerProps {
  children: ReactNode;
  tone?: 'info' | 'muted';
}

/** 구현 예정 사항을 정직하게 안내하는 배너 */
export function NoticeBanner({ children, tone = 'info' }: NoticeBannerProps) {
  return (
    <div className={`notice-banner notice-banner--${tone}`} role="note">
      <InfoIcon size={18} className="notice-banner__icon" />
      <div className="notice-banner__text">{children}</div>
    </div>
  );
}
