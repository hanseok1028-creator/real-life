import { useEffect, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { NpcAvatar } from './NpcAvatar';
import { SceneBackdrop } from './SceneBackdrop';
import { getHangoutActivities, getPromisePlace, type RelationGroup } from '../constants/hangouts';
import { formatManWon } from '../services/core';
import { getHangoutTopics, npcKindLabel } from '../services/relations';
import { useGameState } from '../state/useGameState';
import { useBackLayer } from '../state/BackNavigation';

const WEATHER_ICON: Record<string, string> = {
  sun: '☀️',
  cloud: '⛅',
  rain: '🌧️',
  snow: '❄️',
};

/**
 * 약속 장소에서의 만남 씬 — 장소 웹툰 배경 위에 플레이어 아바타와 NPC 얼굴이 나란히 서고,
 * 선택형 대화 주제·직접 입력·장소별 활동·헤어지기를 실제 상태 변화와 함께 진행한다.
 */
export function HangoutOverlay() {
  const { state, actions } = useGameState();
  const world = state.world;
  const promiseId = state.hangoutPromiseId;
  const [text, setText] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const linesLength = world?.promises.find((item) => item.id === promiseId)?.hangoutLines?.length ?? 0;

  // 뒤로가기: 약속 장소 만남 씬을 닫고 홈으로
  useBackLayer(Boolean(promiseId), () => actions.closeHangout());

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [linesLength, promiseId]);

  if (!world || !promiseId) return null;
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise) return null;
  const finished = !promise.inProgress && promise.status === 'kept';
  if (!promise.inProgress && !finished) return null;
  const npc = world.npcs[promise.npcId];
  if (!npc) return null;

  const player = world.player;
  const place = getPromisePlace(promise.placeId, promise.place);
  const relation = world.relations[npc.id];
  const roster = Object.values(world.npcs);
  const group: RelationGroup = npc.kind === 'lover' ? 'lover' : npc.kind === 'spouse' ? 'spouse' : 'friend';
  const isCouple = group === 'lover' || group === 'spouse';
  const topics = finished ? [] : getHangoutTopics(world, promise);
  const activities = finished ? [] : getHangoutActivities(place.placeId, npc.kind);
  const lines = promise.hangoutLines ?? [];
  const clock = `${String(world.time.hour).padStart(2, '0')}:${String(world.time.minute).padStart(2, '0')}`;

  const send = () => {
    const content = text.trim();
    if (!content) return;
    actions.sendHangoutText(promise.id, content);
    setText('');
  };

  return (
    <div className="hangout-overlay" role="dialog" aria-modal="true" aria-label={`${npc.name}과의 만남`} data-hangout={promise.id}>
      <div className="hangout-shell">
        <section className="hangout-scene" aria-label={`${place.name} 배경`}>
          <SceneBackdrop place={place.placeId} weather={world.weather.icon} hour={world.time.hour} />

          <div className="hangout-scene__top">
            <span className="hangout-chip hangout-chip--place" data-hangout-place={place.placeId}>
              {place.icon} {place.name}
            </span>
            <span className="hangout-chip">
              {clock}
            </span>
            <span className="hangout-chip">
              {WEATHER_ICON[world.weather.icon] ?? '☀️'} {world.weather.condition} {world.weather.temperatureC}° · {world.weather.season}
            </span>
          </div>

          <div className="hangout-duo">
            <div className="hangout-duo__person hangout-duo__person--player">
              <Avatar
                className="hangout-duo__avatar"
                stage={player.stage}
                gender={player.gender}
                mood={player.emotion.mood}
              />
              <span className="hangout-name">{player.name}</span>
            </div>

            <span className={`hangout-duo__heart${isCouple ? ' hangout-duo__heart--love' : ''}`} aria-hidden="true">
              {isCouple ? '💖' : '🤝'}
            </span>

            <div className="hangout-duo__person hangout-duo__person--npc">
              <NpcAvatar npc={npc} roster={roster} size="lg" className="hangout-duo__npc" />
              <span className="hangout-name">
                {npc.name}
                <em>{npcKindLabel(npc.kind)}</em>
              </span>
            </div>
          </div>

          <div className="hangout-scene__stats" aria-label="현재 관계와 감정">
            <span>💗 친밀 {relation?.intimacy ?? 0}</span>
            <span>🤝 신뢰 {relation?.trust ?? 0}</span>
            <span>⚡ 갈등 {relation?.conflict ?? 0}</span>
            <em>
              {isCouple ? '♥' : '😊'} {npc.emotion.label} {npc.emotion.mood}
            </em>
          </div>
        </section>

        <section className="hangout-panel" aria-label="만남 대화와 활동">
          <div className="hangout-bubbles" aria-live="polite" data-hangout-log>
            {lines.map((line) => {
              if (line.speaker === 'system') {
                return (
                  <div key={line.id} className={`hangout-sys${line.kind === 'activity' ? ' hangout-sys--activity' : ''}`}>
                    <span>{line.text}</span>
                  </div>
                );
              }
              const mine = line.speaker === 'player';
              return (
                <div key={line.id} className={`hangout-bubble-row${mine ? ' is-mine' : ''}`}>
                  <span className="hangout-bubble-row__who">{mine ? player.name : npc.name}</span>
                  <div
                    className={`hangout-bubble${mine ? ' hangout-bubble--mine' : ''}${line.kind === 'farewell' ? ' hangout-bubble--farewell' : ''}${line.kind === 'activity' ? ' hangout-bubble--activity' : ''}`}
                  >
                    {line.text}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {finished ? (
            <div className="hangout-done">
              <p className="hangout-done__note">
                {place.icon} {place.name}에서의 약속을 지켰어요 · 친밀 {relation?.intimacy ?? 0} · 신뢰 {relation?.trust ?? 0}
              </p>
              <button type="button" className="primary-button primary-button--full" data-action="hangout-close" onClick={() => actions.closeHangout()}>
                🏠 홈으로 돌아가기
              </button>
            </div>
          ) : (
            <div className="hangout-controls">
              <div className="hangout-controls__block">
                <span className="hangout-label">💬 대화 주제</span>
                <div className="hangout-chips" role="group" aria-label="대화 주제 선택">
                  {topics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      className="hangout-chip-btn"
                      data-hangout-topic={topic.id}
                      onClick={() => actions.chooseHangoutTopic(promise.id, topic.id)}
                    >
                      <span aria-hidden="true">{topic.icon}</span> {topic.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="hangout-controls__block">
                <span className="hangout-label">🎯 함께할 활동</span>
                <div className="hangout-chips" role="group" aria-label="함께할 활동 선택">
                  {activities.map((activity) => {
                    const affordable = !activity.cost || player.money + player.savings >= activity.cost;
                    return (
                      <button
                        key={activity.id}
                        type="button"
                        className="hangout-chip-btn hangout-chip-btn--activity"
                        data-hangout-activity={activity.id}
                        disabled={!affordable}
                        title={affordable ? activity.description : `돈이 부족해요 (${formatManWon(activity.cost ?? 0)} 필요)`}
                        onClick={() => actions.doHangoutActivity(promise.id, activity.id)}
                      >
                        <span aria-hidden="true">{activity.icon}</span> {activity.label}
                        <em>
                          {activity.minutes}분{activity.cost ? ` · ${formatManWon(activity.cost)}` : ''}
                        </em>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="hangout-input-row">
                <input
                  className="text-input"
                  value={text}
                  placeholder={`${npc.name}에게 한마디…`}
                  aria-label="만남 대화 입력"
                  data-input="hangout-message"
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      send();
                    }
                  }}
                />
                <button type="button" className="primary-button hangout-send" data-action="hangout-send" disabled={!text.trim()} onClick={send}>
                  전송
                </button>
              </div>

              <button type="button" className="hangout-bye" data-action="hangout-finish" onClick={() => actions.finishHangout(promise.id)}>
                👋 헤어지기
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
