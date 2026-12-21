import {
  CheckIcon,
  DatabaseIcon,
  MoonIcon,
  RefreshIcon,
  SunIcon,
  TextSizeIcon,
} from '../components/Icons';
import { ScreenHeader } from '../components/ScreenHeader';
import { usePwaInstall } from '../services/pwa';
import { useGameState } from '../state/useGameState';
import type { FontSizeMode, SaveSlotMeta, ThemeMode } from '../types/game';
import { formatBytes, formatKoreanMoney } from '../utils/format';

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
];

const FONT_SIZE_OPTIONS: { value: FontSizeMode; label: string }[] = [
  { value: 'normal', label: '보통' },
  { value: 'large', label: '크게' },
];

function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 설정 화면 — 테마·글자 크기, 저장/불러오기(자동 + 수동 슬롯 3개), 새 인생 시작, 저장 상태 */
export function SettingsScreen() {
  const { state, actions } = useGameState();
  const { settings, storageInfo, lastSavedAt, slotMetas, world } = state;
  const isStorageOk = storageInfo?.available ?? false;
  const pwa = usePwaInstall();

  const saveToSlot = async (slot: '1' | '2' | '3') => {
    if (slotMetas[slot]) {
      const ok = await actions.confirm({
        title: `수동 슬롯 ${slot}에 덮어쓸까요?`,
        message: `이 슬롯에 저장된 기록(${slotMetas[slot]?.playerName} · ${slotMetas[slot]?.age}세 · ${formatSavedAt(slotMetas[slot]?.savedAt ?? '')})이 지금 인생으로 덮어씌워집니다.`,
        confirmLabel: '덮어쓰기',
        cancelLabel: '취소',
        danger: true,
      });
      if (!ok) return;
    }
    await actions.saveToSlot(slot);
  };

  const renderSlot = (slot: '1' | '2' | '3', meta: SaveSlotMeta | null) => (
    <div key={slot} className="slot-card" data-slot={slot}>
      <div className="slot-card__head">
        <strong>수동 슬롯 {slot}</strong>
        {meta ? <span className="slot-card__date">{formatSavedAt(meta.savedAt)}</span> : <span className="slot-card__empty">비어 있음</span>}
      </div>
      {meta ? (
        <p className="slot-card__info">
          {meta.playerName} · {meta.age}세 {meta.stageLabel} · {meta.regionName}
          <br />
          보유 {formatKoreanMoney(meta.money)}
          {meta.ended ? ' · 인생 마무리됨' : ''}
        </p>
      ) : (
        <p className="slot-card__info slot-card__info--empty">현재 인생을 저장해 둘 수 있는 빈 슬롯입니다.</p>
      )}
      <div className="slot-card__actions">
        <button type="button" className="mini-button mini-button--primary" data-slot-save={slot} disabled={!world} onClick={() => void saveToSlot(slot)}>
          저장
        </button>
        <button type="button" className="mini-button" data-slot-load={slot} disabled={!meta} onClick={() => void actions.loadFromSlot(slot)}>
          불러오기
        </button>
        <button type="button" className="mini-button mini-button--danger" data-slot-delete={slot} disabled={!meta} onClick={() => void actions.deleteSaveSlot(slot)}>
          삭제
        </button>
      </div>
    </div>
  );

  return (
    <main className="screen sub-screen" aria-label="설정 화면">
      <ScreenHeader title="설정" subtitle="저장 · 불러오기 · 화면 설정" />

      <div className="screen-scroll">
        <section className="card pwa-install-card" aria-labelledby="pwa-install-title" data-pwa-install>
          <div className="card__head">
            <h2 id="pwa-install-title">📲 홈 화면에 앱으로 설치</h2>
            <span className="card__meta">{pwa.installed ? '앱 모드 실행 중' : 'PWA · 오프라인 지원'}</span>
          </div>
          {pwa.installed ? (
            <p className="pwa-install-card__status pwa-install-card__status--done" data-pwa-status="installed">
              ✓ 앱으로 실행 중
            </p>
          ) : pwa.canInstall ? (
            <>
              <p className="card__body">
                홈 화면에 추가하면 주소창 없는 전체 화면 앱으로 실행되고, 인터넷이 없어도 저장된 게임을 이어서 할 수 있습니다.
              </p>
              <button
                type="button"
                className="secondary-button secondary-button--full pwa-install-card__button"
                data-action="pwa-install"
                onClick={() => void pwa.promptInstall()}
              >
                📲 홈 화면에 앱으로 설치
              </button>
            </>
          ) : (
            <>
              <p className="card__body">
                안드로이드 크롬에서 주소창 오른쪽 <strong>⋮</strong> 메뉴 → <strong>홈 화면에 추가</strong> 또는{' '}
                <strong>앱 설치</strong>를 누르면 홈 화면에 앱으로 설치됩니다.
              </p>
              <p className="pwa-install-card__hint" data-pwa-status="manual">
                이미 설치했거나 브라우저가 자동 설치 안내를 제공하지 않으면 위 메뉴로 설치하세요.
              </p>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="save-title">
          <div className="card__head">
            <h2 id="save-title">저장 · 불러오기</h2>
            <span className="card__meta">자동 저장 + 수동 슬롯 3개</span>
          </div>
          <div className="slot-card slot-card--auto">
            <div className="slot-card__head">
              <strong>자동 저장</strong>
              <span className="slot-card__date">{lastSavedAt ? `마지막 저장 ${formatSavedAt(lastSavedAt)}` : '이번 세션 저장 기록 없음'}</span>
            </div>
            {slotMetas.auto ? (
              <p className="slot-card__info">
                {slotMetas.auto.playerName} · {slotMetas.auto.age}세 {slotMetas.auto.stageLabel} · {slotMetas.auto.regionName}
                <br />
                보유 {formatKoreanMoney(slotMetas.auto.money)} · {formatSavedAt(slotMetas.auto.savedAt)}
              </p>
            ) : (
              <p className="slot-card__info slot-card__info--empty">아직 자동 저장 기록이 없습니다.</p>
            )}
            <div className="slot-card__actions">
              <button type="button" className="mini-button mini-button--primary" disabled={!world} onClick={() => void actions.saveToSlot('auto')}>
                지금 저장
              </button>
            </div>
          </div>
          {(['1', '2', '3'] as const).map((slot) => renderSlot(slot, slotMetas[slot]))}
          <p className="card__foot">
            모든 게임 상태(플레이어·가족·NPC·시간·돈·능력치·관계·인생 사건·진행 상황)가 한 번에 저장됩니다. 새 인생을 시작하면 자동 저장은 새 인생으로 덮어쓰여지며, 수동 슬롯은 보존됩니다.
          </p>
        </section>

        <section className="card" aria-labelledby="new-life-title">
          <div className="card__head">
            <h2 id="new-life-title">새 인생 시작</h2>
            <span className="card__meta">기존 기록은 슬롯에 보관</span>
          </div>
          <p className="card__body">
            지금 인생을 두고 새로운 인생을 시작합니다. 시작 전에 현재 인생을 [저장 · 불러오기]의 수동 슬롯에 저장해 두면 언제든 다시 불러올 수 있습니다.
          </p>
          <button type="button" className="secondary-button secondary-button--full" data-action="new-life" onClick={() => void actions.enterNewLifeScreen()}>
            🌱 새 인생 시작하기
          </button>
        </section>

        <section className="card" aria-labelledby="theme-title">
          <div className="card__head">
            <h2 id="theme-title">테마</h2>
            <span className="card__meta">현재: {settings.theme === 'light' ? '라이트' : '다크'}</span>
          </div>
          <div className="segmented" role="group" aria-label="테마 선택">
            {THEME_OPTIONS.map((option) => {
              const isSelected = settings.theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`segmented__button${isSelected ? ' is-selected' : ''}`}
                  aria-pressed={isSelected}
                  data-theme-option={option.value}
                  onClick={() => void actions.setTheme(option.value)}
                >
                  {option.value === 'light' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
                  <span>{option.label}</span>
                  {isSelected ? <CheckIcon size={16} className="segmented__check" /> : null}
                </button>
              );
            })}
          </div>
        </section>

        <section className="card" aria-labelledby="font-size-title">
          <div className="card__head">
            <h2 id="font-size-title">글자 크기</h2>
            <span className="card__meta">현재: {settings.fontSize === 'normal' ? '보통' : '크게'}</span>
          </div>
          <div className="segmented" role="group" aria-label="글자 크기 선택">
            {FONT_SIZE_OPTIONS.map((option) => {
              const isSelected = settings.fontSize === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`segmented__button${isSelected ? ' is-selected' : ''}`}
                  aria-pressed={isSelected}
                  data-font-option={option.value}
                  onClick={() => void actions.setFontSize(option.value)}
                >
                  <TextSizeIcon size={18} />
                  <span>{option.label}</span>
                  {isSelected ? <CheckIcon size={16} className="segmented__check" /> : null}
                </button>
              );
            })}
          </div>
        </section>

        <section className="card" aria-labelledby="storage-title">
          <div className="card__head">
            <h2 id="storage-title">저장 상태</h2>
            <span className={`status-pill${isStorageOk ? ' is-ok' : ' is-error'}`}>
              <DatabaseIcon size={14} />
              {isStorageOk ? '정상 작동' : '사용 불가'}
            </span>
          </div>
          <dl className="storage-list">
            <div className="storage-list__row">
              <dt>저장 어댑터</dt>
              <dd>{storageInfo ? `${storageInfo.adapterLabel} (${storageInfo.adapterId})` : '확인 중…'}</dd>
            </div>
            <div className="storage-list__row">
              <dt>저장 키</dt>
              <dd className="storage-list__mono">{storageInfo && storageInfo.keys.length > 0 ? storageInfo.keys.join(', ') : '없음'}</dd>
            </div>
            <div className="storage-list__row">
              <dt>사용 용량</dt>
              <dd>{storageInfo ? formatBytes(storageInfo.totalBytes) : '-'}</dd>
            </div>
            <div className="storage-list__row">
              <dt>마지막 저장</dt>
              <dd>{lastSavedAt ? formatSavedAt(lastSavedAt) : '이번 세션 저장 없음'}</dd>
            </div>
          </dl>
          {storageInfo?.error ? <p className="storage-error">{storageInfo.error}</p> : null}
          <button type="button" className="secondary-button secondary-button--full" onClick={() => void actions.refreshStorageInfo()}>
            <RefreshIcon size={16} /> 저장 상태 다시 확인
          </button>
        </section>

        <section className="card" aria-labelledby="storage-arch-title">
          <div className="card__head">
            <h2 id="storage-arch-title">확장 구조</h2>
            <span className="card__meta">Supabase · Capacitor</span>
          </div>
          <ul className="structure-list">
            <li className="structure-list__item">
              <strong>StorageAdapter 인터페이스</strong>
              <p>
                모든 저장은 <code>src/services/storage/</code>의 어댑터를 통해서만 이뤄집니다. 화면·게임 로직은 저장소 구현을 모릅니다.
              </p>
            </li>
            <li className="structure-list__item">
              <strong>Supabase 연동 (추후)</strong>
              <p>
                같은 인터페이스로 <code>SupabaseAdapter</code>를 구현하면 계정 기반 클라우드 세이브로 교체할 수 있습니다. 현재는 LocalStorage 어댑터가 연결되어 있습니다.
              </p>
            </li>
            <li className="structure-list__item">
              <strong>Capacitor 앱 전환</strong>
              <p>
                상대 경로 빌드(base './')와 기능별 폴더 분리 구조라 WebView 네이티브 앱으로 감싸기 쉽습니다.
              </p>
            </li>
          </ul>
        </section>

        <p className="app-footnote">REAL LIFE · 대한민국 인생 시뮬레이션 · v1.0.0</p>
      </div>
    </main>
  );
}
