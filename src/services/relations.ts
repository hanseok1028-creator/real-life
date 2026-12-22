import type {
  ChatMessage,
  ConversationThread,
  GameDate,
  Npc,
  PlaceType,
  PromiseContactAction,
  PromiseItem,
  RelationState,
  World,
} from '../types/game';
import { getRegion } from '../constants/regions';
import {
  HANGOUT_TOPICS,
  PROMISE_PLACES,
  canContactForHangout,
  formatHourLabel,
  getHangoutActivities,
  getHangoutActivity,
  getPromisePlace,
  relationGroup,
  type HangoutActivityDef,
  type HangoutTopicDef,
  type RelationGroup,
} from '../constants/hangouts';
import { pickGivenName } from './character';
import type { Rng } from './rng';
import {
  addDiary,
  addMemory,
  adjustRelation,
  clamp100,
  ensureRelation,
  formatManWon,
  logTimeline,
  nowDateLabel,
  nowTimeLabel,
  shortNow,
  updateMood,
} from './core';
import { payFromAssets } from './economy';
import { addDays, addMinutes, compareDate, formatDateLabel, getAge, sameDate, toUtcMs, weekdayIndex } from './time';
import { getPlayerSpeechProfile, pickChildSpeechReply, transformPlayerSpeech, type SpeechProfile } from './speechDevelopment';
import { parsePromiseMessage } from './promiseNlp';

/* ------------------------------------------------------------------ */
/* 대화 스레드                                                         */
/* ------------------------------------------------------------------ */

export function ensureDmThread(world: World, npcId: string): ConversationThread {
  const existing = world.threads.find((thread) => thread.id === `dm:${npcId}`);
  if (existing) return existing;
  const npc = world.npcs[npcId];
  const thread: ConversationThread = {
    id: `dm:${npcId}`,
    type: 'dm',
    title: npc ? npc.name : '대화',
    participantIds: [npcId],
    messages: [],
    unread: 0,
    lastActivityDay: 0,
  };
  world.threads.unshift(thread);
  return thread;
}

export function createGroupThread(world: World, participantIds: string[], name?: string): { ok: boolean; message: string; threadId?: string } {
  const valid = participantIds.filter((id) => world.npcs[id] && world.npcs[id].alive);
  if (valid.length < 2) return { ok: false, message: '단체 대화는 친구·가족 2명 이상과 만들 수 있습니다.' };
  const sortedKey = [...valid].sort().join(',');
  const existing = world.threads.find(
    (thread) => thread.type === 'group' && [...thread.participantIds].sort().join(',') === sortedKey,
  );
  if (existing) return { ok: true, message: '이미 같은 멤버의 단체 대화가 있습니다.', threadId: existing.id };
  world.groupCounter += 1;
  const title = name?.trim() || `${valid.map((id) => world.npcs[id].name.slice(1)).join(', ')} 단체방`;
  const id = `group:${world.groupCounter}`;
  const thread: ConversationThread = {
    id,
    type: 'group',
    title,
    participantIds: valid,
    messages: [
      {
        id: `msg_${id}_0`,
        senderId: valid[0],
        text: `${world.npcs[valid[0]].name.slice(1)}이(가) 방을 만들었어요! 다들 반가워요 👋`,
        timeLabel: shortNow(world),
        kind: 'system',
      },
    ],
    unread: 0,
    lastActivityDay: Math.floor(Date.now() / 86_400_000),
  };
  world.threads.unshift(thread);
  for (const npcId of valid) {
    adjustRelation(world, npcId, { intimacy: 1 }, { text: `${title} 단체 대화에 함께하게 되었다.`, weight: 1 });
  }
  logTimeline(world, 'relation', `${valid.map((id) => world.npcs[id].name).join(', ')}과 단체 대화방을 만들었다.`);
  return { ok: true, message: '단체 대화방을 만들었습니다.', threadId: id };
}

export interface MessageAnalysis {
  trust: number;
  intimacy: number;
  conflict: number;
  tone: 'positive' | 'apology' | 'invite' | 'negative' | 'neutral';
}

/** 문자 내용의 키워드로 관계 수치 변화를 계산한다 */
export function analyzeMessage(text: string): MessageAnalysis {
  const t = text.trim();
  const has = (words: string[]) => words.some((w) => t.includes(w));
  if (has(['바보', '멍청', '꺼져', '미워', '싫어', '짜증', '최악', '화나', '닥쳐'])) {
    return { trust: -3, intimacy: -5, conflict: 9, tone: 'negative' };
  }
  if (has(['미안', '죄송', '잘못했', '용서'])) {
    return { trust: 3, intimacy: 2, conflict: -10, tone: 'apology' };
  }
  if (has(['만나', '놀자', '같이', '볼래', '커피', '밥 먹', '약속', '시간 돼', '언제'])) {
    return { trust: 1, intimacy: 4, conflict: -1, tone: 'invite' };
  }
  if (has(['고마', '사랑', '좋아', '예쁘', '멋지', '최고', '화이팅', '힘내', '축하', '보고 싶', '보고싶', '그리워', '재밌', 'ㅋㅋ', 'ㅎㅎ', '♥', '❤'])) {
    return { trust: 2, intimacy: 4, conflict: -2, tone: 'positive' };
  }
  return { trust: 0, intimacy: 1, conflict: 0, tone: 'neutral' };
}

function pushMessage(
  thread: ConversationThread,
  world: World,
  senderId: string,
  text: string,
  kind: ChatMessage['kind'] = 'text',
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  const message: ChatMessage = {
    id: `msg_${thread.id}_${thread.messages.length}_${world.time.year}${world.time.month}${world.time.day}`,
    senderId,
    text,
    timeLabel: shortNow(world),
    kind,
    ...extra,
  };
  thread.messages.push(message);
  if (thread.messages.length > 120) {
    thread.messages = thread.messages.slice(thread.messages.length - 120);
  }
  thread.lastActivityDay = Math.floor(Date.now() / 86_400_000);
  return message;
}

function pickReply<T>(pool: T[]): T {
  return pool[Math.floor(Math.random() * pool.length)];
}

function recentMissedPromise(world: World, npcId: string): PromiseItem | undefined {
  return world.promises.find((promise) => promise.npcId === npcId && promise.status === 'missed');
}

/** 관계 유형별 말투로 문자 답장을 고른다 (친구·연인·배우자는 확연히 다른 말투) */
function npcReply(world: World, npc: Npc, analysis: MessageAnalysis, originalText = ''): string {
  const relation = ensureRelation(world, npc.id);
  const intimacy = relation?.intimacy ?? 30;
  const conflict = relation?.conflict ?? 0;
  const group: RelationGroup | null = relationGroup(npc.kind);
  const t = originalText.trim();
  const has = (words: string[]) => words.some((word) => t.includes(word));
  const hour = world.time.hour;

  /* ---------- 부정적인 말 ---------- */
  if (analysis.tone === 'negative') {
    if (group === 'lover') return intimacy > 60 ? '여보… 그런 말 하면 나 진짜 상처야. 무슨 일 있어?' : '…기분이 나빠졌어. 왜 그러는 거야?';
    if (group === 'spouse') return '여보, 그런 말은 마음 아파. 무슨 일이야? 같이 이야기해.';
    if (group === 'friend') return intimacy > 60 ? '야… 그건 좀 아닌데 ㅠ 무슨 일 있어?' : '…기분이 나빠졌어.';
    return intimacy > 60 ? '왜 그러는 거야…? 무슨 일 있어?' : '…기분이 나빠졌어.';
  }

  /* ---------- 사과 ---------- */
  if (analysis.tone === 'apology') {
    const missed = recentMissedPromise(world, npc.id);
    if (missed) {
      if (group === 'lover') return '…미안하다고 해 줘서 고마워. 다음엔 꼭 같이 가자 ♥ 나 좀 서운했어.';
      if (group === 'spouse') return '알겠어, 여보. 다음엔 시간 꼭 확인하자. 나 기다렸단다.';
      if (group === 'friend') return '…알겠어. 다음엔 꼭 지켜 주라. 나 좀 서운했거든.';
    }
    if (group === 'lover') return pickReply(['괜찮아… 네가 미안하다고 하니까 다 풀렸어 ♥ 다음엔 바로 말해 ♥', '응, 나도 서운했지만 이제 괜찮아 ♥ 우리 사이지 뭐 ♥']);
    if (group === 'spouse') return pickReply(['알겠어, 여보. 마음 풀렸어. 다음엔 차분히 이야기하자.', '괜찮아. 서로 오해였던 거 알았으니 됐어.']);
    if (group === 'friend') return intimacy > 50 ? '괜찮아! 다음엔 그러지 말고 ㅋㅋ 나도 금방 푼다?' : '알겠어. 다음엔 조심해.';
    return intimacy > 50 ? '괜찮아, 나도 서운했지만 다 풀었어 :)' : '알겠어. 다음엔 조심해.';
  }

  /* ---------- 놀자/초대 ---------- */
  if (analysis.tone === 'invite') {
    const isBusy = npc.kind === 'colleague';
    if (group === 'lover') return pickReply(['좋아 ♥ 시간 맞춰서 꼭 보자! 몇 시가 좋아?', '당연히 좋지 ♥ 우리 다음에 어디 갈까?']);
    if (group === 'spouse') return pickReply(['좋아, 여보. 시간 맞춰 보자.', '그래! 내가 시간 비워 둘게.']);
    if (group === 'friend') return isBusy ? '이번 주는 일이 많아서… 다음에 보자!' : pickReply(['좋아! ㅋㅋ 시간 맞춰서 보자 😆', '오 ㄱㄱ! 언제가 좋은데?']);
    return isBusy ? '이번 주는 일이 많아서… 다음에 보자!' : '좋아! 시간 맞춰서 보자 😊';
  }

  /* ---------- 긍정·애정 표현 ---------- */
  if (analysis.tone === 'positive') {
    if (group === 'lover') return pickReply(['나도 사랑해 ♥ 항상 고마워, 내 사람.', '그 말만 들어도 하루가 완벽해 ♥', '나도 너무너무 좋아 ♥']);
    if (group === 'spouse') return pickReply(['나도 사랑해, 여보. 항상 고마워.', '고마워. 네가 있어서 든든해 ♥', '나도야. 오늘도 고맙고 사랑해 ♥']);
    if (group === 'friend') {
      return intimacy > 55
        ? pickReply(['ㅋㅋㅋ 고마워! 나도 너 좋아!', '헐 뭐야 ㅋㅋ 나 감동했잖아', '오 진짜? 고마워 ㅋㅋ'])
        : pickReply(['고마워 ㅋㅋ', '오 ㅋㅋ 땡큐!', 'ㅋㅋ 고맙다!']);
    }
    if (npc.kind === 'parent') return '우리 아가 말 잘 듣네 ㅎㅎ 항상 건강해!';
    if (npc.kind === 'child') return '헤헤 고마워! 최고야!';
    return intimacy > 65 ? '헐 고마워 ㅋㅋ 나도 너 좋아!' : '고마워 :)';
  }

  /* ---------- 질문·안부 (뭐해? / 밥 먹었어? / 안녕 / 잘 자) ---------- */
  const isQuestion = has(['뭐해', '뭐 해', '뭐하', '밥', '먹었', '어디', '지내', '잘 자', '굿밤', '안녕', '?']);
  if (isQuestion) {
    if (has(['잘 자', '굿밤', '자러'])) {
      if (group === 'lover') return pickReply(['응, 꿈에 내가 나오길 ♥ 잘 자, 사랑해 ♥', '잘 자 ♥ 내일 제일 먼저 연락할게 ♥']);
      if (group === 'spouse') return '잘 자, 여보. 내일 봐 ♥';
      if (group === 'friend') return 'ㅇㅇ 잘 자! 내일 보자 ㅋㅋ';
      return '안녕히 주무세요!';
    }
    if (has(['밥', '먹었'])) {
      if (group === 'lover') return pickReply(['나 방금 먹었어! 너는? 밥 꼭 챙겨 먹어 ♥', '아직인데… 뭐 맛있는 거 먹을래? 같이 ♥']);
      if (group === 'spouse') return pickReply(['나 먹었어. 여보는 먹었어?', '아직이야. 집 가서 같이 먹자.']);
      if (group === 'friend') return pickReply(['나 아직! 너는 뭐 먹었어? ㅋㅋ', '방금 먹었지! 너는?', '밥은 일단 먹어야 된다 ㅋㅋ']);
    }
    if (has(['뭐해', '뭐 해', '뭐하', '지내'])) {
      if (group === 'lover') return pickReply(['너 생각하는 중이었어 ♥ 너는?', '네 연락 기다리고 있었지 ㅎㅎ ♥', '좀 쉬고 있어! 보고 싶다 ♥']);
      if (group === 'spouse') return pickReply(['집에서 좀 쉬는 중이야. 여보는?', '네 연락 오길 기다렸지 ㅎㅎ', '책 보고 있어. 오늘은 좀 여유롭다.']);
      if (group === 'friend') return pickReply(['좀 쉬고 있어 ㅋㅋ 너는?', '친구랑 통화 중인데 지금 네 연락 왔다 ㅋㅋ', '배고파서 간식 찾는 중 ㅋㅋ']);
    }
    if (has(['안녕', '하이', 'ㅎㅇ'])) {
      if (group === 'lover') return '안녕 ♥ 오늘 하루도 사랑해 ♥';
      if (group === 'spouse') return '안녕, 여보. 잘 있었어?';
      if (group === 'friend') return 'ㅎㅇㅎㅇ ㅋㅋ 뭐 해?';
      return '안녕하세요 :)';
    }
    if (has(['어디'])) {
      if (group === 'lover') return '너 보고 싶어지는 곳… 농담이고 집 근처야 ♥';
      if (group === 'spouse') return '집이야. 여보는 어디야?';
      if (group === 'friend') return '나 지금 집이야! 너는?';
      return '집 근처에 있어요.';
    }
  }

  /* ---------- 시간대 배려 ---------- */
  if (hour >= 23 || hour < 6) {
    if (group === 'lover') return '이 시간에 아직 안 자고 뭐 해~ 얼른 자 ♥';
    if (group === 'spouse') return '여보, 늦었어. 얼른 자고 내일 이야기하자.';
    if (group === 'friend') return '야 이 시간에 안 자? 얼른 자라 ㅋㅋ';
  }

  /* ---------- 갈등이 쌓였을 때 ---------- */
  if (conflict >= 45 && group) {
    if (group === 'lover') return pickReply(['…응. 알겠어.', '요즘 좀 예민해서 그래. 미안.']);
    if (group === 'spouse') return pickReply(['알겠어… 오늘은 좀 피곤하네.', '응. 이야기는 나중에 해.']);
    return pickReply(['ㅇㅇ 알겠어…', '그래, 나중에 얘기하자.']);
  }

  /* ---------- 중립 잡담 ---------- */
  if (group === 'friend') {
    const friendPool = intimacy > 55
      ? ['오 진짜? ㅋㅋ 완전 좋다!', '그래서 어떻게 됐어? 궁금하다 ㅋㅋ', '좋은데? 다음에 만나면 더 얘기하자!', 'ㅋㅋㅋ 네 말은 항상 웃겨']
      : ['오 그래? ㅋㅋ', '그렇구나! 나중에 얘기하자!', '좋은데? ㅋㅋ'];
    return pickReply(friendPool);
  }
  if (group === 'lover') {
    return pickReply(['응 나도 생각하고 있었어 ♥', '오늘도 보고 싶다~ ♥', '그래 ♥ 무슨 이야기든 네 거 다 들어 줄게 ♥', '헤헤 항상 네 편이야 ♥']);
  }
  if (group === 'spouse') {
    return pickReply(['응, 저녁에 뭐 먹을까?', '다녀와서 이야기해 ♥', '오늘도 수고 많았어, 여보 ♥', '그래, 알겠어.']);
  }

  const neutralReplies: Record<string, string[]> = {
    parent: ['그래, 오늘은 어땠어?', '밥은 잘 챙겨 먹었어?', '항상 응원한다!'],
    sibling: ['ㅇㅇ 나도 그래', 'ㅋㅋㅋ 뭐 하는 중?', '주말에 볼까?'],
    child: ['엄마/아빠! 나 오늘 재밌었어!', '응응 알았어!'],
    colleague: ['넵 확인했습니다!', '오늘 업무 수고 많으셨어요!', '내일 뵙겠습니다!'],
    teacher: ['네, 열심히 해봐요!', '질문 있으면 언제든 물어보세요.'],
    neighbor: ['그래요~ 반가워요!', '좋은 하루 보내세요!'],
    other: ['응, 알겠어!', '그렇구나 :)'],
  };
  const pool = neutralReplies[npc.kind] ?? neutralReplies.other;
  return pickReply(pool);
}

/** 문자로 직접 약속을 잡을 때 상대가 제안한 다른 시간을 문자로 수락/거절하는 말 */
function promiseToneLine(group: RelationGroup, friend: string, lover: string, spouse: string): string {
  if (group === 'lover') return lover;
  if (group === 'spouse') return spouse;
  return friend;
}

export interface ChatSendResult {
  ok: boolean;
  message: string;
  /** 도착 연락으로 장소 만남 씬이 열려야 할 때의 약속 id */
  startHangoutPromiseId?: string;
}

/**
 * 문자로 직접 입력한 자연어로 약속을 잡는다.
 * "내일 오후 3시에 공원에서 놀자"처럼 한 번에 말하거나,
 * "놀자" → "내일" → "3시" → "공원"처럼 조금씩 이어 말해도 초안(thread.promiseDraft)을 기억해 확정한다.
 * 실제 수락·다른 시간 제안·거절은 기존 sendHangoutInvite 규칙을 그대로 쓴다.
 */
function handlePromiseChat(world: World, thread: ConversationThread, npc: Npc, text: string): ChatSendResult | null {
  const group = relationGroup(npc.kind);
  if (!group) return null;
  const today = world.time;
  const parsed = parsePromiseMessage(text, today);
  const todayPromises = getTodayPromises(world, npc.id).filter((promise) => promise.status === 'accepted');
  const todayPromise = todayPromises.find((promise) => !promise.inProgress) ?? todayPromises[0];
  const upcoming = getUpcomingPromises(world).filter((promise) => promise.npcId === npc.id);
  const pendingFromNpc = [...world.promises].reverse().find((promise) => promise.npcId === npc.id && promise.status === 'pending');
  const draft = thread.promiseDraft;

  /* ---- 1) 약속 당일 연락: 출발·도착·늦음·취소 ---- */
  if (parsed.contactAction) {
    if (todayPromise) {
      if (todayPromise.inProgress) return null;
      const res = contactPromise(world, todayPromise.id, parsed.contactAction);
      if (!res.ok) {
        pushMessage(thread, world, 'player', text, 'text');
        pushMessage(thread, world, npc.id, res.message, 'text', { mood: 'neutral' });
        return { ok: true, message: '메시지를 보냈습니다.' };
      }
      if (res.startHangout) {
        const hang = startHangout(world, todayPromise.id);
        if (hang.ok) return { ok: true, message: res.message, startHangoutPromiseId: todayPromise.id };
      }
      return { ok: true, message: res.message };
    }
    const hasOtherIntent = parsed.invite || Boolean(parsed.date) || parsed.hour !== undefined || Boolean(parsed.placeId);
    if (!hasOtherIntent && (parsed.contactAction === 'departed' || parsed.contactAction === 'arrived' || parsed.contactAction === 'late' || parsed.contactAction === 'canceled')) {
      if (upcoming.length > 0) {
        const next = upcoming[0];
        pushMessage(thread, world, 'player', text, 'text');
        const when = `${formatDateLabel(next.date, false)} ${formatHourLabel(next.hour, next.minute ?? 0)}`;
        const line = promiseToneLine(
          group,
          `우리 약속은 ${when} ${next.place}인데? 아직 시간 안 됐어 ㅋㅋ`,
          `우리 약속은 ${when} ${next.place}야 ♥ 아직 안 됐잖아~`,
          `여보, 우리 약속은 ${when} ${next.place}예요. 아직 시간이 안 됐어요.`,
        );
        pushMessage(thread, world, npc.id, line, 'text', { mood: 'neutral' });
        return { ok: true, message: '메시지를 보냈습니다.' };
      }
      if (parsed.contactAction !== 'canceled') {
        pushMessage(thread, world, 'player', text, 'text');
        const line = promiseToneLine(
          group,
          '어디 가는데? ㅋㅋ 우리 오늘 약속 없는데!',
          '어디 가는데~? 우리 오늘 약속 없잖아 ♥',
          '여보, 어디 가세요? 우리 오늘 약속은 없는데요.',
        );
        pushMessage(thread, world, npc.id, line, 'text', { mood: 'neutral' });
        return { ok: true, message: '메시지를 보냈습니다.' };
      }
    }
  }

  /* ---- 2) 상대가 문자로 제안한 다른 시간에 대한 수락·거절 ---- */
  const hasSlot = Boolean(parsed.date || parsed.hour !== undefined || parsed.placeId);
  if (pendingFromNpc && !parsed.invite && !hasSlot) {
    if (parsed.acceptPending) {
      const res = respondToPromise(world, pendingFromNpc.id, true);
      return { ok: true, message: res.message };
    }
    if (parsed.declinePending) {
      const res = respondToPromise(world, pendingFromNpc.id, false);
      return { ok: true, message: res.message };
    }
  }

  /* ---- 3) 약속 신청 (되묻기로 모은 초안 이어 쓰기 포함) ---- */
  const continuingDraft = Boolean(draft && (hasSlot || parsed.invite));
  if (!parsed.invite && !continuingDraft) {
    if (draft && /(관둬|됐어|취소|그만|다음에)/.test(text)) {
      delete thread.promiseDraft;
      pushMessage(thread, world, 'player', text, 'text');
      const line = promiseToneLine(group, 'ㅇㅇ 알겠어! 다음에 보자 ㅋㅋ', '응 알겠어~ 다음에 꼭 보자 ♥', '알겠어요, 여보. 다음에 보자고요.');
      pushMessage(thread, world, npc.id, line, 'text', { mood: 'neutral' });
      return { ok: true, message: '메시지를 보냈습니다.' };
    }
    return null;
  }

  let date = parsed.date ?? draft?.date;
  let hour = parsed.hour ?? draft?.hour;
  const minute = parsed.hour !== undefined ? parsed.minute : draft?.minute ?? 0;
  const placeId = parsed.placeId ?? draft?.placeId;

  // 시간 범위 확인 (약속은 오전 10시 ~ 오후 8시)
  if (hour !== undefined && (hour < 10 || hour > 20)) {
    pushMessage(thread, world, 'player', text, 'text');
    thread.promiseDraft = { date, placeId };
    const line = promiseToneLine(
      group,
      '약속은 오전 10시부터 오후 8시 사이에만 잡을 수 있어! 몇 시로 할까?',
      '약속은 오전 10시부터 오후 8시 사이에만 잡을 수 있어… 몇 시가 좋아? ♥',
      '여보, 약속은 오전 10시부터 오후 8시 사이로 잡아요. 몇 시가 좋을까요?',
    );
    pushMessage(thread, world, npc.id, line, 'text', { mood: 'neutral' });
    return { ok: true, message: '메시지를 보냈습니다.' };
  }

  // 날짜 없이 시간만 말하면: 오늘 중 아직 30분 이상 남았으면 오늘, 지났으면 내일로 알아듣는다
  if (!date && hour !== undefined) {
    const minutesAhead = minutesUntilTarget(world, today, hour, minute);
    date = minutesAhead >= 30 ? { year: today.year, month: today.month, day: today.day } : addDays(today, 1);
  }

  // 아직 못 말한 정보가 있으면 자연스럽게 되묻고 초안에 기억한다
  if (!date || hour === undefined || !placeId) {
    pushMessage(thread, world, 'player', text, 'text');
    thread.promiseDraft = { date, hour, minute, placeId };
    const dateLabel = date ? formatDateLabel(date, false) : null;
    const placeName = placeId ? getPromisePlace(placeId).name : null;
    let line: string;
    if (!date && hour === undefined) {
      line = promiseToneLine(
        group,
        '좋아! ㅋㅋ 언제 볼까? 오늘/내일 중에 몇 시에 어디서 만날지 말해 줘!',
        '좋아 ♥ 언제 볼까? 오늘/내일 중에 몇 시에 어디서 만날지 말해 줘!',
        '그래, 여보. 언제 볼까? 오늘/내일 중에 몇 시에 어디서 만날지 말해요.',
      );
    } else if (!date) {
      line = promiseToneLine(
        group,
        '며칠에 볼까? 오늘/내일 중에 말해 줘!',
        '며칠에 볼까? 오늘/내일 중에 말해 줘 ♥',
        '며칠에 볼까요? 오늘/내일 중에 정해요.',
      );
    } else if (hour === undefined) {
      line = promiseToneLine(
        group,
        `${dateLabel}${placeName ? ` ${placeName}에서` : ''} 좋아! 몇 시에 만날까? 10시~20시 사이로 말해 줘!`,
        `${dateLabel}${placeName ? ` ${placeName}에서` : ''} 좋아 ♥ 몇 시에 만날까? 10시~20시 사이로 말해 줘!`,
        `그래, ${dateLabel}${placeName ? ` ${placeName}에서` : ''} 좋아요. 몇 시에 만날까요? 10시~20시 사이로 말해요.`,
      );
    } else if (placeId) {
      line = `좋아! ${dateLabel} ${formatHourLabel(hour, minute)}는 좋은데 어디서 만날까? 공원, 카페, 도서관 어때?`;
      if (group === 'lover') line = `좋아 ♥ ${dateLabel} ${formatHourLabel(hour, minute)}는 좋은데 어디서 만날까? 공원이나 카페 좋아~`;
      else if (group === 'spouse') line = `${dateLabel} ${formatHourLabel(hour, minute)} 좋아요. 어디서 만날까요? 공원이나 카페는 어때요?`;
    } else {
      line = promiseToneLine(
        group,
        `좋아! ${dateLabel} ${formatHourLabel(hour, minute)}는 좋은데 어디서 만날까? 공원, 카페, 도서관 어때?`,
        `좋아 ♥ ${dateLabel} ${formatHourLabel(hour, minute)}는 좋은데 어디서 만날까? 공원이나 카페 좋아~`,
        `${dateLabel} ${formatHourLabel(hour, minute)} 좋아요. 어디서 만날까요? 공원이나 카페는 어때요?`,
      );
    }
    pushMessage(thread, world, npc.id, line, 'text', { mood: 'neutral' });
    thread.promiseDraft = { date, hour, minute, placeId };
    return { ok: true, message: '메시지를 보냈습니다.' };
  }

  // 이미 지난 시간인지 확인
  if (compareDate(date, today) < 0 || minutesUntilTarget(world, date, hour, minute) < 30) {
    pushMessage(thread, world, 'player', text, 'text');
    delete thread.promiseDraft;
    const line = promiseToneLine(
      group,
      '그 시간은 이미 지났어 ㅠ 다른 시간으로 말해 줘!',
      '그 시간은 이미 지났어 ㅠ 다른 시간으로 해 줄래? ♥',
      '그 시간은 이미 지났어요. 다른 시간으로 정해요.',
    );
    pushMessage(thread, world, npc.id, line, 'text', { mood: 'neutral' });
    return { ok: true, message: '메시지를 보냈습니다.' };
  }

  // 모든 정보 완성 → 기존 수락·다른 시간 제안·거절 규칙 그대로 실행
  delete thread.promiseDraft;
  const res = sendHangoutInvite(world, npc.id, { date, hour, minute, placeId, messageText: text });
  if (!res.ok) {
    pushMessage(thread, world, 'player', text, 'text');
    const line = promiseToneLine(
      group,
      '음… 지금은 약속을 잡기 어려운 모양이야. 조금 있다가 다시 말해 줘!',
      '음… 지금은 약속을 잡기 어려워 ♥ 조금 있다가 다시 말해 줘!',
      '여보, 지금은 약속을 잡기 어려워요. 조금 있다가 다시 이야기해요.',
    );
    pushMessage(thread, world, npc.id, line, 'text', { mood: 'neutral' });
    return { ok: true, message: res.message };
  }
  return { ok: true, message: res.message };
}

/** 아직 말이 트이지 않은 나이(0~4세): 나이에 맞는 말풍선·상대 반응으로 전달 */
function sendGrowingSpeech(
  world: World,
  thread: ConversationThread,
  text: string,
  aliveParticipants: string[],
  responder: Npc | undefined,
  profile: SpeechProfile,
): ChatSendResult {
  const transform = transformPlayerSpeech(text, profile.age);
  const spoken = transform.spoken;
  pushMessage(thread, world, 'player', spoken, 'text', transform.changed ? { originalText: text } : undefined);

  const isGroup = thread.type === 'group';
  const analysis = analyzeMessage(text);
  for (const npcId of aliveParticipants) {
    if (profile.level === 3) {
      adjustRelation(
        world,
        npcId,
        { trust: analysis.trust, intimacy: Math.max(1, analysis.intimacy), conflict: Math.round(analysis.conflict * 0.5) },
        !isGroup ? { text: `문자: "${text.slice(0, 30)}"`, weight: analysis.tone === 'negative' ? -1 : 1 } : undefined,
      );
    } else {
      adjustRelation(
        world,
        npcId,
        { intimacy: 1 },
        !isGroup
          ? {
              text: profile.level === 0 ? '아기가 응애 하고 옹알이했다.' : `아기가 더듬으며 말했다: "${spoken}"`,
              weight: 1,
            }
          : undefined,
      );
    }
    const relation = ensureRelation(world, npcId);
    if (relation) relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);
  }

  if (responder) {
    const childReply = pickChildSpeechReply(profile, responder, world.player.needs, text);
    const tone = profile.level === 3 ? responseTone(world, analysis, isGroup, aliveParticipants) : 'happy';
    const replyText = childReply ?? npcReply(world, responder, analysis, text);
    pushMessage(thread, world, responder.id, replyText, 'text', { mood: tone });
    if (isGroup) {
      for (const id of aliveParticipants) {
        if (id === responder.id) continue;
        adjustRelation(world, id, { intimacy: 1 });
      }
    }
  }
  return { ok: true, message: '메시지를 보냈습니다.' };
}

/** 플레이어가 메시지를 보낸다 (문자 5분 소요는 호출부에서 advanceTime으로 처리) */
export function sendChatMessage(world: World, threadId: string, text: string): ChatSendResult {
  const thread = world.threads.find((item) => item.id === threadId);
  if (!thread) return { ok: false, message: '대화방을 찾을 수 없습니다.' };
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, message: '보낼 내용을 입력해 주세요.' };

  const aliveParticipants = thread.participantIds.filter((id) => world.npcs[id]?.alive);
  if (aliveParticipants.length === 0) return { ok: false, message: '대화 상대가 없습니다.' };

  const isGroup = thread.type === 'group';
  const responderId = isGroup ? aliveParticipants[Math.floor(Math.random() * aliveParticipants.length)] : aliveParticipants[0];
  const responder = world.npcs[responderId];
  const speechProfile = getPlayerSpeechProfile(world.player, world.time);

  // 나이에 맞는 말하기 발달: 0~4세는 응애·옹알이·유아어로 전달되고 상대 반응도 그에 맞춘다
  if (speechProfile.level < 4) {
    return sendGrowingSpeech(world, thread, trimmed, aliveParticipants, responder, speechProfile);
  }

  // 5세 이상: 친구·연인·배우자와의 DM이라면 자연어 약속 문자를 먼저 읽어 본다
  if (!isGroup && responder && canContactForHangout(responder.kind)) {
    const promiseResult = handlePromiseChat(world, thread, responder, trimmed);
    if (promiseResult) return promiseResult;
  }

  const analysis = analyzeMessage(trimmed);
  pushMessage(thread, world, 'player', trimmed, 'text');

  for (const npcId of aliveParticipants) {
    const factor = isGroup ? 0.5 : 1;
    adjustRelation(
      world,
      npcId,
      {
        trust: Math.round(analysis.trust * factor),
        intimacy: Math.round(analysis.intimacy * factor),
        conflict: Math.round(analysis.conflict * factor),
      },
      !isGroup ? { text: `문자: "${trimmed.slice(0, 30)}"`, weight: analysis.tone === 'negative' ? -2 : 1 } : undefined,
    );
    const relation = ensureRelation(world, npcId);
    if (relation) relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);
  }

  // 즉시 답장 (DM은 항상, 단체방은 한 명)
  if (responder) {
    const tone = responseTone(world, analysis, isGroup, aliveParticipants);
    const replyText = isGroup ? groupReply(responder, analysis) : npcReply(world, responder, analysis, trimmed);
    pushMessage(thread, world, responderId, replyText, 'text', { mood: tone });
    // 놓친 약속이 있는 상대에게 사과하면 갈등이 더 잘 풀린다
    if (!isGroup && analysis.tone === 'apology' && recentMissedPromise(world, responderId)) {
      adjustRelation(world, responderId, { conflict: -6, trust: 2, intimacy: 1 });
    }
    if (isGroup) {
      for (const id of aliveParticipants) {
        if (id === responderId) continue;
        adjustRelation(world, id, { intimacy: 1 });
      }
    }
  }
  return { ok: true, message: '메시지를 보냈습니다.' };
}

function responseTone(world: World, analysis: MessageAnalysis, isGroup: boolean, participants: string[]): ChatMessage['mood'] {
  if (analysis.tone === 'negative') return 'angry';
  if (analysis.tone === 'positive' || analysis.tone === 'invite') return 'happy';
  void world;
  void isGroup;
  void participants;
  return 'neutral';
}

function groupReply(npc: Npc, analysis: MessageAnalysis): string {
  if (analysis.tone === 'negative') return '어어… 왜 갑자기 그래?';
  if (analysis.tone === 'invite') return '좋아!! 다 같이 언제 볼까? 나 주말 돼!';
  if (analysis.tone === 'positive') return 'ㅋㅋㅋ 맞아 맞아 완전 공감!';
  return `${npc.name.slice(1)}: ㅇㅇ 좋은 생각이야!`;
}

/** 전화 걸기 — 15분 소요(호출부에서 시간 진행), 상대 일정에 따라 부재중 가능 */
export function callNpc(world: World, npcId: string): { ok: boolean; message: string } {
  const npc = world.npcs[npcId];
  if (!npc || !npc.alive) return { ok: false, message: '통화할 수 없는 상대입니다.' };
  const age = getAge(world.player.birthDate, world.time);
  if (age < 5) return { ok: false, message: '아직 말을 하기 어려운 나이입니다. (5세부터 통화 가능)' };
  if (npc.kind === 'child' && npc.age < 3) return { ok: false, message: `${npc.name}은(는) 아직 아기라 말을 할 수 없어요.` };
  const hour = world.time.hour;
  if (hour >= 23 || hour < 7) {
    return { ok: false, message: `${npc.name}은(는) 지금 자는 시간입니다. 낮에 다시 걸어 보세요.` };
  }
  const scheduleText = npc.schedule.find((slot) => {
    if (slot.startHour <= slot.endHour) return hour >= slot.startHour && hour < slot.endHour;
    return hour >= slot.startHour || hour < slot.endHour;
  });
  const busy = scheduleText && ['일하기', '학교 수업', '출근 준비'].includes(scheduleText.activity);
  if (busy) {
    // 직장/수업 시간에는 짧게 받는다
    pushMessage(ensureDmThread(world, npcId), world, 'player', `(전화 연결) ${npc.name}에게 전화를 걸었다.`, 'call');
    pushMessage(ensureDmThread(world, npcId), world, npcId, `지금 ${scheduleText.activity} 중이야. 이따가 연락할게!`, 'call');
    adjustRelation(world, npcId, { intimacy: 1 }, { text: `${npc.name}에게 전화했지만 바빠서 짧게 통화했다.`, weight: 1 });
    logTimeline(world, 'relation', `${npc.name}에게 전화를 걸었지만 ${scheduleText.activity} 중이라 짧게 이야기했다.`);
    return { ok: true, message: `${npc.name}이(가) 바빠서 짧게 통화했습니다.` };
  }

  const thread = ensureDmThread(world, npcId);
  pushMessage(thread, world, 'player', `(전화 연결) ${npc.name}에게 전화를 걸었다.`, 'call');
  const lines: Record<string, string[]> = {
    parent: ['여보세요? 잘 지내고 있어? 밥은 먹었어?', '우리 아가 전화했네! 무슨 일이야? 몸은 괜찮고?'],
    sibling: ['여보세요? 왠일이야 ㅋㅋ', '어 그래, 무슨 일 있어?'],
    friend: ['여보세요! 왜? 무슨 일 있어?', '오 오랜만이다! 잘 지냈어?'],
    lover: ['여보세요~ 보고 싶었어 ♥', '응 여보세요! 오늘 하루 어땠어?'],
    spouse: ['여보세요, 나야. 집에 몇 시쯤 와?', '응, 무슨 일이야? 애들 잘 있고!'],
    colleague: ['여보세요, 팀장님. 무슨 일이세요?', '네, 여보세요!'],
    teacher: ['네, 여보세요. 무슨 일이세요?', '학생, 무슨 궁금한 게 있나요?'],
    neighbor: ['여보세요~ 어머, 안녕하세요!', '네, 여보세요!'],
    other: ['여보세요?', '네, 듣고 있어요.'],
  };
  const pool = lines[npc.kind] ?? lines.other;
  pushMessage(thread, world, npcId, pool[Math.floor(Math.random() * pool.length)], 'call', { mood: 'happy' });
  const charm = Math.round(world.player.abilities.social / 40);
  adjustRelation(
    world,
    npcId,
    { trust: 2 + charm, intimacy: 4 + charm, conflict: -2 },
    { text: `${npc.name}에게 전화로 안부를 물었다.`, weight: 2 },
  );
  const relation = ensureRelation(world, npcId);
  if (relation) relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);
  updateMood(world, 2, -2);
  logTimeline(world, 'relation', `${npc.name}에게 전화를 걸어 이야기를 나눴다.`);
  return { ok: true, message: `${npc.name}과(와) 즐겁게 통화했습니다.` };
}

export const GIFT_TIERS = [
  { id: 'small', label: '작은 선물 (1만 원)', cost: 10_000, intimacy: 4, trust: 1 },
  { id: 'medium', label: '정성 선물 (5만 원)', cost: 50_000, intimacy: 8, trust: 3 },
  { id: 'large', label: '특별 선물 (20만 원)', cost: 200_000, intimacy: 14, trust: 6 },
];

export function sendGift(world: World, npcId: string, tierId: string): { ok: boolean; message: string } {
  const npc = world.npcs[npcId];
  if (!npc || !npc.alive) return { ok: false, message: '선물할 수 없는 상대입니다.' };
  const age = getAge(world.player.birthDate, world.time);
  if (age < 7) return { ok: false, message: '아직 선물을 준비할 수 없는 나이입니다.' };
  const tier = GIFT_TIERS.find((item) => item.id === tierId);
  if (!tier) return { ok: false, message: '선물을 찾을 수 없습니다.' };
  if (world.player.money + world.player.savings < tier.cost) {
    return { ok: false, message: `돈이 부족합니다. (${formatManWon(tier.cost)} 필요)` };
  }
  payFromAssets(world, tier.cost);
  world.player.totalSpent += tier.cost;
  adjustRelation(world, npcId, { intimacy: tier.intimacy, trust: tier.trust, conflict: -4 }, {
    text: `${npc.name}에게 ${tier.label}을(를) 선물했다.`,
    weight: 3,
  });
  const relation = ensureRelation(world, npcId);
  if (relation) relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);
  const thread = ensureDmThread(world, npcId);
  pushMessage(thread, world, 'player', `(${tier.label}을(를) 선물했다 🎁)`, 'system');
  pushMessage(thread, world, npcId, npc.kind === 'parent' ? '이런 걸 왜 사와! 정말 고마워 ♥' : '우와, 고마워!! 최고야 ♥', 'text', { mood: 'happy' });
  updateMood(world, 3, 0);
  logTimeline(world, 'relation', `${npc.name}에게 ${tier.label}을(를) 선물했다.`, `-${formatManWon(tier.cost)}`);
  return { ok: true, message: `${npc.name}에게 선물을 건넸습니다.` };
}

/** 직접 만나기 — 120분 소요(호출부에서 시간 진행) */
export function meetNpc(world: World, npcId: string): { ok: boolean; message: string } {
  const npc = world.npcs[npcId];
  if (!npc || !npc.alive) return { ok: false, message: '만날 수 없는 상대입니다.' };
  const age = getAge(world.player.birthDate, world.time);
  if (age < 5) return { ok: false, message: '아직 혼자 외출할 수 없는 나이입니다.' };
  if (npc.kind === 'colleague') {
    // 직장 동료는 같은 직장에서 점심으로 만난다
  } else if (npc.regionId !== world.player.regionId) {
    return { ok: false, message: `${npc.name}은(는) ${getRegion(npc.regionId).shortName}에 있어요. 다른 지역에 살거나 여행 중일 때는 전화·문자로 연락하세요.` };
  }
  const hour = world.time.hour;
  if (hour >= 22 || hour < 7) return { ok: false, message: '밤늦게는 만나기 어렵습니다. 낮에 만나요.' };
  const relation = ensureRelation(world, npcId);
  const beforeIntimacy = relation?.intimacy ?? 30;
  const places = ['동네 공원', '카페', '맛집', '영화관', '산책길'];
  const place = places[Math.floor(Math.random() * places.length)];
  const thread = ensureDmThread(world, npcId);
  pushMessage(thread, world, 'player', `(약속) ${place}에서 ${npc.name}을(를) 만났다.`, 'system');
  pushMessage(thread, world, npcId, `${place} 좋다! 오늘 얘기 많이 하자 :)`, 'text', { mood: 'happy' });

  let intimacyGain = 8;
  let trustGain = 4;
  if (npc.kind === 'lover' || npc.kind === 'spouse') {
    intimacyGain = 10;
    trustGain = 4;
  } else if (npc.kind === 'parent') {
    intimacyGain = 7;
    trustGain = 4;
  } else if (beforeIntimacy < 40) {
    intimacyGain = 5;
  }
  if (world.player.abilities.social >= 60) intimacyGain += 2;
  adjustRelation(world, npcId, { intimacy: intimacyGain, trust: trustGain, conflict: -5 }, {
    text: `${place}에서 ${npc.name}과(와) 시간을 보냈다.`,
    weight: 2,
  });
  relation!.lastInteractionDay = Math.floor(Date.now() / 86_400_000);
  relation!.interactionCount += 1;
  updateMood(world, 5, -4);
  addDiary(world, `${npc.name}과(와) 함께한 시간`, `${place}에서 ${npc.name}을(를) 만났다. 이런저런 이야기를 나누니 기분이 좋아졌다.`);
  logTimeline(world, 'relation', `${place}에서 ${npc.name}을(를) 만났다.`);
  return { ok: true, message: `${place}에서 ${npc.name}과(와) 즐거운 시간을 보냈습니다.` };
}

export function reconcileNpc(world: World, npcId: string): { ok: boolean; message: string } {
  const npc = world.npcs[npcId];
  if (!npc || !npc.alive) return { ok: false, message: '화해할 수 없는 상대입니다.' };
  const age = getAge(world.player.birthDate, world.time);
  if (age < 6) return { ok: false, message: '아직 화해라는 것을 하기 어려운 나이입니다.' };
  const relation = ensureRelation(world, npcId);
  if (!relation || relation.conflict <= 0) return { ok: false, message: '갈등이 없어 화해할 일이 없습니다.' };
  adjustRelation(world, npcId, { conflict: -25, trust: 3, intimacy: 3 }, {
    text: `${npc.name}과(와) 솔직하게 이야기하고 화해했다.`,
    weight: 2,
  });
  updateMood(world, 3, -3);
  logTimeline(world, 'relation', `${npc.name}과(와) 갈등을 풀었다.`);
  return { ok: true, message: `${npc.name}과(와) 화해했습니다.` };
}

/** 친구에게 고백 — 성인(19세) 이상, 연인/배우자가 없을 때 */
export function confessToNpc(world: World, npcId: string): { ok: boolean; message: string } {
  const npc = world.npcs[npcId];
  if (!npc || !npc.alive) return { ok: false, message: '고백할 수 없는 상대입니다.' };
  const playerAge = getAge(world.player.birthDate, world.time);
  if (playerAge < 19 || npc.age < 19) return { ok: false, message: '연애는 성인(만 19세)부터 가능합니다.' };
  if (npc.kind !== 'friend') return { ok: false, message: '친구에게만 고백할 수 있습니다.' };
  const hasPartner = Object.values(world.npcs).some((item) => item.alive && (item.kind === 'lover' || item.kind === 'spouse'));
  if (hasPartner) return { ok: false, message: '이미 연인이나 배우자가 있습니다.' };
  if (npc.spouseId) return { ok: false, message: `${npc.name}은(는) 이미 배우자가 있습니다.` };
  const relation = ensureRelation(world, npcId);
  if (!relation) return { ok: false, message: '관계 정보를 찾을 수 없습니다.' };
  if (relation.intimacy < 60 || relation.trust < 50) {
    return { ok: false, message: `아직 마음을 전하기엔 관계가 가깝지 않습니다. (친밀감 60·신뢰 50 필요 — 현재 ${relation.intimacy}·${relation.trust})` };
  }
  const chance = 0.35 + relation.intimacy / 250 + world.player.abilities.confidence / 300 - relation.conflict / 200;
  if (Math.random() < chance) {
    npc.kind = 'lover';
    npc.since = nowDateLabel(world);
    adjustRelation(world, npcId, { intimacy: 10, trust: 5, conflict: -5 }, {
      text: `${npc.name}에게 고백해 연인이 되었다!`,
      weight: 4,
    });
    const thread = ensureDmThread(world, npcId);
    pushMessage(thread, world, 'player', '나 너 좋아해. 우리 연인으로 지내자!', 'text');
    pushMessage(thread, world, npcId, '나도 좋아해! 정말 기뻐 ♥', 'text', { mood: 'happy' });
    updateMood(world, 15, -8);
    addDiary(world, '고백 성공', `${npc.name}에게 마음을 전했다. 흔쾌히 받아들여 주어 오늘부터 우리는 연인이 되었다.`);
    logTimeline(world, 'relation', `${npc.name}에게 고백해 연인이 되었다!`, `새벽까지 설레는 마음`);
    return { ok: true, message: `${npc.name}과(와) 연인이 되었습니다! ♥` };
  }
  adjustRelation(world, npcId, { conflict: 10, intimacy: -5 }, { text: `${npc.name}에게 고백했지만 거절당했다.`, weight: -2 });
  pushMessage(ensureDmThread(world, npcId), world, npcId, '미안해… 나는 너를 친구로만 생각했어.', 'text', { mood: 'sad' });
  updateMood(world, -12, 8);
  logTimeline(world, 'relation', `${npc.name}에게 고백했지만 거절당했다.`);
  return { ok: true, message: `${npc.name}에게 고백했지만 거절당했습니다…` };
}

export function proposeMarriage(world: World, npcId: string): { ok: boolean; message: string } {
  const npc = world.npcs[npcId];
  if (!npc || !npc.alive) return { ok: false, message: '청혼할 수 없는 상대입니다.' };
  const age = getAge(world.player.birthDate, world.time);
  if (age < 19) return { ok: false, message: '결혼은 성인(만 19세)부터 가능합니다.' };
  if (npc.kind !== 'lover') return { ok: false, message: '연인에게만 청혼할 수 있습니다.' };
  const relation = ensureRelation(world, npcId);
  if (!relation || relation.intimacy < 80 || relation.trust < 70) {
    return { ok: false, message: `아직 청혼하기 이릅니다. (친밀감 80·신뢰 70 필요 — 현재 ${relation?.intimacy ?? 0}·${relation?.trust ?? 0})` };
  }
  const weddingCost = 5_000_000;
  if (world.player.money + world.player.savings < weddingCost) {
    return { ok: false, message: `결혼식 비용이 부족합니다. (${formatManWon(weddingCost)} 필요)` };
  }
  payFromAssets(world, weddingCost);
  world.player.totalSpent += weddingCost;
  npc.kind = 'spouse';
  npc.spouseId = 'player';
  npc.regionId = world.player.regionId;
  world.player.marriedDate = nowDateLabel(world);
  adjustRelation(world, npcId, { intimacy: 8, trust: 8 }, { text: `${npc.name}과(와) 결혼해 가정을 꾸렸다.`, weight: 4 });
  pushMessage(ensureDmThread(world, npcId), world, npcId, '우리 결혼해요! 평생 함께해요 ♥', 'text', { mood: 'happy' });
  updateMood(world, 18, -10);
  addDiary(world, '결혼', `${npc.name}과(와) 결혼했다. 작은 결혼식이었지만 마음은 그 어느 때보다 따뜻했다.`);
  logTimeline(world, 'milestone', `${npc.name}과(와) 결혼했다!`, `결혼식 비용 ${formatManWon(weddingCost)}`);
  return { ok: true, message: `${npc.name}과(와) 결혼했습니다! ♥` };
}

export function planChild(world: World): { ok: boolean; message: string } {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  if (age < 19) return { ok: false, message: '자녀는 성인(만 19세)부터 계획할 수 있습니다.' };
  if (player.pregnancy) return { ok: false, message: '이미 아이를 기다리고 있습니다.' };
  const spouse = Object.values(world.npcs).find((npc) => npc.kind === 'spouse' && npc.alive);
  if (!spouse) return { ok: false, message: '배우자가 있어야 자녀를 계획할 수 있습니다.' };
  if (age > 48) return { ok: false, message: '많은 나이에는 아이를 갖기 어렵습니다.' };
  const dueDate = addDays(world.time, 280);
  player.pregnancy = { partnerId: spouse.id, dueDate, startedDate: nowDateLabel(world) };
  adjustRelation(world, spouse.id, { intimacy: 5 }, { text: `${spouse.name}과(와) 아이를 갖기로 했다.`, weight: 3 });
  logTimeline(world, 'family', `${spouse.name}과(와) 아이를 기다리게 되었다.`, `출산 예정일 ${formatDateLabel(dueDate, true)}`);
  addDiary(world, '새 생명을 기다리며', `예정일은 ${formatDateLabel(dueDate, false)}. 설레는 마음으로 아이 이름을 생각해 본다.`);
  return { ok: true, message: `아이를 기다리게 되었습니다. 예정일 ${formatDateLabel(dueDate, false)}` };
}

/** 출산 처리 — world engine의 날짜 변경 시 호출 */
export function deliverChild(world: World, rng: Rng): void {
  const player = world.player;
  if (!player.pregnancy) return;
  const partner = world.npcs[player.pregnancy.partnerId];
  const gender = rng.chance(0.5) ? 'male' : 'female';
  const givenName = pickGivenName(rng, gender);
  world.npcCounter += 1;
  const id = `child_${world.npcCounter}`;
  const year = world.time.year;
  const birthDate: GameDate = { year, month: world.time.month, day: world.time.day };
  const fullName = `${player.surname}${givenName}`;
  const child: Npc = {
    id,
    kind: 'child',
    name: fullName,
    gender,
    birthDate,
    age: 0,
    appearance: { face: '동그란 얼굴', hair: '부드러운 머리', style: '포근한 아기옷', score: 70 },
    personality: ['호기심 많은', '다정한'],
    traits: ['사랑스러운'],
    abilities: { health: 55, stamina: 45, intelligence: 35, social: 40, appearance: 60, confidence: 35, resilience: 40, technical: 5 },
    familyDescription: `${player.name}과 ${partner?.name ?? '배우자'}의 아이`,
    jobId: null,
    jobTitle: '아기',
    company: null,
    wealth: 0,
    goals: ['건강하게 자라기'],
    emotion: { mood: 80, label: '평온' },
    schedule: [{ startHour: 0, endHour: 24, activity: '먹고 자기' }],
    regionId: player.regionId,
    alive: true,
    lifeLog: [{ dateLabel: nowDateLabel(world), text: '세상에 태어났다.' }],
    phone: '',
    met: true,
    since: nowDateLabel(world),
    bio: '내 아이',
    spouseId: null,
    parentIds: ['player', player.pregnancy.partnerId],
    childIds: [],
    siblingIds: [],
    lifeStatus: '아기',
  };
  world.npcs[id] = child;
  world.relations[id] = {
    npcId: id,
    trust: 80,
    intimacy: 90,
    conflict: 0,
    memories: [{ id: `mem_${id}_birth`, dateLabel: nowDateLabel(world), text: `${fullName}이(가) 태어났다.`, weight: 3 }],
    lastInteractionDay: Math.floor(Date.now() / 86_400_000),
    interactionCount: 1,
  };
  if (partner) {
    partner.childIds.push(id);
    adjustRelation(world, partner.id, { intimacy: 10, trust: 5 }, { text: `첫 아이 ${fullName}이(가) 태어났다.`, weight: 4 });
  }
  player.pregnancy = null;
  updateMood(world, 20, -5);
  addDiary(world, `${fullName}이(가) 태어났다`, `드디어 우리 아이를 만났다. ${gender === 'male' ? '아들' : '딸'} ${givenName}. 작은 손을 잡으니 모든 것이 달라 보인다.`);
  logTimeline(world, 'family', `${partner?.name ?? '배우자'}와의 사이에서 ${fullName}이(가) 태어났다!`, '가족이 한 명 늘었다');
}

/* ------------------------------------------------------------------ */
/* 약속 · 선연락                                                       */
/* ------------------------------------------------------------------ */

export function getUpcomingPromises(world: World): PromiseItem[] {
  return world.promises
    .filter((promise) => promise.status === 'accepted' || promise.status === 'pending')
    .sort((a, b) => compareDate(a.date, b.date));
}

function promiseTimeLabel(hour: number, minute = 0): string {
  return minute > 0 ? formatHourLabel(hour, minute) : `${hour}시`;
}

export function respondToPromise(world: World, promiseId: string, accept: boolean): { ok: boolean; message: string } {
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise || promise.status !== 'pending') return { ok: false, message: '처리할 약속이 없습니다.' };
  const npc = world.npcs[promise.npcId];
  const thread = world.threads.find((item) => item.id === promise.threadId);
  promise.status = accept ? 'accepted' : 'declined';
  const timeText = promiseTimeLabel(promise.hour, promise.minute ?? 0);
  const group = npc ? relationGroup(npc.kind) : null;
  if (thread) {
    pushMessage(thread, world, 'player', accept ? `${formatDateLabel(promise.date, false)} ${timeText}에 ${promise.place}에서 만나자!` : '미안, 그날은 어려울 것 같아. 다음에 보자.', 'text');
    if (npc && accept) {
      const yes = group === 'lover' ? '좋아!! 그때 꼭 보자 ♥' : group === 'spouse' ? '좋아, 여보! 그때 보자.' : '좋아!! 그때 보자 😊';
      pushMessage(thread, world, npc.id, yes, 'text', { mood: 'happy' });
    }
  }
  if (npc) {
    if (accept) adjustRelation(world, promise.npcId, { intimacy: 4, trust: 2 }, { text: `${formatDateLabel(promise.date, false)} ${promise.place}에서 만나기로 약속했다.`, weight: 2 });
    else adjustRelation(world, promise.npcId, { intimacy: -2, conflict: 2 });
  }
  return { ok: true, message: accept ? '약속을 수락했습니다.' : '약속을 정중히 거절했습니다.' };
}

/** 플레이어가 직접 약속을 잡는다 (내일 15시, 동네 공원) */
export function proposeMeetup(world: World, npcId: string): { ok: boolean; message: string } {
  const npc = world.npcs[npcId];
  if (!npc || !npc.alive) return { ok: false, message: '약속을 잡을 수 없는 상대입니다.' };
  const age = getAge(world.player.birthDate, world.time);
  if (age < 5) return { ok: false, message: '약속을 잡기엔 아직 어린 나이입니다. (5세부터)' };
  if (npc.regionId !== world.player.regionId) {
    return { ok: false, message: `${npc.name}은(는) ${getRegion(npc.regionId).shortName}에 있어요. 가까운 곳에 있을 때 약속을 잡을 수 있습니다.` };
  }
  const active = world.promises.filter((promise) => promise.status === 'pending' || promise.status === 'accepted').length;
  if (active >= 3) return { ok: false, message: '이미 잡혀 있는 약속이 많습니다. (최대 3개)' };
  let date = addDays(world.time, 1);
  if (weekdayIndex(date) === 0) date = addDays(date, 1);
  const hour = 15;
  const place = '동네 공원';
  const promise: PromiseItem = {
    id: `promise_${world.promises.length + 1}_${date.month}_${date.day}_p`,
    npcId,
    threadId: `dm:${npcId}`,
    date,
    hour,
    place,
    placeId: 'park',
    purpose: 'hangout',
    initiator: 'player',
    text: `${formatDateLabel(date, false)} ${hour}시에 ${place}에서 만나요!`,
    status: 'accepted',
  };
  world.promises.push(promise);
  const thread = ensureDmThread(world, npcId);
  pushMessage(thread, world, 'player', `${formatDateLabel(date, false)} ${hour}시에 ${place}에서 만나자!`, 'promise', { promiseId: promise.id });
  pushMessage(thread, world, npcId, '좋아! 그때 꼭 보자 😊', 'text', { mood: 'happy' });
  adjustRelation(world, npcId, { intimacy: 3, trust: 2 }, { text: `${formatDateLabel(date, false)} ${hour}시 ${place}에서 만나기로 약속했다.`, weight: 2 });
  logTimeline(world, 'relation', `${npc.name}과(와) ${formatDateLabel(date, false)} ${hour}시 ${place}에서 만나기로 약속했다.`);
  return { ok: true, message: `${npc.name}과(와) ${formatDateLabel(date, false)} 15시 동네 공원에서 만나기로 했습니다.` };
}

export function keepPromise(world: World, promiseId: string): { ok: boolean; message: string } {
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise || promise.status !== 'accepted') return { ok: false, message: '지킬 약속이 없습니다.' };
  if (!sameDate(promise.date, world.time)) {
    return { ok: false, message: `약속은 ${formatDateLabel(promise.date, false)} ${promise.hour}시입니다.` };
  }
  const npc = world.npcs[promise.npcId];
  if (!npc) return { ok: false, message: '상대를 찾을 수 없습니다.' };
  promise.status = 'kept';
  adjustRelation(world, promise.npcId, { intimacy: 10, trust: 8, conflict: -5 }, {
    text: `${promise.place}에서 약속을 지켜 ${npc.name}과(와) 즐거운 시간을 보냈다.`,
    weight: 3,
  });
  const relation = ensureRelation(world, promise.npcId);
  if (relation) relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);
  updateMood(world, 8, -5);
  logTimeline(world, 'relation', `${npc.name}과(와) 약속을 지켰다.`, `${promise.place}`);
  addDiary(world, `${npc.name}과의 약속`, `${promise.place}에서 약속대로 만났다. 기다려 준 ${npc.name}에게 고마운 하루였다.`);
  return { ok: true, message: `${npc.name}과(와) 약속을 지켰습니다.` };
}

export function checkMissedPromises(world: World): void {
  for (const promise of world.promises) {
    if (promise.status === 'accepted' && promise.inProgress && compareDate(promise.date, world.time) < 0) {
      // 만남 도중 앱을 닫아 다음 날이 된 경우에도 이미 만난 약속으로 정리한다
      promise.inProgress = false;
      promise.status = 'kept';
      continue;
    }
    if (promise.status === 'accepted' && !promise.inProgress && compareDate(promise.date, world.time) < 0) {
      promise.status = 'missed';
      const npc = world.npcs[promise.npcId];
      adjustRelation(world, promise.npcId, { trust: -8, intimacy: -8, conflict: 6 }, {
        text: `${formatDateLabel(promise.date, false)} 약속을 지키지 못했다.`,
        weight: -2,
      });
      if (npc) {
        logTimeline(world, 'relation', `${npc.name}과의 약속을 지키지 못했다.`, '신뢰와 친밀감이 떨어졌다');
        const thread = world.threads.find((item) => item.id === promise.threadId);
        if (thread) {
          const missedLine = npc.kind === 'lover'
            ? '어제 우리 약속… 잊은 거 아니지? 나 혼자 기다렸잖아…'
            : npc.kind === 'spouse'
              ? '여보, 어제 약속 기다렸는데… 무슨 일 있었어?'
              : npc.kind === 'friend'
                ? '야 어제 약속 잊은 거 아니지…? 나 기다렸는데 ㅠ'
                : '어제 약속 잊은 거 아니지…? 기다렸는데.';
          pushMessage(thread, world, npc.id, missedLine, 'text', { mood: 'sad' });
        }
        thread_unread_inc(world, promise.threadId);
      }
      updateMood(world, -4, 4);
    } else if (promise.status === 'pending' && compareDate(promise.date, world.time) < 0) {
      // 지난 제안은 자동으로 거절 처리
      promise.status = 'declined';
    }
  }
  if (world.promises.length > 30) {
    world.promises = world.promises.slice(world.promises.length - 30);
  }
}

function thread_unread_inc(world: World, threadId: string): void {
  const thread = world.threads.find((item) => item.id === threadId);
  if (thread) thread.unread = clamp100(thread.unread + 1);
}

/** 시간이 흐르면서 NPC가 먼저 연락을 건다 */
export function triggerProactiveContact(world: World, rng: Rng): void {
  const dayKey = `${world.time.year}-${world.time.month}-${world.time.day}`;
  if (world.flags.lastProactiveDay === dayKey) return;
  const candidates = Object.values(world.npcs).filter(
    (npc) => npc.alive && npc.met && npc.kind !== 'child' && npc.kind !== 'teacher' && npc.kind !== 'colleague',
  );
  if (candidates.length === 0) return;
  const hour = world.time.hour;
  if (hour < 9 || hour > 21) return;
  if (!rng.chance(0.45)) return;
  world.flags.lastProactiveDay = dayKey;

  // 약속 제안이 가능한 상대(친구·형제·연인·배우자) 우선
  const promiseCapable = candidates.filter((npc) => ['friend', 'sibling', 'lover', 'spouse'].includes(npc.kind));
  const activePromises = world.promises.filter((p) => p.status === 'pending' || p.status === 'accepted').length;
  if (promiseCapable.length > 0 && activePromises < 2 && rng.chance(0.45)) {
    const npc = rng.pick(promiseCapable);
    const offset = rng.int(1, 2);
    let date = addDays(world.time, offset);
    // 일요일은 피해서 월요일로 넘긴다 (월말 넘어가도 안전하게 addDays 사용)
    if (weekdayIndex(date) === 0) date = addDays(date, 1);
    const placeOption = rng.pick(PROMISE_PLACES);
    const place = placeOption.phrase;
    const hour = rng.int(13, 18);
    const text = npc.kind === 'lover'
      ? rng.pick([
          `보고 싶다… ${formatDateLabel(date, false)} ${hour}시에 ${place}에서 데이트 어때? ♥`,
          `${formatDateLabel(date, false)} ${hour}시에 시간 돼? ${place}에서 같이 있고 싶어 ♥`,
        ])
      : npc.kind === 'spouse'
        ? rng.pick([
            `여보, ${formatDateLabel(date, false)} ${hour}시에 ${place}에서 같이 시간 보내요!`,
            `${formatDateLabel(date, false)} ${hour}시에 ${place} 어때? 오랜만에 둘이서!`,
          ])
        : rng.pick([
            `${formatDateLabel(date, false)} ${hour}시에 ${place}에서 만날래?`,
            `${formatDateLabel(date, false)} ${hour}시에 시간 돼? ${place}에서 같이 놀자!`,
            `${formatDateLabel(date, false)} ${hour}시에 ${place}에서 놀자! 바람 쐬자 ㅋㅋ`,
          ]);
    world.promises.push({
      id: `promise_${world.promises.length + 1}_${date.month}_${date.day}`,
      npcId: npc.id,
      threadId: `dm:${npc.id}`,
      date,
      hour,
      place: placeOption.name,
      placeId: placeOption.placeId,
      purpose: npc.kind === 'friend' ? 'hangout' : 'date',
      initiator: 'npc',
      text,
      status: 'pending',
    });
    const promise = world.promises[world.promises.length - 1];
    const thread = ensureDmThread(world, npc.id);
    pushMessage(thread, world, npc.id, text, 'promise', { promiseId: promise.id, mood: 'happy' });
    thread.unread += 1;
    thread.lastActivityDay = Math.floor(Date.now() / 86_400_000);
    void dayKey;
    return;
  }

  const npc = rng.pick(candidates);
  const thread = ensureDmThread(world, npc.id);
  const messages: Record<string, string[]> = {
    parent: ['밥은 잘 먹고 있어? 추워졌으니 따뜻하게 입어.', '오늘도 수고 많았어! 부모님이 항상 응원한단다.', '주말에 집에 올 수 있어? 맛있는 거 해 줄게.'],
    sibling: ['뭐 하고 있어? ㅋㅋ', '오늘 재밌는 일 있었어? 나중에 얘기하자!', '엄마가 너 소식 궁금해하셔 ㅋㅋ 연락해.'],
    friend: ['오늘 뭐 해? 시간 되면 놀자!', '너 생각나서 연락했어 ㅋㅋ 잘 지내지?', '이번 주말에 뭐 할 계획이야?'],
    lover: ['오늘 하루 어땠어? 보고 싶다 ♥', '밥은 먹었어? 항상 응원해!', '조금만 기다려, 곧 볼 수 있겠다 ♥'],
    spouse: ['오늘도 수고했어, 집에서 기다릴게!', '저녁에 뭐 먹고 싶어? 내가 사 갈게.', '사랑해 ♥ 조심히 다녀와!'],
    neighbor: ['안녕하세요! 오늘 날씨 좋네요~', '동네에 새로 생긴 가게 가 보셨어요?'],
  };
  const pool = messages[npc.kind] ?? ['안녕! 잘 지내고 있지?'];
  pushMessage(thread, world, npc.id, rng.pick(pool), 'text', { mood: 'happy' });
  thread.unread += 1;
}

/** 단체 대화방에 누군가 말을 건다 */
export function triggerGroupMessage(world: World, rng: Rng): void {
  const groups = world.threads.filter((thread) => thread.type === 'group' && thread.participantIds.some((id) => world.npcs[id]?.alive));
  if (groups.length === 0) return;
  if (!rng.chance(0.25)) return;
  const group = rng.pick(groups);
  const alive = group.participantIds.filter((id) => world.npcs[id]?.alive);
  if (alive.length === 0) return;
  const sender = world.npcs[rng.pick(alive)];
  const lines = [
    '다들 이번 주말에 시간 돼? 오랜만에 모이자!',
    '오늘 날씨 진짜 좋다 ㅋㅋ 다들 뭐 해?',
    '웃긴 일 있었는데 들어볼래? ㅋㅋㅋ',
    '다들 밥 잘 챙겨 먹고 있어? 보고 싶다!',
    '이번 주에 맛집 새로 생겼다던데 가볼 사람?',
  ];
  pushMessage(group, world, sender.id, `${sender.name.slice(1)}: ${rng.pick(lines)}`, 'text', { mood: 'happy' });
  group.unread += 1;
}

/* ------------------------------------------------------------------ */
/* 놀자·데이트 연락 → 약속 → 장소 만남 씬                                */
/* ------------------------------------------------------------------ */

function minutesUntilTarget(world: World, date: GameDate, hour: number, minute = 0): number {
  const targetMs = toUtcMs(date) + hour * 3_600_000 + minute * 60_000;
  const nowMs = toUtcMs(world.time) + world.time.hour * 3_600_000 + world.time.minute * 60_000;
  return Math.round((targetMs - nowMs) / 60_000);
}

const BUSY_WORDS = ['일하기', '학교 수업', '출근 준비', '등교 준비', '잠자기', '수업'];

/** NPC가 해당 시각에 바쁜 일정(수업·일·잠)이면 그 활동 이름을 돌려준다 */
export function isNpcBusyAt(npc: Npc, hour: number): string | null {
  const slot = npc.schedule.find((item) => {
    if (item.startHour <= item.endHour) return hour >= item.startHour && hour < item.endHour;
    return hour >= item.startHour || hour < item.endHour;
  });
  if (!slot) return null;
  if (BUSY_WORDS.some((word) => slot.activity.includes(word))) return slot.activity;
  return null;
}

function findAlternativeTime(world: World, npc: Npc, date: GameDate, hour: number): { date: GameDate; hour: number } {
  for (const delta of [1, -1, 2, -2, 3, 4]) {
    const alt = hour + delta;
    if (alt < 10 || alt > 20) continue;
    if (minutesUntilTarget(world, date, alt, 0) < 60) continue;
    if (!isNpcBusyAt(npc, alt)) return { date, hour: alt };
  }
  let next = addDays(date, 1);
  if (weekdayIndex(next) === 0) next = addDays(next, 1);
  const preferred = hour >= 10 && hour <= 20 ? hour : 15;
  if (!isNpcBusyAt(npc, preferred)) return { date: next, hour: preferred };
  for (const alt of [18, 19, 16, 15, 20, 17]) {
    if (!isNpcBusyAt(npc, alt)) return { date: next, hour: alt };
  }
  return { date: next, hour: 18 };
}

export interface HangoutInviteOptions {
  date: GameDate;
  hour: number;
  minute?: number;
  placeId: PlaceType;
  /** 문자로 직접 친 원문 (있으면 이 문구를 플레이어 말풍선으로 남긴다) */
  messageText?: string;
}

/**
 * 친구에게 "놀자고 연락하기" / 연인·배우자에게 "데이트 신청하기".
 * 실제 문자를 보내고 상대가 성격·신뢰·친밀감·갈등·일정을 반영해
 * 수락 / 다른 시간 제안(문자에서 수락 대기) / 거절로 답장한다.
 */
export function sendHangoutInvite(world: World, npcId: string, options: HangoutInviteOptions): { ok: boolean; message: string; promiseId?: string } {
  const npc = world.npcs[npcId];
  if (!npc || !npc.alive) return { ok: false, message: '연락할 수 없는 상대입니다.' };
  const age = getAge(world.player.birthDate, world.time);
  if (age < 5) return { ok: false, message: '약속을 잡기엔 아직 어린 나이입니다. (5세부터)' };
  if (!canContactForHangout(npc.kind)) return { ok: false, message: `${npc.name}에게는 놀자고 연락할 수 없어요.` };
  if (npc.regionId !== world.player.regionId) {
    return { ok: false, message: `${npc.name}은(는) ${getRegion(npc.regionId).shortName}에 있어요. 가까운 곳에 있을 때 약속을 잡을 수 있어요.` };
  }
  const active = world.promises.filter((promise) => promise.status === 'pending' || promise.status === 'accepted').length;
  if (active >= 3) return { ok: false, message: '이미 잡혀 있는 약속이 많습니다. (최대 3개)' };
  const hour = Math.max(10, Math.min(20, Math.round(options.hour)));
  const minute = options.minute ?? 0;
  const diff = minutesUntilTarget(world, options.date, hour, minute);
  if (diff < 30) return { ok: false, message: '지금보다 적어도 30분 뒤 시간으로 잡아 주세요.' };

  const place = getPromisePlace(options.placeId);
  const group = relationGroup(npc.kind)!;
  const purpose = group === 'friend' ? 'hangout' : 'date';
  const dateLabel = formatDateLabel(options.date, false);
  const timeText = formatHourLabel(hour, minute);
  const thread = ensureDmThread(world, npcId);
  const relation = ensureRelation(world, npcId);
  const intimacy = relation?.intimacy ?? 30;
  const trust = relation?.trust ?? 30;
  const conflict = relation?.conflict ?? 0;
  if (relation) relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);

  const inviteText = group === 'friend'
    ? `${dateLabel} ${timeText}에 ${place.name}에서 놀자! 시간 돼?`
    : group === 'lover'
      ? `우리 ${dateLabel} ${timeText}에 ${place.name}에서 데이트 어때? 보고 싶어 ♥`
      : `여보, ${dateLabel} ${timeText}에 ${place.name}에서 같이 시간 보내요!`;
  pushMessage(thread, world, 'player', options.messageText ?? inviteText, 'text');

  const busyActivity = isNpcBusyAt(npc, hour);
  let chance = (group === 'friend' ? 0.82 : 0.9) + (intimacy - 40) / 300 + (trust - 40) / 400 - conflict / 150;
  if (group === 'lover' || group === 'spouse') chance += 0.06;
  if (busyActivity) chance -= 0.5;
  chance = Math.max(0.08, Math.min(0.98, chance));
  const roll = Math.random();

  /* ---------- 수락 ---------- */
  if (roll < chance) {
    const promiseId = `promise_${world.promises.length + 1}_${options.date.month}_${options.date.day}_h`;
    const promise: PromiseItem = {
      id: promiseId,
      npcId,
      threadId: thread.id,
      date: options.date,
      hour,
      minute,
      place: place.name,
      placeId: place.placeId,
      purpose,
      initiator: 'player',
      text: `${dateLabel} ${timeText} ${place.name}에서 만나요!`,
      status: 'accepted',
    };
    world.promises.push(promise);
    const replies = group === 'friend'
      ? [`오 좋아! ㅋㅋ ${dateLabel} ${timeText}에 ${place.name}에서 보자 😆`, `좋아!! ${place.name} ㄱㄱ! 그때 꼭 보자 ㅋㅋ`, `오케이! ${timeText}까지 준비 완료하고 나갈게 ㅋㅋ`]
      : group === 'lover'
        ? [`완전 좋아 ♥ ${dateLabel} ${timeText}에 ${place.name}에서 데이트 하자! 기다릴게 ♥`, `응 좋아 ♥ 그날 ${place.name}에서 꼭 보자! 벌써 설렌다 ♥`, `좋아…! ${dateLabel} ${timeText} 손꼽아 기다릴게 ♥`]
        : [`좋아 여보! 그날 ${timeText}에 ${place.name}에서 같이 시간 보내요 ♥`, `그래, 내가 시간 비워 둘게. ${place.name}에서 보자 ♥`];
    pushMessage(thread, world, npcId, pickReply(replies), 'promise', { promiseId, mood: 'happy' });
    adjustRelation(world, npcId, { intimacy: 3, trust: 2 }, { text: `${dateLabel} ${timeText} ${place.name}에서 만나기로 약속했다.`, weight: 2 });
    logTimeline(world, 'relation', `${npc.name}과(와) ${dateLabel} ${timeText} ${place.name}에서 ${purpose === 'date' ? '데이트' : '놀기'}로 약속했다.`);
    return { ok: true, message: `${npc.name}이(가) 약속을 수락했어요! ${dateLabel} ${timeText} · ${place.name}`, promiseId };
  }

  /* ---------- 다른 시간 제안 (문자에서 수락/거절) ---------- */
  if (roll < chance + 0.24 || busyActivity) {
    const alt = findAlternativeTime(world, npc, options.date, hour);
    const altLabel = formatDateLabel(alt.date, false);
    const altTime = `${alt.hour}시`;
    const promiseId = `promise_${world.promises.length + 1}_${alt.date.month}_${alt.date.day}_a`;
    const promise: PromiseItem = {
      id: promiseId,
      npcId,
      threadId: thread.id,
      date: alt.date,
      hour: alt.hour,
      minute: 0,
      place: place.name,
      placeId: place.placeId,
      purpose,
      initiator: 'npc',
      text: `${altLabel} ${altTime}에 ${place.name}에서 만날래?`,
      status: 'pending',
    };
    world.promises.push(promise);
    const reason = busyActivity ? `${busyActivity} 중이라` : '그 시간은 좀 어려워서';
    let reply: string;
    if (group === 'friend') reply = `아 ${reason}… ${altLabel} ${altTime}에 ${place.name}은 어때? 나 그때는 돼!`;
    else if (group === 'lover') reply = `아… ${reason} 미안 ㅠ ${altLabel} ${altTime}에 ${place.name}에서 보면 안 될까? 꼭 보고 싶어 ♥`;
    else reply = `여보, 그 시간엔 ${busyActivity ?? '일이 있어서'} 조금 어려워. ${altLabel} ${altTime}에 ${place.name}에서 보는 건 어때?`;
    pushMessage(thread, world, npcId, reply, 'promise', { promiseId, mood: 'neutral' });
    logTimeline(world, 'relation', `${npc.name}이(가) 다른 시간을 제안했다.`, `${altLabel} ${altTime} ${place.name}`);
    return { ok: true, message: `${npc.name}이(가) 다른 시간을 제안했어요. 문자에서 수락해 보세요!`, promiseId };
  }

  /* ---------- 거절 ---------- */
  const declineId = `promise_${world.promises.length + 1}_${options.date.month}_${options.date.day}_d`;
  world.promises.push({
    id: declineId,
    npcId,
    threadId: thread.id,
    date: options.date,
    hour,
    minute,
    place: place.name,
    placeId: place.placeId,
    purpose,
    initiator: 'player',
    text: inviteText,
    status: 'declined',
  });
  const declineReplies = group === 'friend'
    ? ['아… 그날은 좀 어려울 것 같아 ㅠ 다음에 보자!', '미안, 그 시간은 안 될 것 같아. 다음에 꼭 놀자!']
    : group === 'lover'
      ? conflict >= 40
        ? ['미안… 요즘 마음이 좀 복잡해서. 다음에 이야기하자.']
        : ['미안, 그날은 어려울 것 같아 ㅠ 다음에 꼭 보자 ♥', '그날은 안 될 것 같아… 다음에 우리 더 좋은 날 보자 ♥']
      : ['여보, 그날은 다른 일정이 있어. 다음에 보자.'];
  pushMessage(thread, world, npcId, pickReply(declineReplies), 'text', { mood: 'sad' });
  adjustRelation(world, npcId, { conflict: conflict >= 40 ? 2 : 1, intimacy: -1 });
  return { ok: true, message: `${npc.name}이(가) 이번에는 어렵다고 답했어요. 다음 기회에 다시 물어보세요.`, promiseId: declineId };
}

/** 오늘 약속이 있는 상대인지 확인용 */
export function getTodayPromises(world: World, npcId?: string): PromiseItem[] {
  return world.promises.filter(
    (promise) => promise.status === 'accepted' && sameDate(promise.date, world.time) && (!npcId || promise.npcId === npcId),
  );
}

/**
 * 약속 당일 내가 먼저 보내는 연락 — 출발했어! / 도착했어! / 조금 늦을 것 같아(+30분) / 미안, 취소할게
 * 도착 연락(startHangout)은 같은 날이면 바로 만남 씬으로 이어진다.
 */
export function contactPromise(world: World, promiseId: string, action: PromiseContactAction): { ok: boolean; message: string; startHangout?: boolean } {
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise || promise.status !== 'accepted') return { ok: false, message: '연락할 수 있는 약속이 없습니다.' };
  if (!sameDate(promise.date, world.time)) {
    return { ok: false, message: `약속은 ${formatDateLabel(promise.date, false)} ${promiseTimeLabel(promise.hour, promise.minute ?? 0)}입니다.` };
  }
  if (promise.inProgress) return { ok: false, message: '이미 만남이 진행 중입니다.' };
  const npc = world.npcs[promise.npcId];
  if (!npc || !npc.alive) return { ok: false, message: '상대를 찾을 수 없습니다.' };
  const thread = ensureDmThread(world, npc.id);
  const place = getPromisePlace(promise.placeId, promise.place);
  const group = relationGroup(npc.kind) ?? 'friend';
  const relation = ensureRelation(world, npc.id);
  if (relation) relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);

  if (action === 'canceled') {
    promise.status = 'canceled';
    promise.playerContact = 'canceled';
    pushMessage(thread, world, 'player', `미안, 오늘 ${place.name} 약속 취소할게. 다음에 꼭 보자.`, 'text');
    const reply = group === 'lover'
      ? '…알겠어. 많이 아쉽다. 다음에 꼭 보자 ♥'
      : group === 'spouse'
        ? '알겠어, 여보. 무슨 일 있으면 이야기해.'
        : '아 아쉽다 ㅠ 알겠어, 다음에 꼭 보자!';
    pushMessage(thread, world, npc.id, reply, 'text', { mood: 'sad' });
    adjustRelation(world, npc.id, { intimacy: -3, trust: -2, conflict: 3 }, { text: `${place.name} 약속을 취소했다.`, weight: -1 });
    logTimeline(world, 'relation', `${npc.name}과의 ${place.name} 약속을 취소했다.`, '다음에 다시 잡기로 했다');
    return { ok: true, message: '약속을 취소하고 상대에게 사과 문자를 보냈습니다.' };
  }

  if (action === 'late') {
    promise.lateMinutes = (promise.lateMinutes ?? 0) + 30;
    promise.playerContact = 'late';
    const shifted = addMinutes({ year: promise.date.year, month: promise.date.month, day: promise.date.day, hour: promise.hour, minute: promise.minute ?? 0 }, 30);
    promise.hour = shifted.hour;
    promise.minute = shifted.minute;
    pushMessage(thread, world, 'player', '조금 늦을 것 같아! 30분만 기다려 줘 미안 ㅠ', 'text');
    const reply = group === 'lover' ? '응 천천히 와, 나 기다릴게 ♥ 조심히 오고!' : group === 'spouse' ? '알겠어, 서두르지 말고 조심히 와.' : 'ㅇㅋ 천천히 와~ 나 구경하고 있을게!';
    pushMessage(thread, world, npc.id, reply, 'text', { mood: 'neutral' });
    logTimeline(world, 'relation', `${npc.name}에게 30분 늦는다고 연락했다.`, `${formatHourLabel(promise.hour, promise.minute)}로 조정`);
    return { ok: true, message: `${npc.name}에게 30분 늦는다고 연락했습니다. (${formatHourLabel(promise.hour, promise.minute)})` };
  }

  if (action === 'departed') {
    promise.playerContact = 'departed';
    pushMessage(thread, world, 'player', '출발했어! 곧 도착해', 'text');
    const reply = group === 'lover' ? '응 조심히 와! 내가 기다리고 있을게 ♥' : group === 'spouse' ? '그래, 조심히 와. 기다리고 있을게.' : 'ㅇㅋ 조심히 와~ 나도 준비하고 나갈게!';
    pushMessage(thread, world, npc.id, reply, 'text', { mood: 'happy' });
    adjustRelation(world, npc.id, { intimacy: 1 }, { text: `${place.name} 약속에 먼저 출발 연락을 했다.`, weight: 1 });
    logTimeline(world, 'relation', `${npc.name}에게 출발한다고 연락했다.`, place.name);
    return { ok: true, message: `${npc.name}에게 출발 연락을 보냈습니다.` };
  }

  // arrived — 도착 연락
  promise.playerContact = 'arrived';
  pushMessage(thread, world, 'player', `${place.name} 도착했어!`, 'text');
  const reply = group === 'lover' ? '응 나도 거의 다 왔어! 금방 갈게, 조금만 기다려 ♥' : group === 'spouse' ? '알겠어, 나도 지금 가고 있어.' : '어 벌써 왔어? 나 지금 가는 중! 금방 가!';
  pushMessage(thread, world, npc.id, reply, 'text', { mood: 'happy' });
  return { ok: true, message: `${place.name}에 도착했다고 연락했습니다.`, startHangout: canContactForHangout(npc.kind) };
}

export function getHangoutGreeting(promise: PromiseItem, npc: Npc): string {
  const place = getPromisePlace(promise.placeId, promise.place);
  const group = relationGroup(npc.kind) ?? 'friend';
  const pool = group === 'friend'
    ? [
        `야! ${place.name}에서 만나다니 좋다 ㅋㅋ 안 왔길래 걱정했네!`,
        `오 왔구나! ${place.icon} ${place.name} 분위기 진짜 좋다!`,
        '안녕~! 오늘 뭐 하고 놀까?!',
      ]
    : group === 'lover'
      ? [
          `보고 싶었어…! ${place.icon} ${place.name}에서 만나니까 진짜 설렌다 ♥`,
          '왔구나 ♥ 안 본 사이에 더 예뻐진 것 같아…',
          '드디어 만났다… 오늘 하루 종일 기다렸어 ♥',
        ]
      : [
          `여보, 왔어? ${place.name}까지 나오느라 고생했어.`,
          '반가워요, 여보. 오늘도 함께라서 좋다.',
          `왔구나. ${place.icon} ${place.name} 분위기 좋네. 천천히 둘러보자.`,
        ];
  return pickReply(pool);
}

/** 약속 장소로 실제 이동하고 만남 씬을 시작한다 */
export function startHangout(world: World, promiseId: string): { ok: boolean; message: string } {
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise || promise.status !== 'accepted') return { ok: false, message: '만날 수 있는 약속이 없습니다.' };
  if (!sameDate(promise.date, world.time)) return { ok: false, message: `약속은 ${formatDateLabel(promise.date, false)}입니다.` };
  const npc = world.npcs[promise.npcId];
  if (!npc || !npc.alive) return { ok: false, message: '상대를 찾을 수 없습니다.' };
  if (!canContactForHangout(npc.kind)) return { ok: false, message: `${npc.name}과(는) 약속 장소에서 만나는 상대가 아니에요.` };
  const place = getPromisePlace(promise.placeId, promise.place);
  promise.placeId = place.placeId;
  promise.place = place.name;
  promise.inProgress = true;
  promise.hangoutLines = promise.hangoutLines ?? [];
  promise.activities = promise.activities ?? [];
  promise.talkedTopics = promise.talkedTopics ?? [];
  world.player.placeId = place.placeId;
  const thread = ensureDmThread(world, npc.id);
  pushMessage(thread, world, 'player', `(약속) ${place.name}에서 ${npc.name}을(를) 만났다.`, 'system');
  promise.hangoutLines.push({
    id: `hl_${promise.id}_start_${world.time.hour}${world.time.minute}`,
    speaker: 'system',
    text: `📅 ${place.icon} ${place.name}에서 ${npc.name}을(를) 만났다!`,
    kind: 'system',
  });
  promise.hangoutLines.push({
    id: `hl_${promise.id}_hi`,
    speaker: 'npc',
    text: getHangoutGreeting(promise, npc),
    kind: 'talk',
  });
  logTimeline(world, 'relation', `${place.name}에서 ${npc.name}을(를) 만났다.`, '약속 장소 도착');
  return { ok: true, message: `${place.name}에서 ${npc.name}을(를) 만났어요!` };
}

/** 지금 고를 수 있는 대화 주제 3~4개 (장소·관계·갈등·이미 나눈 주제 반영) */
export function getHangoutTopics(world: World, promise: PromiseItem): HangoutTopicDef[] {
  const npc = world.npcs[promise.npcId];
  if (!npc) return [];
  const placeId = getPromisePlace(promise.placeId, promise.place).placeId;
  const relation = world.relations[npc.id];
  const conflict = relation?.conflict ?? 0;
  const used = new Set(promise.talkedTopics ?? []);
  const available = HANGOUT_TOPICS.filter((topic) => {
    if (topic.placeId && topic.placeId !== placeId) return false;
    if (topic.kinds && !topic.kinds.includes(npc.kind)) return false;
    if (topic.needsConflict && conflict < 8) return false;
    return true;
  });
  const fresh = available.filter((topic) => !used.has(topic.id));
  if (fresh.length >= 3) return fresh.slice(0, 4);
  return [...fresh, ...available.filter((topic) => used.has(topic.id))].slice(0, 4);
}

function pickTopicReply(npc: Npc, replies: { text: string; tag?: string }[]): string {
  const traits = [...npc.personality, ...npc.traits];
  const tagged = replies.filter((reply) => reply.tag && traits.some((trait) => trait.includes(reply.tag!) || reply.tag!.includes(trait)));
  const pool = tagged.length > 0 ? tagged : replies;
  return pickReply(pool).text;
}

/** 선택한 대화 주제로 실제 말풍선을 주고받는다 */
export function chooseHangoutTopic(world: World, promiseId: string, topicId: string): { ok: boolean; message: string } {
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise || !promise.inProgress) return { ok: false, message: '진행 중인 만남이 없습니다.' };
  const npc = world.npcs[promise.npcId];
  if (!npc) return { ok: false, message: '상대를 찾을 수 없습니다.' };
  const topics = getHangoutTopics(world, promise);
  const topic = topics.find((item) => item.id === topicId);
  if (!topic) return { ok: false, message: '대화 주제를 찾을 수 없습니다.' };
  const group = relationGroup(npc.kind);
  if (!group) return { ok: false, message: '대화할 수 없는 상대입니다.' };
  const used = new Set(promise.talkedTopics ?? []);
  const repeat = used.has(topic.id);
  promise.hangoutLines = promise.hangoutLines ?? [];
  promise.hangoutLines.push({ id: `hl_${promise.id}_p_${promise.hangoutLines.length}`, speaker: 'player', text: topic.playerLine[group], kind: 'talk' });
  const reply = pickTopicReply(npc, topic.replies[group]);
  promise.hangoutLines.push({ id: `hl_${promise.id}_n_${promise.hangoutLines.length}`, speaker: 'npc', text: reply, kind: 'talk' });
  promise.talkedTopics = [...(promise.talkedTopics ?? []), topic.id].slice(-20);
  const factor = repeat ? 0.4 : 1;
  const intimacy = Math.max(1, Math.round(topic.gain.intimacy * factor));
  const trust = Math.round(topic.gain.trust * factor);
  const conflict = Math.round(topic.gain.conflict * factor);
  adjustRelation(world, npc.id, { intimacy, trust, conflict });
  promise.hangoutAffection = (promise.hangoutAffection ?? 0) + intimacy;
  updateMood(world, 2, -1);
  return { ok: true, message: '' };
}

/** 만남 중 직접 한마디 입력해서 보내기 */
export function sendHangoutText(world: World, promiseId: string, text: string): { ok: boolean; message: string } {
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise || !promise.inProgress) return { ok: false, message: '진행 중인 만남이 없습니다.' };
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, message: '한마디를 입력해 주세요.' };
  const npc = world.npcs[promise.npcId];
  if (!npc) return { ok: false, message: '상대를 찾을 수 없습니다.' };
  // 아직 말이 서툰 나이라면 나이에 맞는 말로 바뀌어 전달된다
  const speechProfile = getPlayerSpeechProfile(world.player, world.time);
  const spoken = speechProfile.level < 4 ? transformPlayerSpeech(trimmed, speechProfile.age).spoken : trimmed;
  const analysis = analyzeMessage(trimmed);
  promise.hangoutLines = promise.hangoutLines ?? [];
  promise.hangoutLines.push({ id: `hl_${promise.id}_p_${promise.hangoutLines.length}`, speaker: 'player', text: spoken, kind: 'talk' });
  const reply = pickChildSpeechReply(speechProfile, npc, world.player.needs, trimmed) ?? npcReply(world, npc, analysis, trimmed);
  promise.hangoutLines.push({ id: `hl_${promise.id}_n_${promise.hangoutLines.length}`, speaker: 'npc', text: reply, kind: 'talk' });
  adjustRelation(world, npc.id, { trust: analysis.trust, intimacy: Math.max(1, analysis.intimacy), conflict: analysis.conflict });
  promise.hangoutAffection = (promise.hangoutAffection ?? 0) + Math.max(1, analysis.intimacy);
  updateMood(world, 2, 0);
  return { ok: true, message: '' };
}

export interface HangoutActivityResult {
  ok: boolean;
  message: string;
  minutes: number;
}

/** 장소·관계별 함께할 활동 실행 — 시간·소액 지출·관계 변화 반영 */
export function doHangoutActivity(world: World, promiseId: string, activityId: string): HangoutActivityResult {
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise || !promise.inProgress) return { ok: false, message: '진행 중인 만남이 없습니다.', minutes: 0 };
  const npc = world.npcs[promise.npcId];
  if (!npc) return { ok: false, message: '상대를 찾을 수 없습니다.', minutes: 0 };
  const place = getPromisePlace(promise.placeId, promise.place);
  const activity: HangoutActivityDef | undefined = getHangoutActivity(activityId);
  if (!activity) return { ok: false, message: '활동을 찾을 수 없습니다.', minutes: 0 };
  if (!getHangoutActivities(place.placeId, npc.kind).some((item) => item.id === activity.id)) {
    return { ok: false, message: '이 장소·관계에서는 할 수 없는 활동입니다.', minutes: 0 };
  }
  const group = relationGroup(npc.kind);
  if (!group) return { ok: false, message: '함께할 수 없는 상대입니다.', minutes: 0 };
  if (activity.cost && world.player.money + world.player.savings < activity.cost) {
    return { ok: false, message: `돈이 부족합니다. (${formatManWon(activity.cost)} 필요)`, minutes: 0 };
  }
  if (activity.cost) {
    payFromAssets(world, activity.cost);
    world.player.totalSpent += activity.cost;
    logTimeline(world, 'money', `${place.name}에서 ${activity.label} 지출`, `-${formatManWon(activity.cost)}`);
  }
  promise.hangoutLines = promise.hangoutLines ?? [];
  promise.hangoutLines.push({
    id: `hl_${promise.id}_a_${promise.hangoutLines.length}`,
    speaker: 'system',
    text: `${activity.icon} ${activity.label} (${activity.minutes}분${activity.cost ? ` · ${formatManWon(activity.cost)}` : ''})`,
    kind: 'activity',
  });
  promise.hangoutLines.push({ id: `hl_${promise.id}_ap_${promise.hangoutLines.length}`, speaker: 'player', text: activity.playerLines[group], kind: 'activity' });
  promise.hangoutLines.push({ id: `hl_${promise.id}_an_${promise.hangoutLines.length}`, speaker: 'npc', text: pickReply(activity.npcLines[group]), kind: 'activity' });
  promise.activities = [...(promise.activities ?? []), activity.id];
  adjustRelation(world, npc.id, { intimacy: activity.gain.intimacy, trust: activity.gain.trust, conflict: activity.gain.conflict });
  promise.hangoutAffection = (promise.hangoutAffection ?? 0) + activity.gain.intimacy;
  const relation = ensureRelation(world, npc.id);
  if (relation) relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);
  updateMood(world, 4, -3);
  return { ok: true, message: `${activity.label}을(를) 함께했어요! (${activity.minutes}분)`, minutes: activity.minutes };
}

/** 헤어지기 — 마무리 인사 후 약속을 지킨 것으로 기록하고 추억·일기·타임라인을 남긴다 */
export function finishHangout(world: World, promiseId: string): { ok: boolean; message: string } {
  const promise = world.promises.find((item) => item.id === promiseId);
  if (!promise || !promise.inProgress) return { ok: false, message: '진행 중인 만남이 없습니다.' };
  const npc = world.npcs[promise.npcId];
  if (!npc) return { ok: false, message: '상대를 찾을 수 없습니다.' };
  const place = getPromisePlace(promise.placeId, promise.place);
  const group = relationGroup(npc.kind) ?? 'friend';
  const activities = (promise.activities ?? []).map((id) => getHangoutActivity(id)?.label).filter(Boolean) as string[];
  const talked = promise.talkedTopics?.length ?? 0;
  const bonusIntimacy = 4 + Math.min(10, activities.length * 2) + Math.min(6, talked);
  const bonusTrust = 3 + Math.min(4, activities.length);
  promise.inProgress = false;
  promise.status = 'kept';
  promise.hangoutLines = promise.hangoutLines ?? [];
  const byePlayer = group === 'lover'
    ? '오늘 정말 행복했어… 다음에 또 보자 ♥'
    : group === 'spouse'
      ? '오늘도 고마웠어, 여보. 조심히 들어가!'
      : '오늘 진짜 재밌었다! 다음에 또 놀자 ㅋㅋ';
  const byeNpcPool = group === 'lover'
    ? ['응, 나도 오늘 꿈같았어 ♥ 다음엔 더 좋은 곳 가자!', '조심히 들어가… 또 보고 싶을 거야 ♥']
    : group === 'spouse'
      ? ['그래, 여보. 오늘 고생했어. 들어가서 연락해.', '나도 즐거웠어. 다음에도 이렇게 시간 보내자.']
      : ['ㅋㅋㅋ 그래! 오늘 꿀잼이었다. 다음에 또 모이자!', 'ㅇㅋ 조심히 들어가~ 다음에 더 재밌는 거 하자!'];
  const byeNpc = pickReply(byeNpcPool);
  promise.hangoutLines.push({ id: `hl_${promise.id}_bp_${promise.hangoutLines.length}`, speaker: 'player', text: byePlayer, kind: 'farewell' });
  promise.hangoutLines.push({ id: `hl_${promise.id}_bn_${promise.hangoutLines.length}`, speaker: 'npc', text: byeNpc, kind: 'farewell' });

  const activityText = activities.length > 0 ? activities.join(', ') : '이야기 나누기';
  adjustRelation(world, npc.id, { intimacy: bonusIntimacy, trust: bonusTrust, conflict: group === 'lover' ? -8 : -6 }, {
    text: `${place.name}에서 ${npc.name}과(와) 함께한 시간 (${activityText})`,
    weight: 3,
  });
  const relation = ensureRelation(world, npc.id);
  if (relation) {
    relation.lastInteractionDay = Math.floor(Date.now() / 86_400_000);
    relation.interactionCount += 1;
  }
  updateMood(world, 9, -7);
  const diaryTone = group === 'lover' ? '헤어지기 아쉬운 설레는 하루였다.' : group === 'spouse' ? '함께라서 든든한 하루였다.' : '웃음이 끊이지 않는 즐거운 하루였다.';
  addDiary(world, `${npc.name}과(와) ${place.name}에서`, `${place.name}에서 ${npc.name}을(를) 만나 ${activityText}을(를) 함께했다. ${diaryTone}`);
  logTimeline(world, 'relation', `${npc.name}과(와) ${place.name}에서 약속을 지켰다.`, `${activityText} · 대화 ${talked}번`);
  const thread = ensureDmThread(world, npc.id);
  pushMessage(thread, world, 'player', `(약속) 오늘 ${place.name}에서 즐거웠어!`, 'system');
  pushMessage(thread, world, npc.id, byeNpc, 'text', { mood: 'happy' });
  return { ok: true, message: `${npc.name}과(와) ${place.name}에서 즐거운 시간을 보냈습니다!` };
}

/** 시간 진행 중 약속 30분~정각(최대 60분 전)에 상대가 먼저 문자를 보낸다 */
export function checkPromiseReminders(world: World): void {
  for (const promise of world.promises) {
    if (promise.status !== 'accepted' || promise.preContactSent || promise.inProgress) continue;
    if (!sameDate(promise.date, world.time)) continue;
    const diff = minutesUntilTarget(world, promise.date, promise.hour, promise.minute ?? 0);
    if (diff > 60 || diff < -15) continue;
    const npc = world.npcs[promise.npcId];
    if (!npc || !npc.alive) continue;
    promise.preContactSent = true;
    const place = getPromisePlace(promise.placeId, promise.place);
    const group = relationGroup(npc.kind) ?? 'friend';
    const timeText = promise.minute ? formatHourLabel(promise.hour, promise.minute) : `${promise.hour}시`;
    const pool = group === 'friend'
      ? [
          `야 오늘 ${timeText}에 ${place.name} 맞지? 나 출발함!`,
          `오늘 ${timeText} ${place.name} 약속 기억나지? ㅋㅋ 나 좀 있다 나갈게!`,
          `${timeText} ${place.name}! 잊지 않았지? 나 벌써 준비 중 ㅋㅋ`,
        ]
      : group === 'lover'
        ? [
            `오늘 ${timeText} ${place.name} 데이트 기억나지? 보고 싶다, 지금 나갈게! ♥`,
            `우리 오늘 ${timeText} 약속 ♥ 빨리 보고 싶어! 나 준비 다 했어!`,
            `${place.name}에서 만나기까지 얼마 안 남았다… 두근두근 ♥ 나 출발할게!`,
          ]
        : [
            `여보 오늘 ${timeText} ${place.name} 약속 기억나? 나 먼저 준비하고 나갈게 ♥`,
            `오늘 ${timeText} ${place.name}! 잊지 않았지? 이따 봐요.`,
          ];
    const thread = ensureDmThread(world, npc.id);
    pushMessage(thread, world, npc.id, pickReply(pool), 'text', { mood: 'happy' });
    thread.unread = clamp100(thread.unread + 1);
  }
}

/* ------------------------------------------------------------------ */
/* NPC 자율 인생 진행                                                   */
/* ------------------------------------------------------------------ */

export function npcAgeSync(world: World): void {
  for (const npc of Object.values(world.npcs)) {
    const age = getAge(npc.birthDate, world.time);
    if (age !== npc.age) {
      npc.age = age;
      if (npc.alive) {
        if (npc.kind !== 'parent' && npc.kind !== 'child') {
          npc.lifeLog.unshift({ dateLabel: nowDateLabel(world), text: `${age}세 생일을 맞았다.` });
        }
      }
    }
    if (npc.alive) {
      if (npc.age < 7) npc.jobTitle = npc.kind === 'child' ? '아기' : '미취학';
      else if (npc.age < 13) npc.jobTitle = '초등학생';
      else if (npc.age < 16) npc.jobTitle = '중학생';
      else if (npc.age < 19) npc.jobTitle = '고등학생';
      if (npc.age >= 19 && ['학생', '미취학', '중학생', '고등학생'].includes(npc.jobTitle)) {
        npc.jobTitle = '대학생';
        npc.company = null;
      }
      npc.lifeStatus =
        npc.age < 7 ? '미취학 아동' : npc.age < 13 ? '초등학생' : npc.age < 16 ? '중학생' : npc.age < 19 ? '고등학생' : npc.age < 23 ? '대학생·사회초년생' : npc.age < 60 ? (npc.jobTitle || '직장인') : '은퇴';
    }
  }
}

function npcLifeEvent(world: World, npc: Npc, text: string, detail?: string): void {
  npc.lifeLog.unshift({ dateLabel: nowDateLabel(world), text });
  if (npc.lifeLog.length > 24) npc.lifeLog = npc.lifeLog.slice(0, 24);
  addMemory(world, npc.id, text, 1);
  const relation = world.relations[npc.id];
  if (relation && relation.intimacy >= 40) {
    logTimeline(world, 'relation', `${npc.name}의 소식: ${text}`, detail);
  }
}

/** 월 1회 NPC들의 인생이 스스로 진행된다 (취업·연애·결혼·출산·이사·은퇴 등) */
export function runNpcAutonomousMonth(world: World, rng: Rng): void {
  const playerAge = getAge(world.player.birthDate, world.time);
  const regions = Object.keys(getRegionIds());

  for (const npc of Object.values(world.npcs)) {
    if (!npc.alive) continue;
    if (npc.kind === 'child') continue;
    if (npc.kind === 'parent') {
      // 은퇴
      if (npc.age >= 62 && !['은퇴', '전업주부'].includes(npc.lifeStatus) && rng.chance(0.08)) {
        npc.lifeStatus = '은퇴';
        npc.jobTitle = '은퇴';
        npc.company = null;
        npc.wealth = Math.round(npc.wealth * 0.98);
        npcLifeEvent(world, npc, '직장에서 은퇴하고 여유로운 노후를 시작했다.');
      }
      // 노환으로 세상을 떠남 (78세 이상)
      if (npc.age >= 78) {
        const chance = 0.012 + (npc.age - 78) * 0.006;
        if (rng.chance(chance)) {
          npc.alive = false;
          npc.lifeStatus = '별세';
          npcLifeEvent(world, npc, `${npc.age}세로 세상을 떠났다.`);
          updateMood(world, -25, 20);
          addDiary(world, `${npc.name}의 부고`, `${npc.kind === 'parent' ? '부모님' : npc.name}이(가) 세상을 떠났다. 마음이 무겁다.`);
          logTimeline(world, 'family', `${npc.name}이(가) ${npc.age}세로 세상을 떠났다.`, '가족을 잃은 슬픔');
          const thread = ensureDmThread(world, npc.id);
          thread.unread = 0;
        }
      }
      continue;
    }

    // 형제자매 · 친구 · 연인 · 배우자 · 동료의 자율 인생
    if (npc.age < 19) {
      if (npc.kind === 'sibling' && rng.chance(0.15)) {
        npc.lifeLog.unshift({ dateLabel: nowDateLabel(world), text: `${npc.age}세, ${npc.jobTitle} 생활을 보내고 있다.` });
      }
      continue;
    }

    // 직업이 없는 성인 NPC는 취업 (연인/배우자 포함 — 단 배우자는 가사 가능)
    if (!npc.jobTitle || ['무직', '학생', '대학생', '대학생·사회초년생', '고등학생'].includes(npc.jobTitle)) {
      if (rng.chance(npc.jobTitle === '대학생' ? 0.22 : 0.18)) {
        const jobPool = ['회사원', '공무원', '교사', '간호사', '개발자', '디자이너', '요리사', '은행원', '연구원', '자영업자'];
        npc.jobTitle = rng.pick(jobPool);
        npc.company = `${getRegion(npc.regionId).shortName} 지역`;
        npc.wealth = Math.max(npc.wealth, rng.int(5, 25) * 1_000_000);
        npcLifeEvent(world, npc, `${npc.jobTitle}(으)로 취업했다.`);
      }
    } else if (npc.age < 60 && rng.chance(0.05)) {
      // 이직 / 승진
      if (rng.chance(0.35)) {
        npc.wealth = Math.round(npc.wealth * 1.08);
        npcLifeEvent(world, npc, `${npc.jobTitle} 경력이 쌓여 연봉이 올랐다.`);
      } else if (rng.chance(0.1)) {
        npc.jobTitle = '자영업자';
        npcLifeEvent(world, npc, '회사를 그만두고 자영업을 시작했다.');
      }
    }

    // 친구·형제자매의 연애·결혼·출산
    if (['friend', 'sibling'].includes(npc.kind) && !npc.spouseId && npc.age >= 24 && npc.age <= 48) {
      if (rng.chance(0.06)) npcLifeEvent(world, npc, '연인을 사귀기 시작했다. 마음이 설레 보인다.');
      else if (rng.chance(0.03)) {
        npc.spouseId = 'npc_spouse';
        npcLifeEvent(world, npc, '결혼식을 올렸다! 축하해 줄 일이 생겼다.');
      }
    }
    if (npc.kind === 'sibling' && npc.spouseId && npc.age <= 45 && rng.chance(0.025)) {
      npc.childIds.push(`npc_child_${npc.id}_${npc.childIds.length + 1}`);
      npcLifeEvent(world, npc, '아이가 태어났다. 부모가 되었다.');
    }

    // 이사
    if (npc.kind !== 'spouse' && rng.chance(0.02) && regions.length > 1) {
      const next = rng.pick(regions) as typeof npc.regionId;
      if (next !== npc.regionId) {
        npc.regionId = next;
        npcLifeEvent(world, npc, `${getRegion(next).name}(으)로 이사했다.`);
      }
    }

    // 관계가 소원해질 수 있다 (플레이어가 오래 연락 안 하면)
    const relation = world.relations[npc.id];
    if (relation) {
      const dayNum = Math.floor(Date.now() / 86_400_000);
      if (dayNum - relation.lastInteractionDay > 21 && relation.intimacy > 20) {
        relation.intimacy = clamp100(relation.intimacy - 1);
        if (rng.chance(0.1)) relation.conflict = clamp100(relation.conflict + 1);
      }
    }
    void playerAge;
  }

  // 연인이 오래 방치되고 갈등이 높으면 이별할 수 있다
  for (const npc of Object.values(world.npcs)) {
    if (npc.alive && npc.kind === 'lover' && npc.id !== 'player') {
      const relation = world.relations[npc.id];
      if (relation && relation.conflict >= 70 && relation.intimacy < 40 && rng.chance(0.15)) {
        npc.kind = 'friend';
        npc.since = nowDateLabel(world);
        logTimeline(world, 'relation', `${npc.name}과(와) 헤어졌다.`, '갈등이 쌓여 관계가 예전 같지 않다');
        addDiary(world, '이별', `${npc.name}과(와) 결국 헤어졌다. 마음이 아프다.`);
        updateMood(world, -18, 12);
      }
    }
  }
}

function getRegionIds(): Record<string, true> {
  return {
    seoul: true,
    busan: true,
    daegu: true,
    incheon: true,
    gwangju: true,
    daejeon: true,
    ulsan: true,
    sejong: true,
    gyeonggi: true,
    gangwon: true,
    chungbuk: true,
    chungnam: true,
    jeonbuk: true,
    jeonnam: true,
    gyeongbuk: true,
    gyeongnam: true,
    jeju: true,
  };
}

export function relationSummary(world: World, npcId: string): string {
  const relation = world.relations[npcId];
  if (!relation) return '';
  return `신뢰 ${relation.trust} · 친밀감 ${relation.intimacy} · 갈등 ${relation.conflict}`;
}

export function relationTone(relation: RelationState | undefined): string {
  if (!relation) return '알 수 없음';
  if (relation.conflict >= 50) return '갈등';
  if (relation.intimacy >= 75 && relation.trust >= 70) return '매우 가까움';
  if (relation.intimacy >= 55) return '가까움';
  if (relation.intimacy >= 35) return '보통';
  return '어색함';
}

export function npcKindLabel(kind: Npc['kind']): string {
  const map: Record<Npc['kind'], string> = {
    parent: '부모',
    sibling: '형제자매',
    friend: '친구',
    lover: '연인',
    spouse: '배우자',
    child: '자녀',
    colleague: '직장 동료',
    teacher: '선생님',
    neighbor: '이웃',
    other: '지인',
  };
  return map[kind];
}

export { nowTimeLabel };
