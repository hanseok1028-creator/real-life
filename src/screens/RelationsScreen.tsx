import { useEffect, useRef, useState } from 'react';
import { NpcAvatar, NpcAvatarStack } from '../components/NpcAvatar';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  GIFT_TIERS,
  getTodayPromises,
  getUpcomingPromises,
  isNpcBusyAt,
  npcKindLabel,
  relationTone,
} from '../services/relations';
import {
  PROMISE_HOURS,
  PROMISE_PLACES,
  canContactForHangout,
  formatHourLabel,
  getPromisePlace,
  getQuickPhrases,
} from '../constants/hangouts';
import { getRegion } from '../constants/regions';
import { addDays, formatDateLabel, getAge, sameDate, weekdayIndex } from '../services/time';
import { useGameState } from '../state/useGameState';
import { useBackLayer } from '../state/BackNavigation';
import { getPlayerSpeechProfile, speechHintFor } from '../services/speechDevelopment';
import type { ConversationThread, GameDate, Npc, NpcKind, PlaceType, PromiseItem, World } from '../types/game';
import { formatKoreanMoney } from '../utils/format';

type RelationTab = 'list' | 'messages';

const GROUPS: { id: string; label: string; kinds: NpcKind[] }[] = [
  { id: 'family', label: '가족', kinds: ['parent', 'sibling'] },
  { id: 'friend', label: '친구', kinds: ['friend'] },
  { id: 'love', label: '연인 · 배우자', kinds: ['lover', 'spouse'] },
  { id: 'child', label: '자녀', kinds: ['child'] },
  { id: 'other', label: '직장 동료 · 기타', kinds: ['colleague', 'teacher', 'neighbor', 'other'] },
];

const QUICK_PHRASES = ['보고 싶어', '고마워!', '미안해', '같이 놀자', 'ㅋㅋㅋㅋ', '힘들어…', '사랑해 ♥', '축하해!'];

function promiseTimeText(promise: PromiseItem): string {
  return promise.minute ? formatHourLabel(promise.hour, promise.minute) : `${promise.hour}시`;
}

export function RelationsScreen() {
  const { state } = useGameState();
  const world = state.world;
  const [tab, setTab] = useState<RelationTab>('list');
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(null);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [inviteNpcId, setInviteNpcId] = useState<string | null>(null);
  // 뒤로가기: 가장 안쪽(최근에 연 것)부터 한 단계씩 닫는다
  useBackLayer(tab === 'messages', () => setTab('list'));
  useBackLayer(selectedThreadId !== null, () => setSelectedThreadId(null));
  useBackLayer(selectedNpcId !== null, () => setSelectedNpcId(null));
  useBackLayer(showGroupModal, () => setShowGroupModal(false));
  useBackLayer(inviteNpcId !== null, () => setInviteNpcId(null));
  if (!world) return null;

  const npcs = Object.values(world.npcs).filter((npc) => npc.met || npc.kind !== 'other');
  const unread = world.threads.reduce((sum, thread) => sum + thread.unread, 0);
  const selectedNpc = selectedNpcId ? world.npcs[selectedNpcId] : null;
  const selectedThread = selectedThreadId ? world.threads.find((thread) => thread.id === selectedThreadId) ?? null : null;
  const inviteNpc = inviteNpcId ? world.npcs[inviteNpcId] ?? null : null;

  return (
    <main className="screen sub-screen" aria-label="관계 화면">
      <ScreenHeader title="관계" subtitle={`가까운 사람 ${npcs.length}명 · 새 메시지 ${unread}건`} />
      <div className="subtabs" role="tablist" aria-label="관계 항목">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'list'}
          className={`subtabs__button${tab === 'list' ? ' is-active' : ''}`}
          data-relation-tab="list"
          onClick={() => setTab('list')}
        >
          관계 목록
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'messages'}
          className={`subtabs__button${tab === 'messages' ? ' is-active' : ''}`}
          data-relation-tab="messages"
          onClick={() => setTab('messages')}
        >
          메시지 {unread > 0 ? <span className="badge-count">{unread}</span> : null}
        </button>
      </div>

      {tab === 'list' ? (
        <div className="screen-scroll">
          <UpcomingPromises world={world} />
          <RelationList world={world} onSelect={(id) => setSelectedNpcId(id)} />
        </div>
      ) : (
        <div className="screen-scroll screen-scroll--chat">
          {selectedThread ? (
            <ChatView world={world} thread={selectedThread} onBack={() => setSelectedThreadId(null)} onInvite={(npcId) => setInviteNpcId(npcId)} />
          ) : (
            <ThreadList
              world={world}
              onOpen={(threadId) => {
                setSelectedThreadId(threadId);
              }}
              onCreateGroup={() => setShowGroupModal(true)}
            />
          )}
        </div>
      )}

      {selectedNpc ? (
        <NpcActionSheet
          world={world}
          npc={selectedNpc}
          onClose={() => setSelectedNpcId(null)}
          onInvite={() => setInviteNpcId(selectedNpc.id)}
          onOpenChat={(threadId) => {
            setSelectedNpcId(null);
            setTab('messages');
            setSelectedThreadId(threadId);
          }}
        />
      ) : null}

      {showGroupModal ? <GroupModal world={world} onClose={() => setShowGroupModal(false)} onCreated={(threadId) => { setShowGroupModal(false); setTab('messages'); setSelectedThreadId(threadId); }} /> : null}

      {inviteNpc ? (
        <HangoutInviteModal
          world={world}
          npc={inviteNpc}
          onClose={() => setInviteNpcId(null)}
          onSent={(npcId) => {
            setInviteNpcId(null);
            setSelectedNpcId(null);
            setTab('messages');
            setSelectedThreadId(`dm:${npcId}`);
          }}
        />
      ) : null}
    </main>
  );
}

function UpcomingPromises({ world }: { world: World }) {
  const { actions } = useGameState();
  const promises = getUpcomingPromises(world);
  if (promises.length === 0) return null;
  const todayIndex = Date.UTC(world.time.year, world.time.month - 1, world.time.day);
  return (
    <section className="card promise-list-card" aria-labelledby="upcoming-promises-title">
      <div className="card__head">
        <h2 id="upcoming-promises-title">다가오는 약속</h2>
        <span className="card__meta">{promises.length}개</span>
      </div>
      <ul className="promise-list">
        {promises.map((promise) => {
          const npc = world.npcs[promise.npcId];
          const place = getPromisePlace(promise.placeId, promise.place);
          const isToday = sameDate(promise.date, world.time);
          const isDate = promise.purpose === 'date' || npc?.kind === 'lover' || npc?.kind === 'spouse';
          const canHangout = Boolean(npc && canContactForHangout(npc.kind));
          const dday = Math.max(0, Math.round((Date.UTC(promise.date.year, promise.date.month - 1, promise.date.day) - todayIndex) / 86_400_000));
          return (
            <li key={promise.id} className={`promise-row${isToday ? ' is-today' : ''}`} data-promise-row={promise.id}>
              <div className="promise-row__main">
                <strong>
                  {place.icon} {promise.date.month}월 {promise.date.day}일 {promiseTimeText(promise)} · {place.name}
                </strong>
                <span>
                  {npc?.name ?? '상대'} · {promise.status === 'pending' ? '상대가 제안함 · 수락 대기' : isDate ? '데이트' : '놀기'}
                  {isToday && promise.preContactSent ? ' · 상대가 먼저 연락왔어요!' : ''}
                </span>
              </div>
              {promise.status === 'pending' ? (
                <div className="promise-row__actions">
                  <button type="button" className="mini-button mini-button--primary" data-promise-accept={promise.id} onClick={() => actions.respondPromise(promise.id, true)}>
                    수락
                  </button>
                  <button type="button" className="mini-button" onClick={() => actions.respondPromise(promise.id, false)}>
                    거절
                  </button>
                </div>
              ) : isToday && canHangout ? (
                <div className="promise-row__actions">
                  <button type="button" className="mini-button mini-button--primary" data-promise-go={promise.id} onClick={() => actions.openHangout(promise.id)}>
                    만나러 가기
                  </button>
                  <button type="button" className="mini-button" data-promise-contact="departed" onClick={() => actions.contactPromise(promise.id, 'departed')}>
                    출발!
                  </button>
                  <button type="button" className="mini-button" data-promise-contact="arrived" onClick={() => actions.contactPromise(promise.id, 'arrived')}>
                    도착!
                  </button>
                </div>
              ) : isToday ? (
                <button type="button" className="mini-button mini-button--primary" data-promise-keep={promise.id} onClick={() => actions.keepPromise(promise.id)}>
                  약속 지키기
                </button>
              ) : (
                <span className="chip promise-row__dday">{dday === 0 ? '오늘' : `${dday}일 뒤`}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RelationList({ world, onSelect }: { world: World; onSelect: (npcId: string) => void }) {
  const npcs = Object.values(world.npcs);
  return (
    <>
      <section className="card" aria-labelledby="relation-summary-title">
        <div className="card__head">
          <h2 id="relation-summary-title">인간관계 요약</h2>
          <span className="card__meta">신뢰 · 친밀감 · 갈등 · 기억</span>
        </div>
        <div className="family-summary-row">
          {GROUPS.map((group) => {
            const count = npcs.filter((npc) => group.kinds.includes(npc.kind) && npc.alive).length;
            return (
              <span key={group.id} className="chip">
                {group.label} {count}
              </span>
            );
          })}
        </div>
        <p className="card__foot">관계는 숫자 하나가 아니라 신뢰·친밀감·갈등과 기억으로 따로 관리됩니다. NPC들도 시간이 흐르면 스스로 취업·연애·결혼·이사를 합니다.</p>
      </section>

      {GROUPS.map((group) => {
        const members = npcs.filter((npc) => group.kinds.includes(npc.kind));
        if (members.length === 0) return null;
        return (
          <section key={group.id} className="card" aria-labelledby={`group-${group.id}`}>
            <div className="card__head">
              <h2 id={`group-${group.id}`}>{group.label}</h2>
              <span className="card__meta">{members.length}명</span>
            </div>
            <ul className="relation-cards">
              {members.map((npc) => {
                const relation = world.relations[npc.id];
                const dm = world.threads.find((thread) => thread.id === `dm:${npc.id}`);
                return (
                  <li key={npc.id}>
                    <button type="button" className={`relation-card${npc.alive ? '' : ' is-deceased'}`} data-npc-card={npc.id} onClick={() => onSelect(npc.id)}>
                      <NpcAvatar npc={npc} roster={npcs} size="md" decorative muted={!npc.alive} className="relation-card__avatar" />
                      <span className="relation-card__body">
                        <span className="relation-card__top">
                          <strong>{npc.name}</strong>
                          <span className="relation-card__meta">
                            {npc.age}세 · {npc.jobTitle}
                            {npc.alive ? '' : ' · 별세'}
                          </span>
                        </span>
                        <span className="relation-card__sub">
                          {npc.kind === 'parent' || npc.kind === 'sibling' ? npc.bio || npc.personality.join(', ') : `${npc.jobTitle} · ${getRegion(npc.regionId).shortName}`}
                        </span>
                        <span className="relation-card__metrics">
                          <span>신뢰 {relation?.trust ?? 0}</span>
                          <span>친밀 {relation?.intimacy ?? 0}</span>
                          <span>갈등 {relation?.conflict ?? 0}</span>
                          <em>{relationTone(relation)}</em>
                        </span>
                      </span>
                      {dm && dm.unread > 0 ? <span className="unread-dot" aria-label={`읽지 않은 메시지 ${dm.unread}개`}>{dm.unread}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function NpcActionSheet({ world, npc, onClose, onInvite, onOpenChat }: { world: World; npc: Npc; onClose: () => void; onInvite: () => void; onOpenChat: (threadId: string) => void }) {
  const { actions } = useGameState();
  const roster = Object.values(world.npcs);
  const relation = world.relations[npc.id];
  const player = world.player;
  const playerAge = getAge(player.birthDate, world.time);
  const dm = world.threads.find((thread) => thread.id === `dm:${npc.id}`);
  const hasPartner = Object.values(world.npcs).some((item) => item.alive && (item.kind === 'lover' || item.kind === 'spouse'));
  const canConfess = npc.kind === 'friend' && npc.alive && playerAge >= 19 && npc.age >= 19 && !hasPartner && !npc.spouseId;
  const canPropose = npc.kind === 'lover' && npc.alive && playerAge >= 19;
  const canChild = npc.kind === 'spouse' && npc.alive && playerAge >= 19 && playerAge <= 48 && !player.pregnancy;
  const canHangout = npc.alive && canContactForHangout(npc.kind);
  const isDate = npc.kind === 'lover' || npc.kind === 'spouse';

  return (
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label={`${npc.name} 상세`} onClick={(event) => event.stopPropagation()}>
        <div className="sheet-head">
          <h2>
            {npc.name} <span className="sheet-head__sub">{npcKindLabel(npc.kind)} · {npc.age}세</span>
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="sheet-body">
          <div className="npc-sheet-hero">
            <NpcAvatar npc={npc} roster={roster} size="lg" decorative muted={!npc.alive} className="npc-sheet-hero__avatar" />
            <div>
              <strong>{npc.jobTitle}{npc.company ? ` · ${npc.company}` : ''}</strong>
              <span>
                {getRegion(npc.regionId).shortName} 거주 · {npc.lifeStatus}
              </span>
              <span>{npc.personality.join(', ')}</span>
            </div>
          </div>

          {relation ? (
            <div className="meter-list meter-list--three">
              <SimpleMeter label="신뢰" value={relation.trust} tone="indigo" />
              <SimpleMeter label="친밀감" value={relation.intimacy} tone="mint" />
              <SimpleMeter label="갈등" value={relation.conflict} tone="rose" />
            </div>
          ) : null}
          {relation ? <p className="inline-note">관계 상태: {relationTone(relation)} · 교류 {relation.interactionCount}회</p> : null}

          <h3 className="sub-title">연락하고 만나기</h3>
          <div className="button-grid-2">
            <button type="button" className="secondary-button" data-npc-action="call" onClick={() => actions.callNpc(npc.id)}>
              📞 전화하기 (15분)
            </button>
            <button
              type="button"
              className="secondary-button"
              data-npc-action="chat"
              onClick={async () => {
                const threadId = dm?.id ?? (await actions.ensureChat(npc.id));
                if (threadId) onOpenChat(threadId);
              }}
            >
              💬 문자 보내기
            </button>
            <button type="button" className="secondary-button" data-npc-action="meet" onClick={() => actions.meetNpc(npc.id)}>
              🤝 만나기 (2시간)
            </button>
            {canHangout ? (
              <button type="button" className="secondary-button secondary-button--prominent" data-npc-action="hangout-invite" onClick={onInvite}>
                {isDate ? '💕 데이트 신청하기' : '🌳 놀자고 연락하기'}
              </button>
            ) : (
              <button type="button" className="secondary-button" data-npc-action="meetup" onClick={() => actions.proposeMeetup(npc.id)}>
                📅 약속 잡기 (내일 15시)
              </button>
            )}
            {relation && relation.conflict > 0 ? (
              <button type="button" className="secondary-button" onClick={() => actions.reconcileNpc(npc.id)}>
                🕊️ 화해하기 (30분)
              </button>
            ) : null}
            {canConfess ? (
              <button type="button" className="secondary-button" onClick={() => actions.confessNpc(npc.id)}>
                💗 고백하기 (30분)
              </button>
            ) : null}
            {canPropose ? (
              <button type="button" className="secondary-button" onClick={() => actions.proposeNpc(npc.id)}>
                💍 청혼하기 (1시간)
              </button>
            ) : null}
            {canChild ? (
              <button type="button" className="secondary-button" onClick={() => actions.planChild()}>
                👶 자녀 계획하기 (30분)
              </button>
            ) : null}
          </div>

          <h3 className="sub-title">선물 보내기</h3>
          <div className="gift-row">
            {GIFT_TIERS.map((tier) => (
              <button
                key={tier.id}
                type="button"
                className="gift-button"
                disabled={player.money + player.savings < tier.cost}
                onClick={() => actions.sendGift(npc.id, tier.id)}
              >
                <strong>🎁 {tier.label}</strong>
                <span>친밀감 +{tier.intimacy} · 신뢰 +{tier.trust}</span>
              </button>
            ))}
          </div>

          <h3 className="sub-title">프로필</h3>
          <dl className="detail-list">
            <div className="detail-list__row">
              <dt>외모</dt>
              <dd>
                {npc.appearance.face}, {npc.appearance.hair}, {npc.appearance.style} ({npc.appearance.score})
              </dd>
            </div>
            <div className="detail-list__row">
              <dt>재산</dt>
              <dd>{formatKoreanMoney(npc.wealth)}</dd>
            </div>
            <div className="detail-list__row">
              <dt>목표</dt>
              <dd>{npc.goals.join(', ')}</dd>
            </div>
            <div className="detail-list__row">
              <dt>감정</dt>
              <dd>
                {npc.emotion.label} ({npc.emotion.mood}/100)
              </dd>
            </div>
            <div className="detail-list__row">
              <dt>일정</dt>
              <dd>{npc.schedule.map((slot) => `${slot.startHour}~${slot.endHour}시 ${slot.activity}`).join(' / ')}</dd>
            </div>
          </dl>

          {relation && relation.memories.length > 0 ? (
            <>
              <h3 className="sub-title">함께한 기억</h3>
              <ul className="memory-list">
                {relation.memories.slice(0, 8).map((memory) => (
                  <li key={memory.id}>
                    <span>{memory.dateLabel}</span>
                    <p>{memory.text}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {npc.lifeLog.length > 0 ? (
            <>
              <h3 className="sub-title">상대의 최근 삶</h3>
              <ul className="memory-list">
                {npc.lifeLog.slice(0, 6).map((entry, index) => (
                  <li key={`${index}-${entry.dateLabel}`}>
                    <span>{entry.dateLabel}</span>
                    <p>{entry.text}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SimpleMeter({ label, value, tone }: { label: string; value: number; tone: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="meter meter--compact">
      <div className="meter__head">
        <span>{label}</span>
        <strong>{clamped}</strong>
      </div>
      <div className="meter__track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={clamped}>
        <div className={`meter__fill meter__fill--${tone}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

function ThreadList({ world, onOpen, onCreateGroup }: { world: World; onOpen: (threadId: string) => void; onCreateGroup: () => void }) {
  const threads = [...world.threads].sort((a, b) => (b.lastActivityDay ?? 0) - (a.lastActivityDay ?? 0));
  const roster = Object.values(world.npcs);
  return (
    <>
      <div className="thread-toolbar">
        <span className="card__meta">DM과 단체 대화</span>
        <button type="button" className="mini-button mini-button--primary" data-action="new-group" onClick={onCreateGroup}>
          + 단체 대화 만들기
        </button>
      </div>
      {threads.length === 0 ? (
        <p className="muted-text">아직 대화가 없습니다.</p>
      ) : (
        <ul className="thread-list">
          {threads.map((thread) => {
            const last = thread.messages[thread.messages.length - 1];
            const lastSender = last && last.senderId !== 'player' ? world.npcs[last.senderId]?.name : null;
            const dmNpc = thread.type === 'dm' ? world.npcs[thread.participantIds[0]] : null;
            const groupMembers = thread.type === 'group' ? thread.participantIds.map((id) => world.npcs[id]).filter(Boolean) : [];
            return (
              <li key={thread.id}>
                <button type="button" className={`thread-item${thread.unread > 0 ? ' has-unread' : ''}`} data-thread={thread.id} onClick={() => onOpen(thread.id)}>
                  {dmNpc ? (
                    <NpcAvatar npc={dmNpc} roster={roster} size="sm" decorative className="thread-item__avatar" />
                  ) : (
                    <NpcAvatarStack npcs={groupMembers} roster={roster} size="sm" className="thread-item__avatar" />
                  )}
                  <span className="thread-item__body">
                    <span className="thread-item__top">
                      <strong>
                        {thread.title}
                        {thread.type === 'group' ? <em> · {thread.participantIds.length}명</em> : null}
                      </strong>
                      <span>{last?.timeLabel ?? ''}</span>
                    </span>
                    <span className="thread-item__preview">
                      {last ? `${lastSender ? `${lastSender}: ` : last.senderId === 'player' ? '나: ' : ''}${last.text}` : '대화를 시작해 보세요'}
                    </span>
                  </span>
                  {thread.unread > 0 ? <span className="badge-count">{thread.unread}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function ChatView({ world, thread, onBack, onInvite }: { world: World; thread: ConversationThread; onBack: () => void; onInvite: (npcId: string) => void }) {
  const { actions } = useGameState();
  const [text, setText] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const speechHint = speechHintFor(getPlayerSpeechProfile(world.player, world.time));

  useEffect(() => {
    actions.markThreadRead(thread.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [thread.messages.length, thread.id]);

  const send = (value?: string) => {
    const content = (value ?? text).trim();
    if (!content) return;
    actions.sendMessage(thread.id, content);
    if (!value) setText('');
  };

  const dmNpcId = thread.type === 'dm' ? thread.participantIds[0] : null;
  const dmNpc = dmNpcId ? world.npcs[dmNpcId] : null;
  const roster = Object.values(world.npcs);
  const groupMembers = thread.type === 'group' ? thread.participantIds.map((id) => world.npcs[id]).filter(Boolean) : [];
  const canHangout = dmNpc ? canContactForHangout(dmNpc.kind) : false;
  const dmConflict = dmNpc ? (world.relations[dmNpc.id]?.conflict ?? 0) : 0;
  const quickPhrases = dmNpc ? getQuickPhrases(dmNpc.kind, dmConflict > 0) : QUICK_PHRASES;
  const todayPromise = dmNpcId && canHangout ? getTodayPromises(world, dmNpcId).find((item) => item.status === 'accepted') : undefined;
  const todayPlace = todayPromise ? getPromisePlace(todayPromise.placeId, todayPromise.place) : null;

  return (
    <div className="chat-view">
      <div className="chat-head">
        <button type="button" className="chat-head__back" onClick={onBack}>
          ← 목록
        </button>
        {dmNpc ? (
          <NpcAvatar npc={dmNpc} roster={roster} size="sm" decorative className="chat-head__avatar" />
        ) : (
          <NpcAvatarStack npcs={groupMembers} roster={roster} size="sm" className="chat-head__avatar" />
        )}
        <div className="chat-head__title">
          <strong>{thread.title}</strong>
          <span>{thread.type === 'group' ? `단체 대화 · ${thread.participantIds.map((id) => world.npcs[id]?.name ?? '').join(', ')}` : `${dmNpc ? `${npcKindLabel(dmNpc.kind)} · ${dmNpc.age}세` : ''}`}</span>
        </div>
        {dmNpc && canHangout ? (
          <button type="button" className="mini-button mini-button--primary chat-head__invite" data-action="chat-hangout-invite" onClick={() => onInvite(dmNpc.id)}>
            {dmNpc.kind === 'lover' || dmNpc.kind === 'spouse' ? '💕 데이트 신청' : '🌳 놀자고 연락'}
          </button>
        ) : null}
      </div>

      <div className="chat-messages" aria-live="polite">
        {thread.messages.map((message) => {
          const isMine = message.senderId === 'player';
          const sender = world.npcs[message.senderId];
          const promise = message.promiseId ? world.promises.find((item) => item.id === message.promiseId) : null;
          if (message.kind === 'system' || message.kind === 'call') {
            return (
              <div key={message.id} className="chat-system">
                <span>{message.text}</span>
                <em>{message.timeLabel}</em>
              </div>
            );
          }
          return (
            <div key={message.id} className={`chat-bubble-row${isMine ? ' is-mine' : ''}`}>
              {!isMine && thread.type === 'group' ? (
                <div className="chat-bubble-row__sender">
                  {sender ? <NpcAvatar npc={sender} roster={roster} size="xs" decorative /> : null}
                  <span className="chat-bubble-row__name">{sender?.name ?? '알 수 없음'}</span>
                </div>
              ) : null}
              <div className={`chat-bubble${isMine ? ' chat-bubble--mine' : ''}${message.mood === 'angry' ? ' chat-bubble--angry' : ''}`}>
                <p>{message.text}</p>
                {message.originalText && message.originalText !== message.text ? (
                  <span className="chat-bubble__original" title="플레이어가 하려던 말">
                    하려던 말: {message.originalText}
                  </span>
                ) : null}
                <em>{message.timeLabel}</em>
                {promise ? (
                  <div className="promise-card">
                    {promise.status === 'pending' ? (
                      <>
                        <span>
                        📅 약속 제안: {promise.date.month}월 {promise.date.day}일 {promiseTimeText(promise)} · {promise.place}
                      </span>
                        <div className="promise-card__actions">
                          <button type="button" className="mini-button mini-button--primary" data-promise-accept={promise.id} onClick={() => actions.respondPromise(promise.id, true)}>
                            수락
                          </button>
                          <button type="button" className="mini-button" onClick={() => actions.respondPromise(promise.id, false)}>
                            거절
                          </button>
                        </div>
                      </>
                    ) : (
                      <span>
                        📅 {promise.status === 'accepted' ? '수락한 약속' : promise.status === 'declined' ? '거절한 약속' : promise.status === 'kept' ? '지킨 약속' : promise.status === 'canceled' ? '취소한 약속' : '놓친 약속'} · {promise.date.month}월 {promise.date.day}일 {promiseTimeText(promise)} {promise.place}
                      </span>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input-area">
        {todayPromise && todayPlace && dmNpc ? (
          <div className="chat-promise-bar" data-chat-promise={todayPromise.id}>
            <span className="chat-promise-bar__info">
              📅 오늘 {promiseTimeText(todayPromise)} {todayPlace.name} 약속
            </span>
            <div className="chat-promise-bar__actions">
              <button type="button" className="mini-button" data-promise-contact="departed" onClick={() => actions.contactPromise(todayPromise.id, 'departed')}>
                출발했어!
              </button>
              <button type="button" className="mini-button mini-button--primary" data-promise-contact="arrived" onClick={() => actions.contactPromise(todayPromise.id, 'arrived')}>
                {todayPlace.name} 도착!
              </button>
              <button type="button" className="mini-button" data-promise-contact="late" onClick={() => actions.contactPromise(todayPromise.id, 'late')}>
                +30분 늦어
              </button>
              <button type="button" className="mini-button mini-button--danger" data-promise-contact="canceled" onClick={() => actions.contactPromise(todayPromise.id, 'canceled')}>
                취소할게
              </button>
            </div>
          </div>
        ) : null}
        <div className="quick-phrases" aria-label="빠른 문구">
          {quickPhrases.map((phrase) => (
            <button key={phrase} type="button" className="chip chip--button" data-quick-phrase={phrase} onClick={() => send(phrase)}>
              {phrase}
            </button>
          ))}
        </div>
        <div className="chat-input-row">
          <input
            className="text-input"
            value={text}
            placeholder={thread.type === 'group' ? '단체방에 메시지 보내기…' : `${thread.title}에게 메시지…`}
            aria-label="메시지 입력"
            data-input="chat-message"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                send();
              }
            }}
          />
          <button type="button" className="primary-button chat-send" data-action="send-message" disabled={!text.trim()} onClick={() => send()}>
            전송
          </button>
        </div>
        <p className="chat-hint">{speechHint ?? '문자 1통 = 5분 · 말투와 내용에 따라 신뢰·친밀감·갈등이 달라집니다.'}</p>
      </div>
    </div>
  );
}

function GroupModal({ world, onClose, onCreated }: { world: World; onClose: () => void; onCreated: (threadId: string) => void }) {
  const { actions } = useGameState();
  const roster = Object.values(world.npcs);
  const candidates = roster.filter((npc) => npc.alive && npc.met && npc.kind !== 'child' && npc.kind !== 'colleague' && npc.kind !== 'teacher');
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [result, setResult] = useState<string | null>(null);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const create = async () => {
    if (selected.length < 2) {
      setResult('2명 이상 선택해 주세요.');
      return;
    }
    actions.createGroup(selected, name.trim() || undefined);
    // 만들어진 스레드 ID를 찾기 위해 잠시 후 world에서 검색하는 대신 규칙으로 계산
    const existing = world.threads.find((thread) => thread.type === 'group' && [...thread.participantIds].sort().join(',') === [...selected].sort().join(','));
    if (existing) {
      onCreated(existing.id);
      return;
    }
    // 새로 만들어진 단체방은 groupCounter+1 규칙
    onCreated(`group:${world.groupCounter + 1}`);
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal-card group-modal" role="dialog" aria-modal="true" aria-label="단체 대화 만들기" onClick={(event) => event.stopPropagation()}>
        <h2 className="event-modal__title">단체 대화 만들기</h2>
        <p className="event-modal__text">함께 대화할 사람을 2명 이상 골라 주세요.</p>
        <div className="group-candidates">
          {candidates.map((npc) => (
            <button key={npc.id} type="button" className={`group-candidate${selected.includes(npc.id) ? ' is-selected' : ''}`} onClick={() => toggle(npc.id)}>
              <NpcAvatar npc={npc} roster={roster} size="xs" decorative />
              <span className="group-candidate__text">
                <span>{npc.name}</span>
                <em>{npcKindLabel(npc.kind)}</em>
              </span>
            </button>
          ))}
        </div>
        <input className="text-input" placeholder="단체방 이름 (비우면 자동)" value={name} onChange={(event) => setName(event.target.value)} />
        {result ? <p className="inline-note">{result}</p> : null}
        <div className="confirm-modal__actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            취소
          </button>
          <button type="button" className="primary-button" data-action="create-group" onClick={() => void create()}>
            만들기 ({selected.length})
          </button>
        </div>
      </div>
    </div>
  );
}

function HangoutInviteModal({ world, npc, onClose, onSent }: { world: World; npc: Npc; onClose: () => void; onSent: (npcId: string) => void }) {
  const { actions } = useGameState();
  const isDate = npc.kind === 'lover' || npc.kind === 'spouse';
  const roster = Object.values(world.npcs);
  const now = world.time;
  const today: GameDate = { year: now.year, month: now.month, day: now.day };
  const nowMinutes = now.hour * 60 + now.minute;
  const nowAbs = Date.UTC(today.year, today.month - 1, today.day) + nowMinutes * 60_000;
  const isAllowed = (date: GameDate, hour: number) => {
    const target = Date.UTC(date.year, date.month - 1, date.day) + hour * 3_600_000;
    return target - nowAbs >= 30 * 60_000;
  };

  const dayOptions: { key: string; label: string; date: GameDate }[] = [
    { key: 'today', label: '오늘', date: today },
    { key: 'tomorrow', label: '내일', date: addDays(today, 1) },
  ];
  const wd = weekdayIndex(today);
  if (wd >= 1 && wd <= 5) {
    const sat = addDays(today, 6 - wd);
    const sun = addDays(sat, 1);
    dayOptions.push({ key: 'sat', label: `토요일 (${sat.month}/${sat.day})`, date: sat });
    dayOptions.push({ key: 'sun', label: `일요일 (${sun.month}/${sun.day})`, date: sun });
  } else if (wd === 6) {
    const sun = addDays(today, 1);
    dayOptions.push({ key: 'sun', label: `일요일 (${sun.month}/${sun.day})`, date: sun });
  } else {
    const sat = addDays(today, 6);
    dayOptions.push({ key: 'sat', label: `토요일 (${sat.month}/${sat.day})`, date: sat });
  }

  const quickTodayHour = Math.min(20, Math.max(10, Math.ceil((nowMinutes + 120) / 60)));
  const firstTodayHour = PROMISE_HOURS.find((h) => isAllowed(today, h)) ?? null;
  const initialDayKey = firstTodayHour !== null ? 'today' : 'tomorrow';
  const pickHour = (key: string) => {
    const date = dayOptions.find((option) => option.key === key)?.date ?? today;
    const preferred = key === 'today' ? quickTodayHour : 15;
    if (isAllowed(date, preferred)) return preferred;
    return PROMISE_HOURS.find((h) => isAllowed(date, h)) ?? 15;
  };

  const [dayKey, setDayKey] = useState(initialDayKey);
  const [hour, setHour] = useState(() => pickHour(initialDayKey));
  const [placeId, setPlaceId] = useState<PlaceType>(isDate ? 'cafe' : 'park');

  const selectedDay = dayOptions.find((option) => option.key === dayKey) ?? dayOptions[0];
  const place = getPromisePlace(placeId);
  const busy = isNpcBusyAt(npc, hour);
  const wrongRegion = npc.regionId !== world.player.regionId;
  const allowedHour = isAllowed(selectedDay.date, hour);
  const preview = isDate
    ? npc.kind === 'spouse'
      ? `여보, ${formatDateLabel(selectedDay.date, false)} ${formatHourLabel(hour)}에 ${place.name}에서 같이 시간 보내요!`
      : `우리 ${formatDateLabel(selectedDay.date, false)} ${formatHourLabel(hour)}에 ${place.name}에서 데이트 어때? 보고 싶어 ♥`
    : `${formatDateLabel(selectedDay.date, false)} ${formatHourLabel(hour)}에 ${place.name}에서 놀자! 시간 돼?`;

  const changeDay = (key: string) => {
    setDayKey(key);
    setHour(pickHour(key));
  };

  const submit = () => {
    if (!allowedHour || wrongRegion) return;
    actions.inviteHangout(npc.id, { date: selectedDay.date, hour, minute: 0, placeId });
    onSent(npc.id);
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal-card invite-modal" role="dialog" aria-modal="true" aria-label={`${npc.name}에게 ${isDate ? '데이트' : '놀자고'} 연락하기`} onClick={(event) => event.stopPropagation()}>
        <div className="invite-modal__head">
          <NpcAvatar npc={npc} roster={roster} size="md" decorative />
          <div className="invite-modal__titles">
            <h2>{isDate ? '💕 데이트 신청하기' : '🌳 놀자고 연락하기'}</h2>
            <p>
              {npc.name} ({npcKindLabel(npc.kind)} · {npc.age}세)에게 언제·어디서 만날지 정해 문자를 보내요.
            </p>
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>

        <div className="invite-modal__body">
          <section>
            <h3 className="invite-section__title">📅 언제</h3>
            <div className="chip-row invite-days">
              {dayOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  className={`chip chip--button${dayKey === option.key ? ' is-active' : ''}`}
                  data-invite-day={option.key}
                  onClick={() => changeDay(option.key)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {dayKey === 'today' ? (
              <div className="chip-row invite-quick-hours">
                <button
                  type="button"
                  className={`chip chip--button${hour === quickTodayHour ? ' is-active' : ''}`}
                  data-invite-quick="2h"
                  disabled={!isAllowed(today, quickTodayHour)}
                  onClick={() => setHour(quickTodayHour)}
                >
                  오늘 2시간 뒤 ({formatHourLabel(quickTodayHour)})
                </button>
                <button
                  type="button"
                  className={`chip chip--button${hour === 18 ? ' is-active' : ''}`}
                  data-invite-quick="18"
                  disabled={!isAllowed(today, 18)}
                  onClick={() => setHour(18)}
                >
                  저녁 18시
                </button>
              </div>
            ) : null}
            <div className="invite-hours" role="group" aria-label="시간 선택">
              {PROMISE_HOURS.map((h) => {
                const ok = isAllowed(selectedDay.date, h);
                const busyHour = ok && Boolean(isNpcBusyAt(npc, h));
                return (
                  <button
                    key={h}
                    type="button"
                    className={`invite-hour${hour === h ? ' is-active' : ''}${busyHour ? ' is-busy' : ''}`}
                    data-invite-hour={h}
                    disabled={!ok}
                    onClick={() => setHour(h)}
                  >
                    {formatHourLabel(h)}
                    {busyHour ? <em>바쁨</em> : null}
                  </button>
                );
              })}
            </div>
            {busy ? (
              <p className="invite-note invite-note--warn">
                ⚠️ {formatHourLabel(hour)}에 {npc.name}은(는) “{busy}” 중이에요. 다른 시간을 제안할 수 있어요.
              </p>
            ) : null}
          </section>

          <section>
            <h3 className="invite-section__title">📍 어디서</h3>
            <div className="invite-places">
              {PROMISE_PLACES.map((option) => (
                <button
                  key={option.placeId}
                  type="button"
                  className={`invite-place${placeId === option.placeId ? ' is-active' : ''}`}
                  data-invite-place={option.placeId}
                  onClick={() => setPlaceId(option.placeId)}
                >
                  <span className="invite-place__icon" aria-hidden="true">
                    {option.icon}
                  </span>
                  <span className="invite-place__body">
                    <strong>{option.name}</strong>
                    <em>{option.description}</em>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <p className="invite-preview">📨 “{preview}”</p>
          {wrongRegion ? (
            <p className="invite-note invite-note--warn">{npc.name}은(는) 다른 지역에 있어요. 가까운 곳에 있을 때 약속을 잡을 수 있어요.</p>
          ) : (
            <p className="invite-note">문자를 보내면 상대가 일정·성격·신뢰·친밀감·갈등을 보고 수락 / 다른 시간 제안 / 거절로 답장해요.</p>
          )}
        </div>

        <div className="confirm-modal__actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="primary-button"
            data-action="send-hangout-invite"
            disabled={!allowedHour || wrongRegion}
            onClick={submit}
          >
            {isDate ? '💕 데이트 신청 보내기' : '🌳 놀자고 연락 보내기'}
          </button>
        </div>
      </div>
    </div>
  );
}
