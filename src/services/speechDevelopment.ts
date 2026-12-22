import type { GameDate, Npc, PlayerNeeds } from '../types/game';
import { getAge } from './time';
import { hashString } from './rng';

/**
 * 나이에 따른 말하기 발달 단계.
 * 갑자기 또렷해지지 않고 0세 응애 → 1세 한 단어 → 2세 두 마디 → 3~4세 짧은 문장 → 5세 이상 또렷한 말로
 * 조금씩 알아들을 수 있게 나뉜다.
 */
export interface SpeechProfile {
  age: number;
  /** 0: 응애 옹알이 / 1: 한 단어 / 2: 두 마디 / 3: 짧은 문장 / 4: 또렷한 말 */
  level: 0 | 1 | 2 | 3 | 4;
  id: 'babble' | 'oneWord' | 'twoWord' | 'toddler' | 'clear';
  label: string;
  /** 자연어 약속 잡기 파서 사용 가능 여부 (5세 이상) */
  canMakePromises: boolean;
  /** NPC가 원문을 이해하는 정도 (0~1) */
  comprehension: number;
}

export function getSpeechProfileForAge(age: number): SpeechProfile {
  if (age <= 0) {
    return { age, level: 0, id: 'babble', label: '응애 옹알이', canMakePromises: false, comprehension: 0 };
  }
  if (age === 1) {
    return { age, level: 1, id: 'oneWord', label: '한 단어 옹알이', canMakePromises: false, comprehension: 0.3 };
  }
  if (age === 2) {
    return { age, level: 2, id: 'twoWord', label: '두 마디 유아어', canMakePromises: false, comprehension: 0.75 };
  }
  if (age <= 4) {
    return { age, level: 3, id: 'toddler', label: '짧은 문장', canMakePromises: false, comprehension: 0.95 };
  }
  return { age, level: 4, id: 'clear', label: '또렷한 말', canMakePromises: true, comprehension: 1 };
}

export function getPlayerSpeechProfile(player: { birthDate: GameDate }, now: GameDate): SpeechProfile {
  return getSpeechProfileForAge(getAge(player.birthDate, now));
}

export type SpeechNeed = 'hungry' | 'sleepy' | 'play' | 'comfort' | 'parent' | 'love' | 'greeting' | 'other';

/** 원문에서 아기·유아가 전하려는 핵심 욕구를 읽어낸다 */
export function detectSpeechNeed(text: string): SpeechNeed {
  const t = text.trim();
  if (/(배고|배파|배곱|배가\s*고|밥|먹|맘마|분유|우유|간식|젖)/.test(t)) return 'hungry';
  if (/(잘래|잘\s*자|잠|졸|낮잠|자고\s*싶)/.test(t)) return 'sleepy';
  if (/(놀|공원|밖|나가|가자|노라|산책| 심심)/.test(t)) return 'play';
  if (/(안아|무서|울|슬퍼|아파|싫|안\s*돼|혼자)/.test(t)) return 'comfort';
  if (/(엄마|아빠)/.test(t)) return 'parent';
  if (/(사랑|사라|고마|좋아|조아|안녕|기뻐)/.test(t)) return 'love';
  if (/(뭐해|뭐\s*해|어디|누구)/.test(t)) return 'greeting';
  return 'other';
}

/* ------------------------------------------------------------------ */
/* 플레이어 말풍선 변환                                                 */
/* ------------------------------------------------------------------ */

const NEWBORN_BABBLE = ['응애!', '응애응애~', '우앙!', '아부부~', '옹알옹알', '뿌우!', '으앙!'];
const ONE_WORD_BABBLE: Record<SpeechNeed, string[]> = {
  hungry: ['맘마!', '엄마… 맘마', '맘마… 응애'],
  sleepy: ['잠… 앙', '자… 응애', '잠!'],
  play: ['놀… 아부', '공… 아부', '놀!'],
  comfort: ['싫어~ 앙', '으앙…', '앙!'],
  parent: ['엄마… 응애', '아빠… 아부', '엄마!'],
  love: ['조아… 응애', '사라… 아부'],
  greeting: ['아부…?', '응애?'],
  other: ['아부부…', '옹… 알', '응애?', '뿌우…'],
};

function seededPick<T>(items: readonly T[], seedText: string): T {
  const index = hashString(seedText) % items.length;
  return items[index];
}

/** 유아어 발음 서투름 치환 (싶어→시퍼, 놀자→노라, 좋아→조아 …) */
function toddlerPronunciation(text: string): string {
  let t = text.trim();
  const subs: Array<[RegExp, string]> = [
    [/배고파요|배고픕니다|배고프다|배고파용/g, '배고파'],
    [/싶어요|싶어|싶당/g, '시퍼'],
    [/싫어요|싫어/g, '시러'],
    [/좋아요|좋아/g, '조아'],
    [/놀아요|놀아|놀자/g, '노라'],
    [/그래요|그래/g, '그라'],
    [/맞아요|맞아/g, '마자'],
    [/있어요|있어/g, '이써'],
    [/없어요|없어/g, '업써'],
    [/먹을래|먹을게/g, '먹을라'],
    [/할래|할게/g, '할라'],
  ];
  for (const [pattern, replacement] of subs) t = t.replace(pattern, replacement);
  return t;
}

/** 조사 생략 (공원에서→공원, 학교에→학교 …) */
function stripParticles(text: string): string {
  return text
    .replace(/([가-힣]{2,})(에서|으로|에게|한테|은|는|이|가|을|를|와|과|도|만|에|로)(?=\s|$|[,.!?~])/g, '$1')
    .replace(/(\d+시)(에|에는)(?=\s|$)/g, '$1');
}

function transformOneWord(text: string, seedKey: string): string {
  const need = detectSpeechNeed(text);
  return seededPick(ONE_WORD_BABBLE[need], seedKey);
}

function transformTwoWord(text: string): string {
  let t = stripParticles(toddlerPronunciation(text)).replace(/[.,!?~]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) t = '응애?';
  const tokens = t.split(' ');
  if (tokens.length > 3) t = tokens.slice(0, 3).join(' ');
  if (t.length > 14) t = t.slice(0, 14);
  return t;
}

function transformToddler(text: string): string {
  let t = toddlerPronunciation(text).replace(/\s+/g, ' ').trim();
  if (!t) t = '응애?';
  const tokens = t.split(' ');
  if (tokens.length > 7) t = tokens.slice(0, 7).join(' ');
  if (t.length > 36) t = t.slice(0, 36);
  return t;
}

export interface SpeechTransform {
  profile: SpeechProfile;
  /** 상대에게 실제로 들리는 말 (말풍선에 표시) */
  spoken: string;
  /** 플레이어가 원래 하려던 말 */
  original: string;
  /** 말이 변환되었는지 */
  changed: boolean;
}

/** 나이에 맞게 플레이어의 입력을 말풍선용 말로 바꾼다 */
export function transformPlayerSpeech(text: string, age: number): SpeechTransform {
  const profile = getSpeechProfileForAge(age);
  const original = text.trim();
  let spoken = original;
  if (profile.level === 0) {
    spoken = seededPick(NEWBORN_BABBLE, `${original}|${age}`);
  } else if (profile.level === 1) {
    spoken = transformOneWord(original, `${original}|${age}`);
  } else if (profile.level === 2) {
    spoken = transformTwoWord(original);
  } else if (profile.level === 3) {
    spoken = transformToddler(original);
  }
  if (!spoken) spoken = '응애?';
  return { profile, spoken, original, changed: spoken !== original };
}

/* ------------------------------------------------------------------ */
/* 나이별 NPC 반응                                                      */
/* ------------------------------------------------------------------ */

function needsVoice(needs?: PlayerNeeds): 'hungry' | 'sleepy' | 'diaper' | null {
  if (!needs) return null;
  if (needs.hunger <= 45) return 'hungry';
  if (needs.energy <= 40) return 'sleepy';
  if (needs.cleanliness <= 40) return 'diaper';
  return null;
}

function newbornReply(npc: Npc, needs: PlayerNeeds | undefined, seedKey: string): string {
  if (npc.kind === 'parent') {
    const isFather = npc.gender === 'male';
    const voice = needsVoice(needs);
    if (voice === 'hungry') {
      return seededPick(
        isFather
          ? ['우리 아기 배고파? 아빠가 분유 타 올게!', '응애응애~ 많이 배고팠구나. 어서 먹자!']
          : ['어머, 우리 아기 왜 응애해~ 배고파? 분유 줄까?', '응애응애~ 배고픈가 봐. 따뜻한 분유 줄게!'],
        seedKey,
      );
    }
    if (voice === 'sleepy') {
      return seededPick(
        isFather
          ? ['아빠가 안아줄게, 뚝! 잘 자야지~', '졸린 우리 아기, 토닥토닥~']
          : ['졸려서 칭얼거리는구나, 토닥토닥~', '응애… 졸린가 봐. 엄마가 재워 줄게.'],
        seedKey,
      );
    }
    if (voice === 'diaper') {
      return seededPick(
        isFather
          ? ['기저귀 갈아 줄 시간이야! 금방 끝낼게~', '우리 아기 뽀송뽀송하게 갈아 주자!']
          : ['응애응애? 기저귀 갈아줄 시간이네~', '냄새 났다! 기저귀 갈아 주자~'],
        seedKey,
      );
    }
    return seededPick(
      isFather
        ? ['아빠가 안아줄게, 뚝!', '응애응애? 우리 아기 뭐 하는 거야~ ㅎㅎ', '우쭈쭈, 아빠가 여기 있지!', '우리 아기 힘차게 우는구나!']
        : ['어머, 우리 아기 왜 응애해~ 배고파? 분유 줄까?', '우쭈쭈, 옹알이도 잘하네 우리 아기!', '우리 아기 목소리 너무 귀여워~', '엄마 여기 있어~ 토닥토닥.'],
      seedKey,
    );
  }
  if (npc.kind === 'sibling') {
    return seededPick(['어! 아기 또 응애한다!', '엄마~ 아기 우는 것 같아요!', '귀엽다, 손 잡아줄까?', '아기 옹알이 한다 ㅋㅋ'], seedKey);
  }
  return seededPick(['어? 아기가 응애 하고 있네!', '어머, 아기가 뭔가 말하는 것 같아요!', '아기가 옹알이를 하는구나~'], seedKey);
}

function oneWordReply(npc: Npc, need: SpeechNeed, seedKey: string): string {
  if (npc.kind === 'parent') {
    const isFather = npc.gender === 'male';
    if (need === 'hungry') {
      return seededPick(
        isFather ? ['우리 아기 배고파? 아빠가 분유 타 줄게!', '맘마! 분유 먹자~'] : ['어머, 배고픈가 봐! 분유 줄까?', '맘마라고 했구나! 우리 아기 기특해~'],
        seedKey,
      );
    }
    if (need === 'sleepy') return seededPick(['졸린가 봐, 토닥토닥 자자~', '잠이라고 했어? 우리 아기 잘 알아듣네~'], seedKey);
    if (need === 'play') return seededPick(['놀고 싶구나! 같이 놀아 줄까?', '놀이! 여기 앉아서 같이 놀자~'], seedKey);
    if (need === 'comfort') return seededPick(['우쭈쭈, 괜찮아~ 안아 줄게.', '싫은 거야? 토닥토닥, 괜찮아.'], seedKey);
    if (need === 'parent') return seededPick(isFather ? ['아빠 왔다~ 안아 줄게!', '아빠 여기 있어!'] : ['엄마 여기 있어~', '엄마 왔어! 안아 줄까?'], seedKey);
    if (need === 'love') return seededPick(['우리 아기 기특해~ 옹알이 잘했어!', '어머, 고맙다고? 기특한 우리 아기♥'], seedKey);
    return seededPick(['응? 뭐라고 했어? 우리 아기 목소리 너무 귀여워~', '옹알이 잘하는구나! 기특해~'], seedKey);
  }
  if (npc.kind === 'sibling') {
    return seededPick(['어! 아기가 뭐라고 했어! ㅋㅋ', '아기 말 배우는 것 같아!', '귀엽다~ 한 번 더 해 줘!'], seedKey);
  }
  return seededPick(['어머, 기특해~', '옹알이 잘하는구나!'], seedKey);
}

const FUTURE_WORD_RE = /(내일|모레|어제|요일|오전|오후|저녁|밤|아침|약속|데이트|\d+\s*시|\d+\s*분|\d+\s*월)/;

function twoWordReply(npc: Npc, need: SpeechNeed, original: string, seedKey: string): string {
  if (FUTURE_WORD_RE.test(original)) {
    return seededPick(['내일? 오늘 놀아!', '내일 말고 오늘 놀자~', '시간은 아직 어려워! 같이 놀자~', '약속? 글쎄, 지금 같이 놀아!'], seedKey);
  }
  if (npc.kind === 'parent') {
    const isFather = npc.gender === 'male';
    if (need === 'hungry') return seededPick(isFather ? ['배고파? 아빠가 맛있는 거 해 줄게!', '우리 아기 배고파~ 앉아서 먹자!'] : ['배고파? 맛있는 거 먹자~ 앉아!', '우리 아기 밥 먹자~ 엄마가 해 줄게!'], seedKey);
    if (need === 'sleepy') return seededPick(['조금 졸리면 낮잠 자자~', '자고 싶어? 토닥토닥 재워 줄게~'], seedKey);
    if (need === 'play') return seededPick(['공원 가자! 손 잡고 가자~', '놀고 싶구나! 같이 놀아 줄게~'], seedKey);
    if (need === 'comfort') return seededPick(['괜찮아~ 내가 안아 줄게.', '무서웠어? 괜찮아, 여기 있어.'], seedKey);
    if (need === 'parent') return seededPick(isFather ? ['아빠 여기 있어~', '아빠가 안아 줄게!'] : ['엄마 여기 있어~', '엄마 왔어!'], seedKey);
    if (need === 'love') return seededPick(['나도 사랑해~ 우리 아기 최고!', '고마워~ 기특한 우리 아기♥'], seedKey);
    return seededPick(['응, 무슨 말인지 알겠어! ㅎㅎ', '그래그래~ 말 잘한다!', '오 그렇구나! 좋아~'], seedKey);
  }
  if (npc.kind === 'sibling') {
    return seededPick(['아기 말 잘한다 ㅋㅋ', '오 그렇구나! 같이 놀자!'], seedKey);
  }
  return seededPick(['어머, 말 잘하네~', '그렇구나! 귀엽다~'], seedKey);
}

/**
 * 신생아·유아(0~2세)에게 NPC가 해 주는 반응.
 * 3세 이상은 원래 NPC 말투(npcReply)를 그대로 쓴다.
 */
export function pickChildSpeechReply(
  profile: SpeechProfile,
  npc: Npc,
  needs: PlayerNeeds | undefined,
  originalText: string,
): string | null {
  if (profile.level >= 3) return null;
  const seedKey = `${npc.id}|${originalText}|${profile.age}`;
  if (profile.level === 0) return newbornReply(npc, needs, seedKey);
  const need = detectSpeechNeed(originalText);
  if (profile.level === 1) return oneWordReply(npc, need, seedKey);
  return twoWordReply(npc, need, originalText, seedKey);
}

/** 채팅 입력창 아래 안내 문구 (5세 이상은 null) */
export function speechHintFor(profile: SpeechProfile): string | null {
  switch (profile.level) {
    case 0:
      return '👶 신생아 시기에는 말 대신 응애응애 옹알이로만 전해져요.';
    case 1:
      return '🍼 한 살 — 한 단어 옹알이로 엄마·아빠가 겨우 눈치채요.';
    case 2:
      return '🧸 두 살 — 짧은 두 마디 유아어로 말해요.';
    case 3:
      return '🌱 세 살 — 조금씩 말이 트여 짧은 문장으로 말해요.';
    default:
      return null;
  }
}
