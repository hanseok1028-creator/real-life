import type { World } from '../types/game';
import { useGameState } from '../state/useGameState';
import { getRegion } from '../constants/regions';
import { useBackLayer } from '../state/BackNavigation';

/** 인생 사건 선택 모달 — 선택을 해야만 닫힌다 */
export function EventChoiceModal() {
  const { state, actions } = useGameState();
  const world = state.world;
  const pending = world && !world.ending ? world.pendingEvent : null;
  // 필수 선택 모달은 뒤로가기로 닫지 않고 뒤로가기 동작만 잡아 둔다
  useBackLayer(Boolean(pending), () => undefined);
  if (!world || !pending || world.ending) return null;
  const pendingEvent = pending;
  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card event-modal" role="dialog" aria-modal="true" aria-label={pendingEvent.title}>
        <span className="event-modal__badge">인생 사건</span>
        <h2 className="event-modal__title">{pendingEvent.title}</h2>
        <p className="event-modal__text">{pendingEvent.text}</p>
        <div className="event-modal__options">
          {pendingEvent.options.map((option) => (
            <button
              key={option.id}
              type="button"
              className="event-option"
              data-event-option={option.id}
              onClick={() => actions.resolveEvent(option.id)}
            >
              <strong>{option.label}</strong>
              <span>{option.description}</span>
              {option.effectHint ? <em>{option.effectHint}</em> : null}
            </button>
          ))}
        </div>
        <p className="event-modal__foot">{world.player.name} · 만 19세가 되는 날 같은 갈림길이 찾아옵니다.</p>
      </div>
    </div>
  );
}

/** 확인 대화상자 (덮어쓰기·삭제·불러오기 경고) */
export function ConfirmDialog() {
  const { confirmRequest, actions } = useGameState();
  useBackLayer(Boolean(confirmRequest), () => actions.resolveConfirm(false));
  if (!confirmRequest) return null;
  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card confirm-modal" role="alertdialog" aria-modal="true" aria-label={confirmRequest.title}>
        <h2 className="confirm-modal__title">{confirmRequest.title}</h2>
        <p className="confirm-modal__message">{confirmRequest.message}</p>
        <div className="confirm-modal__actions">
          <button type="button" className="secondary-button confirm-modal__cancel" onClick={() => actions.resolveConfirm(false)}>
            {confirmRequest.cancelLabel ?? '취소'}
          </button>
          <button
            type="button"
            className={`primary-button${confirmRequest.danger ? ' primary-button--danger' : ''}`}
            data-confirm="ok"
            onClick={() => actions.resolveConfirm(true)}
          >
            {confirmRequest.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ToastHost() {
  const { state, actions } = useGameState();
  if (!state.toast) return null;
  return (
    <div className={`toast-host${state.toast.tone === 'warn' ? ' toast-host--warn' : ''}`} role="status" aria-live="polite">
      <span>{state.toast.text}</span>
      <button type="button" aria-label="알림 닫기" onClick={actions.clearToast}>
        ✕
      </button>
    </div>
  );
}

/** 자연스럽게 찾아온 생애 마무리 — 인생 요약 */
export function EndingOverlay({ world, onClose, onNewLife }: { world: World; onClose: () => void; onNewLife: () => void }) {
  useBackLayer(true, onClose);
  const ending = world.ending;
  if (!ending) return null;
  return (
    <div className="ending-overlay" role="dialog" aria-modal="true" aria-label="인생 요약">
      <div className="ending-card">
        <span className="ending-card__badge">인생의 마지막 페이지</span>
        <h2 className="ending-card__name">{world.player.name}</h2>
        <p className="ending-card__life">
          {ending.dateLabel} · {ending.age}세({ending.stageLabel}) · {ending.cause}
        </p>
        <div className="ending-card__scroll">
          <section className="ending-section">
            <h3>곁에 있던 사람들</h3>
            <p>{ending.familySummary}</p>
            <p className="ending-meta">
              마지막 거주지: {getRegion(world.player.regionId).name} · 마지막 직업: {ending.jobTitle}
            </p>
          </section>
          <section className="ending-section">
            <h3>이루어 낸 것들</h3>
            <ul>
              {ending.achievements.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section className="ending-section">
            <h3>인생의 순간들</h3>
            <ul className="ending-highlights">
              {ending.timelineHighlights.map((item, index) => (
                <li key={`${index}-${item.slice(0, 12)}`}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
        <div className="ending-card__actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            기록 돌아보기
          </button>
          <button type="button" className="primary-button" onClick={onNewLife}>
            새 인생 시작
          </button>
        </div>
      </div>
    </div>
  );
}
