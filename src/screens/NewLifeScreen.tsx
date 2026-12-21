import { useState } from 'react';
import { FEMALE_GIVEN_NAMES, MALE_GIVEN_NAMES, SURNAMES } from '../constants/names';
import { REGIONS } from '../constants/regions';
import { useGameState } from '../state/useGameState';
import type { Gender } from '../types/game';

function randomFrom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** 새 인생 시작 — 이름·성별(직접 입력/무작위)만 정하면 나머지는 운명에 맡긴다 */
export function NewLifeScreen() {
  const { state, actions } = useGameState();
  const [surname, setSurname] = useState('');
  const [givenName, setGivenName] = useState('');
  const [gender, setGender] = useState<Gender>(() => (Math.random() < 0.5 ? 'male' : 'female'));
  const [starting, setStarting] = useState(false);
  const canCancel = state.world !== null;

  const rollName = () => {
    setSurname(randomFrom(SURNAMES));
    setGivenName(randomFrom(gender === 'male' ? MALE_GIVEN_NAMES : FEMALE_GIVEN_NAMES));
  };

  const start = async () => {
    if (!givenName.trim() || starting) return;
    setStarting(true);
    try {
      await actions.startNewLife({ givenName: givenName.trim(), surname: surname.trim() || undefined, gender });
    } finally {
      setStarting(false);
    }
  };

  return (
    <main className="screen new-life-screen" aria-label="새 인생 시작">
      <div className="new-life-scroll">
        <header className="new-life-head">
          <span className="new-life-logo">REAL LIFE</span>
          <h1>새 인생을 시작합니다</h1>
          <p>이름과 성별만 정하면, 나머지는 태어나는 순간 운명이 정해집니다.</p>
        </header>

        <section className="card new-life-card" aria-labelledby="name-title">
          <div className="card__head">
            <h2 id="name-title">내 이름</h2>
            <button type="button" className="mini-button" onClick={rollName}>
              🎲 무작위 이름
            </button>
          </div>
          <div className="new-life-name-row">
            <label className="field">
              <span className="field__label">성 (비우면 무작위)</span>
              <input
                className="text-input"
                value={surname}
                maxLength={2}
                placeholder="예: 김"
                onChange={(event) => setSurname(event.target.value.replace(/\s/g, ''))}
                aria-label="성"
              />
            </label>
            <label className="field field--grow">
              <span className="field__label">이름</span>
              <input
                className="text-input"
                value={givenName}
                maxLength={6}
                placeholder="예: 민준"
                onChange={(event) => setGivenName(event.target.value.replace(/\s/g, ''))}
                aria-label="이름"
                data-input="given-name"
              />
            </label>
          </div>
          <p className="field__hint">
            {surname || givenName ? `태어날 이름: ${surname}${givenName}` : '이름을 입력하거나 🎲 버튼으로 정해 보세요.'}
          </p>
        </section>

        <section className="card new-life-card" aria-labelledby="gender-title">
          <div className="card__head">
            <h2 id="gender-title">성별</h2>
            <button
              type="button"
              className="mini-button"
              onClick={() => setGender(Math.random() < 0.5 ? 'male' : 'female')}
            >
              🎲 무작위
            </button>
          </div>
          <div className="segmented" role="group" aria-label="성별 선택">
            {(
              [
                { value: 'male', label: '남아' },
                { value: 'female', label: '여아' },
              ] as { value: Gender; label: string }[]
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segmented__button${gender === option.value ? ' is-selected' : ''}`}
                aria-pressed={gender === option.value}
                data-gender={option.value}
                onClick={() => setGender(option.value)}
              >
                <span>{option.value === 'male' ? '👦' : '👧'}</span>
                <span>{option.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="card new-life-card" aria-labelledby="fate-title">
          <div className="card__head">
            <h2 id="fate-title">태어날 때 정해지는 것</h2>
            <span className="card__meta">운명</span>
          </div>
          <ul className="fate-list">
            <li>
              <span>🌏 출생 국가</span>
              <strong>대한민국 (고정)</strong>
            </li>
            <li>
              <span>📍 출생 지역</span>
              <strong>{REGIONS.length}개 시·도 중 무작위</strong>
            </li>
            <li>
              <span>👨‍👩‍👧 부모님</span>
              <strong>항상 2명 (나이·직업·성격·재산·외모·특성 제각각)</strong>
            </li>
            <li>
              <span>🧑‍🤝‍🧑 형제자매</span>
              <strong>0~4명 무작위</strong>
            </li>
            <li>
              <span>🏠 가정환경</span>
              <strong>매우 어려움 ~ 매우 여유로움 5단계</strong>
            </li>
            <li>
              <span>👶 유전·가족 특성</span>
              <strong>부모에게서 물려받음</strong>
            </li>
            <li>
              <span>💰 내 개인 재산</span>
              <strong>0원에서 시작 (부모 재산과 분리)</strong>
            </li>
          </ul>
        </section>

        <div className="new-life-actions">
          <button
            type="button"
            className="primary-button primary-button--large"
            disabled={!givenName.trim() || starting}
            data-action="start-new-life"
            onClick={() => void start()}
          >
            {starting ? '태어나는 중…' : '인생 시작하기'}
          </button>
          {canCancel ? (
            <button type="button" className="secondary-button secondary-button--full" onClick={actions.cancelNewLife}>
              돌아가기
            </button>
          ) : null}
        </div>
        <p className="app-footnote">REAL LIFE · v1.0.0 · 대한민국 인생 시뮬레이션</p>
      </div>
    </main>
  );
}
