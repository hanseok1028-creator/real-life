import type { AbilityDefinition } from '../types/game';

interface AbilityBarProps {
  ability: AbilityDefinition;
  value: number;
  /** 실제 생성값이 아니라 예시 값임을 표시 */
  isSample?: boolean;
}

/** 0~100 능력치 바 */
export function AbilityBar({ ability, value, isSample = false }: AbilityBarProps) {
  const clamped = Math.min(ability.max, Math.max(ability.min, value));
  const percent = Math.round(((clamped - ability.min) / (ability.max - ability.min)) * 100);

  return (
    <div className="ability">
      <div className="ability__head">
        <div className="ability__name-wrap">
          <span className={`ability__dot ability__dot--${ability.tone}`} aria-hidden="true" />
          <span className="ability__name">{ability.label}</span>
          {isSample ? <span className="sample-tag">예시</span> : null}
        </div>
        <span className="ability__value">
          <strong>{clamped}</strong>
          <span> / {ability.max}</span>
        </span>
      </div>
      <div
        className="ability__track"
        role="progressbar"
        aria-label={ability.label}
        aria-valuemin={ability.min}
        aria-valuemax={ability.max}
        aria-valuenow={clamped}
      >
        <div
          className={`ability__fill ability__fill--${ability.tone}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="ability__desc">{ability.description}</p>
    </div>
  );
}
