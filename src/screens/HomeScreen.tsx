import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { LocationIcon, SparkIcon } from '../components/Icons';
import { SceneBackdrop } from '../components/SceneBackdrop';
import { TopStatusBar } from '../components/TopStatusBar';
import { getLifeStage } from '../constants/lifeStages';
import { getPlace } from '../constants/places';
import { getRegion } from '../constants/regions';
import { getActions, type ActionView } from '../services/actions';
import { getSituationText, getTodaySchedule } from '../services/world';
import { canContactForHangout, formatHourLabel, getPromisePlace } from '../constants/hangouts';
import { getAge, getHolidayName } from '../services/time';
import { useGameState } from '../state/useGameState';
import { useBackLayer } from '../state/BackNavigation';
import { formatKoreanMoney } from '../utils/format';

const ACTION_ORDER = [
  'feed',
  'sleep',
  'school_class',
  'lecture',
  'work',
  'kindergarten',
  'exam',
  'entrance_exam',
  'study',
  'play_parent',
  'play',
  'exercise',
  'make_friend',
  'hospital',
  'rest',
  'baby_babble',
  'baby_hug',
  'baby_cry_hungry',
  'baby_mobile',
  'toddle_walk',
  'block_stack',
  'picture_book',
  'playground',
  'tag_game',
  'cartoons',
  'learn_bike',
  'console_game',
  'watch_shorts',
  'gossip_friend',
  'self_study',
  'sns_post',
  'running',
  'cinema',
  'cook_meal',
  'karaoke',
  'used_trade',
];

function actionPriority(action: ActionView): number {
  const base = action.id.startsWith('parttime_') ? 'parttime' : action.id;
  const idx = ACTION_ORDER.indexOf(base);
  if (idx >= 0) return idx;
  if (base === 'parttime') return 40;
  return 60;
}

const CATEGORY_LABEL: Record<ActionView['category'], string> = {
  basic: '기본 생활',
  care: '돌봄·가사',
  study: '공부·학교',
  health: '건강·운동',
  social: '사교·관계',
  work: '일·아르바이트',
  hobby: '취미·휴식',
  money: '재테크',
  life: '기록·기타',
};

export function HomeScreen() {
  const { state, actions } = useGameState();
  const world = state.world;
  const [sheet, setSheet] = useState<'all' | 'skip' | null>(null);
  useBackLayer(sheet !== null, () => setSheet(null));
  if (!world) return null;

  const player = world.player;
  const region = getRegion(player.regionId);
  const place = getPlace(player.placeId);
  const stage = getLifeStage(player.stage);
  const age = getAge(player.birthDate, world.time);
  const situation = getSituationText(world);
  const schedule = getTodaySchedule(world);
  const allActions = getActions(world);
  const availableActions = allActions.filter((action) => action.available);
  const featured = [...availableActions]
    .filter((action) => action.featured)
    .sort((a, b) => actionPriority(a) - actionPriority(b));
  // 핵심 기본 행동은 항상 포함
  for (const core of ['feed', 'sleep']) {
    const found = availableActions.find((action) => action.id === core);
    if (found && !featured.includes(found)) featured.unshift(found);
  }
  const quickActions = featured.slice(0, 8);

  const unread = world.threads.reduce((sum, thread) => sum + thread.unread, 0);
  const promises = world.promises.filter((promise) => promise.status === 'accepted' || promise.status === 'pending');
  const todayPromises = promises.filter(
    (promise) => promise.status === 'accepted' && promise.date.year === world.time.year && promise.date.month === world.time.month && promise.date.day === world.time.day,
  );
  const todayHangoutPromise = todayPromises.find((promise) => {
    const npc = world.npcs[promise.npcId];
    return Boolean(npc && canContactForHangout(npc.kind));
  });
  const todayLegacyPromise = todayPromises.find((promise) => {
    const npc = world.npcs[promise.npcId];
    return !npc || !canContactForHangout(npc.kind);
  });
  const pendingPromise = promises.find((promise) => promise.status === 'pending');
  const todayEvents = schedule.filter((item) => item.kind !== 'event');

  const runAction = (action: ActionView) => {
    setSheet(null);
    if (action.place && action.place !== player.placeId) {
      actions.moveAndAct(action.place, action.id);
    } else {
      actions.performAction(action.id);
    }
  };

  const grouped = (() => {
    const map = new Map<ActionView['category'], ActionView[]>();
    for (const action of allActions) {
      const list = map.get(action.category) ?? [];
      list.push(action);
      map.set(action.category, list);
    }
    return [...map.entries()];
  })();

  const ending = world.ending;

  return (
    <main className="screen home-screen" aria-label="메인 화면">
      <TopStatusBar />

      <section className="home-main" aria-label="플레이어 정보">
        <div className="home-main__top">
          <span className="preview-pill">
            <SparkIcon size={13} />
            {age}세 · {stage.label}
          </span>
          <span className="home-main__stage">
            {player.name}
            {getHolidayName(world.time) ? ` · ${getHolidayName(world.time)}` : ''}
          </span>
        </div>

        <div className="avatar-stage" data-region-type={region.type} data-stage={stage.id}>
          <SceneBackdrop place={player.placeId} weather={world.weather.icon} hour={world.time.hour} />
          <Avatar className="avatar-stage__avatar" stage={stage.id} gender={player.gender} mood={player.emotion.mood} />

          <div className="avatar-stage__mood" aria-label="컨디션">
            <span title="배고픔">🍚 {Math.round(player.needs.hunger)}</span>
            <span title="활력">⚡ {Math.round(player.needs.energy)}</span>
            <span title="기분">
              {player.emotion.mood >= 70 ? '😊' : player.emotion.mood >= 45 ? '🙂' : '😔'} {player.emotion.label}
            </span>
          </div>

          <div className="avatar-stage__location">
            <span className="avatar-stage__pin" aria-hidden="true">
              <LocationIcon size={17} />
            </span>
            <div className="avatar-stage__place">
              <strong>
                {place.name} · {region.shortName}
              </strong>
              <span>
                {region.name} · {region.typeLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="home-info">
          <div className="home-info__card">
            <span className="home-info__label">주변 환경</span>
            <p className="home-info__text">{region.environment}</p>
          </div>
          <div className="home-info__card home-info__card--situation">
            <span className="home-info__label">현재 상황</span>
            <p className="home-info__text">{situation}</p>
          </div>
        </div>
      </section>

      {/* 오늘의 알림 — 메시지 · 약속 · 일정 */}
      <div className="home-alerts" aria-label="오늘의 알림">
        {unread > 0 ? (
          <button type="button" className="home-alert home-alert--message" onClick={() => actions.selectTab('relations')}>
            <span aria-hidden="true">📩</span> 새 메시지 {unread}건
          </button>
        ) : null}
        {todayHangoutPromise ? (
          <button
            type="button"
            className="home-alert home-alert--promise home-alert--hangout"
            data-home-hangout={todayHangoutPromise.id}
            onClick={() => actions.openHangout(todayHangoutPromise.id)}
            title="약속 장소로 이동해 만나기 (20분 소요)"
          >
            <span aria-hidden="true">📅</span> 오늘{' '}
            {todayHangoutPromise.minute ? formatHourLabel(todayHangoutPromise.hour, todayHangoutPromise.minute) : `${todayHangoutPromise.hour}시`}{' '}
            {world.npcs[todayHangoutPromise.npcId]?.name ?? ''} {getPromisePlace(todayHangoutPromise.placeId, todayHangoutPromise.place).icon}{' '}
            {getPromisePlace(todayHangoutPromise.placeId, todayHangoutPromise.place).name} 약속 · 지금 만나러 가기
          </button>
        ) : todayLegacyPromise ? (
          <button
            type="button"
            className="home-alert home-alert--promise"
            onClick={() => actions.keepPromise(todayLegacyPromise.id)}
            title="눌러서 약속 지키기 (2시간 소요)"
          >
            <span aria-hidden="true">📅</span> {world.time.hour < todayLegacyPromise.hour ? `${todayLegacyPromise.hour}시` : '지금'} {world.npcs[todayLegacyPromise.npcId]?.name ?? ''} 약속 · 만나기
          </button>
        ) : pendingPromise ? (
          <button type="button" className="home-alert home-alert--promise" onClick={() => actions.selectTab('relations')}>
            <span aria-hidden="true">💌</span> {world.npcs[pendingPromise.npcId]?.name ?? ''}의 약속 제안
          </button>
        ) : null}
        {todayEvents.length > 0 ? (
          <span className="home-alert home-alert--plain">
            <span aria-hidden="true">🗓️</span> {todayEvents[0].time} {todayEvents[0].label}
          </span>
        ) : null}
        {unread === 0 && !todayHangoutPromise && !todayLegacyPromise && !pendingPromise && todayEvents.length === 0 ? (
          <span className="home-alert home-alert--plain">
            <span aria-hidden="true">☀️</span> 오늘도 평화로운 하루예요
          </span>
        ) : null}
      </div>

      {todayHangoutPromise ? (
        <div className="home-promise-actions" aria-label="약속 연락하기">
          <button type="button" className="mini-button" data-home-contact="departed" onClick={() => actions.contactPromise(todayHangoutPromise.id, 'departed')}>
            출발했어!
          </button>
          <button type="button" className="mini-button" data-home-contact="arrived" onClick={() => actions.contactPromise(todayHangoutPromise.id, 'arrived')}>
            {getPromisePlace(todayHangoutPromise.placeId, todayHangoutPromise.place).name} 도착!
          </button>
          <button type="button" className="mini-button" data-home-contact="late" onClick={() => actions.contactPromise(todayHangoutPromise.id, 'late')}>
            +30분 늦어
          </button>
          <button type="button" className="mini-button mini-button--danger" data-home-contact="canceled" onClick={() => actions.contactPromise(todayHangoutPromise.id, 'canceled')}>
            취소할게
          </button>
        </div>
      ) : null}

      <div className="time-dock" role="group" aria-label="시간 진행 속도와 빨리감기">
        <button
          type="button"
          className={`time-chip time-chip--auto${state.autoSpeed > 0 ? ' is-on' : ''}`}
          data-time-auto
          aria-pressed={state.autoSpeed > 0}
          aria-label={state.autoSpeed > 0 ? '자동 시간 진행 일시정지' : '자동 시간 진행 시작'}
          onClick={() => actions.setAutoSpeed(state.autoSpeed === 0 ? 1 : 0)}
        >
          {state.autoSpeed === 0 ? '▶ 자동' : '⏸ 자동'}
        </button>
        {([1, 3, 10] as const).map((speed) => (
          <button
            key={speed}
            type="button"
            className={`time-chip time-chip--speed${state.autoSpeed === speed ? ' is-on' : ''}`}
            data-time-speed={speed}
            aria-pressed={state.autoSpeed === speed}
            aria-label={`자동 시간 ${speed}배속`}
            onClick={() => actions.setAutoSpeed(speed)}
          >
            {speed}x
          </button>
        ))}
        <span className="time-dock__divider" aria-hidden="true" />
        <button type="button" className="time-chip time-chip--jump" data-time-skip="hour" aria-label="1시간 보내기" onClick={() => actions.skipHours(1)}>
          +1시간
        </button>
        <button type="button" className="time-chip time-chip--jump" data-time-skip="day" aria-label="하루 보내기" onClick={() => actions.skipDays(1)}>
          +하루
        </button>
        <button type="button" className="time-chip time-chip--jump" data-time-skip="month" aria-label="한 달 보내기" onClick={() => actions.skipDays(30)}>
          +한 달
        </button>
        <button type="button" className="time-chip time-chip--jump" data-time-skip="year" aria-label="1년 보내기" onClick={() => actions.skipDays(365)}>
          +1년
        </button>
      </div>

      {ending ? (
        <section className="home-ending-card" aria-label="인생 요약">
          <strong>{player.name}의 인생이 마무리되었습니다</strong>
          <p>
            {ending.age}세 · {ending.cause}
          </p>
          <div className="home-ending-card__actions">
            <button type="button" className="primary-button" onClick={() => actions.selectTab('settings')}>
              기록 보관
            </button>
            <button type="button" className="secondary-button" onClick={() => void actions.enterNewLifeScreen()}>
              새 인생 시작
            </button>
          </div>
        </section>
      ) : (
        <section className="home-actions" aria-label="빠른 행동">
          <div className="home-actions__head">
            <span className="home-actions__title">빠른 행동</span>
            <div className="home-actions__tools">
              <button type="button" className="mini-button" onClick={() => setSheet('skip')}>
                시간 보내기
              </button>
              <button type="button" className="mini-button" onClick={() => setSheet('all')}>
                전체 행동
              </button>
            </div>
          </div>
          <div className="quick-grid" role="group" aria-label="빠른 행동 목록">
            {quickActions.map((action) => (
              <button
                key={action.id}
                type="button"
                className="quick-action"
                data-action={action.id}
                onClick={() => runAction(action)}
              >
                <span className="quick-action__icon" aria-hidden="true">
                  {action.icon}
                </span>
                <span className="quick-action__label">{action.label}</span>
                <span className="quick-action__time">{action.minutes >= 60 ? `${Math.round(action.minutes / 60)}시간` : `${action.minutes}분`}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {sheet === 'all' ? (
        <div className="sheet-backdrop" role="presentation" onClick={() => setSheet(null)}>
          <div className="sheet-panel" role="dialog" aria-modal="true" aria-label="전체 행동" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-head">
              <h2>전체 행동</h2>
              <button type="button" className="sheet-close" onClick={() => setSheet(null)} aria-label="닫기">
                ✕
              </button>
            </div>
            <div className="sheet-body">
              {grouped.map(([category, list]) => (
                <div key={category} className="action-group">
                  <h3 className="action-group__title">{CATEGORY_LABEL[category]}</h3>
                  <div className="action-list">
                    {list.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        className={`action-row${action.available ? '' : ' is-disabled'}`}
                        disabled={!action.available}
                        onClick={() => runAction(action)}
                      >
                        <span className="action-row__icon" aria-hidden="true">
                          {action.icon}
                        </span>
                        <span className="action-row__body">
                          <span className="action-row__label">
                            {action.label}
                            <em className="action-row__time">{action.minutes >= 60 ? `${Math.round((action.minutes / 60) * 10) / 10}시간` : `${action.minutes}분`}</em>
                          </span>
                          <span className="action-row__desc">{action.available ? action.description : action.reason}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {sheet === 'skip' ? (
        <div className="sheet-backdrop" role="presentation" onClick={() => setSheet(null)}>
          <div className="sheet-panel sheet-panel--compact" role="dialog" aria-modal="true" aria-label="시간 보내기" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-head">
              <h2>시간 보내기</h2>
              <button type="button" className="sheet-close" onClick={() => setSheet(null)} aria-label="닫기">
                ✕
              </button>
            </div>
            <div className="sheet-body">
              <p className="sheet-note">
                하루 일과(식사·수면·등교·출근)를 자동으로 보내고 시간을 진행합니다. 도중에 인생 사건이 생기면 멈춥니다.
              </p>
              <div className="skip-options">
                <button
                  type="button"
                  className="skip-option"
                  data-skip-option="hour"
                  onClick={() => {
                    setSheet(null);
                    actions.skipHours(1);
                  }}
                >
                  <strong>1시간 보내기</strong>
                  <span>1시간 진행 · 시간대에 따라 욕구·날씨가 바뀝니다</span>
                </button>
                <button
                  type="button"
                  className="skip-option"
                  onClick={() => {
                    setSheet(null);
                    actions.skipDays(1);
                  }}
                >
                  <strong>하루 보내기</strong>
                  <span>1일 진행</span>
                </button>
                <button
                  type="button"
                  className="skip-option"
                  onClick={() => {
                    setSheet(null);
                    actions.skipDays(30);
                  }}
                >
                  <strong>한 달 보내기</strong>
                  <span>30일 진행 · 월급·생활비 정산 포함</span>
                </button>
                <button
                  type="button"
                  className="skip-option"
                  onClick={() => {
                    setSheet(null);
                    actions.skipDays(365);
                  }}
                >
                  <strong>1년 보내기</strong>
                  <span>365일 진행 · 생일·성장·진급 포함</span>
                </button>
              </div>
              <p className="sheet-note sheet-note--small">현재: {player.name} · {age}세 · {formatKoreanMoney(player.money)}</p>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
