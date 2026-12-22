import type { NpcKind, PlaceType } from '../types/game';
import { PLACES } from './places';

/* ------------------------------------------------------------------ */
/* 약속 장소 · 시간                                                     */
/* ------------------------------------------------------------------ */

export type RelationGroup = 'friend' | 'lover' | 'spouse';

/** 약속·대화 말투를 결정하는 관계 묶음 (형제자매는 친구와 같은 반말 말투) */
export function relationGroup(kind: NpcKind): RelationGroup | null {
  if (kind === 'friend' || kind === 'sibling') return 'friend';
  if (kind === 'lover') return 'lover';
  if (kind === 'spouse') return 'spouse';
  return null;
}

/** 놀자/데이트 연락을 보낼 수 있는 관계인지 */
export function canContactForHangout(kind: NpcKind): boolean {
  return kind === 'friend' || kind === 'lover' || kind === 'spouse';
}

export interface PromisePlaceOption {
  placeId: PlaceType;
  name: string;
  icon: string;
  description: string;
  /** 약속 문자에 넣는 자연스러운 표현 */
  phrase: string;
}

export const PROMISE_PLACES: PromisePlaceOption[] = [
  { placeId: 'park', name: '공원', icon: '🌳', description: '산책하고 벤치에서 수다 떨기 좋아요', phrase: '동네 공원' },
  { placeId: 'cafe', name: '카페', icon: '☕', description: '커피와 디저트를 나누며 이야기해요', phrase: '카페' },
  { placeId: 'market', name: '마트·상가', icon: '🛒', description: '구경하고 간식을 사 먹어요', phrase: '마트·상가' },
  { placeId: 'library', name: '도서관', icon: '📚', description: '조용히 책을 보며 시간을 보내요', phrase: '도서관' },
  { placeId: 'home', name: '우리 집', icon: '🏠', description: '편하게 쉬며 이야기를 나눠요', phrase: '우리 집' },
  { placeId: 'studio', name: '스튜디오', icon: '🎨', description: '그림과 창작 작업을 함께해요', phrase: '스튜디오' },
];

export function getPromisePlace(placeId?: PlaceType, fallbackName?: string): PromisePlaceOption {
  const found = placeId ? PROMISE_PLACES.find((place) => place.placeId === placeId) : undefined;
  if (found) return found;
  // 문자로 직접 말한 장소(헬스장·학교·문화센터 등)도 실제 장소 정의로 이어 준다
  if (placeId) {
    const defined = PLACES.find((place) => place.id === placeId);
    if (defined) {
      return {
        placeId: defined.id,
        name: defined.name,
        icon: defined.icon,
        description: defined.description,
        phrase: defined.name,
      };
    }
  }
  const byName = fallbackName
    ? PROMISE_PLACES.find((place) => place.name === fallbackName || place.phrase === fallbackName || fallbackName.includes(place.name))
    : undefined;
  if (byName) return byName;
  if (fallbackName === '영화관' || fallbackName === '맛집') return PROMISE_PLACES.find((place) => place.placeId === 'market')!;
  return PROMISE_PLACES[0];
}

/** 약속 시간 선택지 (10:00~20:00 정각) */
export const PROMISE_HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

export function formatHourLabel(hour: number, minute = 0): string {
  if (minute === 0) return `${String(hour).padStart(2, '0')}:00`;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ */
/* 만남 장소 대화 주제                                                   */
/* ------------------------------------------------------------------ */

export interface TopicReply {
  text: string;
  /** NPC 성격·특성 문자열과 겹치면 우선 선택 */
  tag?: string;
}

export interface HangoutTopicDef {
  id: string;
  label: string;
  icon: string;
  /** 이 장소에서만 고를 수 있는 주제 */
  placeId?: PlaceType;
  /** 이 관계에서만 고를 수 있는 주제 */
  kinds?: NpcKind[];
  /** 갈등이 있을 때만 등장 */
  needsConflict?: boolean;
  playerLine: Record<RelationGroup, string>;
  replies: Record<RelationGroup, TopicReply[]>;
  gain: { intimacy: number; trust: number; conflict: number };
}

export const HANGOUT_TOPICS: HangoutTopicDef[] = [
  /* ---------- 장소별 주제 ---------- */
  {
    id: 'place_park',
    label: '이 공원 분위기 좋지 않아?',
    icon: '🌳',
    placeId: 'park',
    playerLine: {
      friend: '야 이 공원 분위기 좋지 않아? 바람도 딱 좋다!',
      lover: '여기 공원 분위기 너무 좋지 않아? 너랑 걸으니까 더 좋다 ♥',
      spouse: '여보, 이 공원 분위기 좋지? 오랜만에 같이 걸으니까 좋다.',
    },
    replies: {
      friend: [
        { text: 'ㅋㅋㅋ 인정! 여기 벤치도 많아서 자주 오고 싶다.', tag: '낙천적' },
        { text: '그치? 사람도 별로 없고 딱 좋다 ㅋㅋ', tag: '외향적' },
        { text: '응 조용해서 마음이 편해져.', tag: '내향적' },
      ],
      lover: [
        { text: '맞아… 바람에 네 머리카락 날리는 것도 예쁘다 ♥', tag: '다정한' },
        { text: '나도야! 이 길을 너랑 계속 걷고 싶다 ♥', tag: '감수성 풍부' },
        { text: '헤헤, 다음에도 우리 이 공원 오자!', tag: '낙천적' },
      ],
      spouse: [
        { text: '그러게. 우리 처음 데이트한 것도 생각난다.', tag: '다정한' },
        { text: '오늘 날씨까지 완벽하네. 좋은 시간 보내자.', tag: '차분한' },
        { text: '응, 너랑 있으면 평범한 공원도 특별해져.', tag: '배려심 깊은' },
      ],
    },
    gain: { intimacy: 2, trust: 1, conflict: 0 },
  },
  {
    id: 'place_cafe',
    label: '여기 카페 분위기 어때?',
    icon: '☕',
    placeId: 'cafe',
    playerLine: {
      friend: '여기 카페 분위기 괜찮지? 뭐 마실래?',
      lover: '여기 카페 분위기 어때? 너랑 있으니까 어디든 좋네 ♥',
      spouse: '여기 카페 괜찮지? 오랜만에 조용히 앉아 있으니 좋다.',
    },
    replies: {
      friend: [
        { text: '오 분위기 좋다 ㅋㅋ 나는 아메리카노!', tag: '활발한' },
        { text: '음악도 좋네. 여기 자주 오자!', tag: '호기심 많은' },
        { text: '응, 창가 자리 진짜 좋다.', tag: '조용한' },
      ],
      lover: [
        { text: '응, 근데 나는 음료보다 네 옆자리가 더 좋아 ♥', tag: '유머러스한' },
        { text: '따뜻한 라떼 마시면서 너랑 있으니 꿈같다… ♥', tag: '감수성 풍부' },
        { text: '여기 디저트도 맛있어 보인다! 같이 먹자 ♥', tag: '낙천적' },
      ],
      spouse: [
        { text: '좋다. 너랑 커피 마시는 시간이 제일 편해.', tag: '다정한' },
        { text: '우리 신혼 때 가던 카페 같네 ㅎㅎ', tag: '유머러스한' },
        { text: '오늘은 천천히 이야기 많이 하자.', tag: '차분한' },
      ],
    },
    gain: { intimacy: 2, trust: 1, conflict: 0 },
  },
  {
    id: 'place_market',
    label: '뭐 사 먹을까?',
    icon: '🛒',
    placeId: 'market',
    playerLine: {
      friend: '야 뭐 사 먹을까? 저쪽에 맛있는 거 많다!',
      lover: '뭐 사 먹을까? 네가 먹고 싶은 거 다 사 줄게 ♥',
      spouse: '장 보는 김에 맛있는 거 사 갈까?',
    },
    replies: {
      friend: [
        { text: '떡볶이 어때?! 내가 한 입 줄게 ㅋㅋ', tag: '활발한' },
        { text: '오 저기 붕어빵 있다! 하나씩 먹자.', tag: '호기심 많은' },
        { text: '아무거나 좋아! 네가 고르는 거 믿어 ㅋㅋ', tag: '낙천적' },
      ],
      lover: [
        { text: '우리 하나 사서 나눠 먹자! 간접… 이 아니라 직접 먹는 거다 ♥', tag: '유머러스한' },
        { text: '네가 골라 주는 거 다 좋아. 나는 달달한 게 땡긴다 ♥', tag: '다정한' },
        { text: '웃긴 머리핀도 샀으면 좋겠다! 같이 골라 주라 ㅎㅎ', tag: '호기심 많은' },
      ],
      spouse: [
        { text: '아이들 간식도 하나 챙겨 가자.', tag: '책임감 강한' },
        { text: '오늘은 내가 사는 거야. 마음껏 골라.', tag: '배려심 깊은' },
        { text: '그럼 저녁거리도 같이 보자.', tag: '꼼꼼한' },
      ],
    },
    gain: { intimacy: 2, trust: 1, conflict: 0 },
  },
  {
    id: 'place_library',
    label: '무슨 책 볼래?',
    icon: '📚',
    placeId: 'library',
    playerLine: {
      friend: '도서관 오니까 마음이 차분해진다. 무슨 책 볼래?',
      lover: '조용한 도서관에서 너랑 이렇게 있는 것도 설레네. 무슨 책 볼래? ♥',
      spouse: '오랜만에 도서관이네. 어떤 책이 끌려?',
    },
    replies: {
      friend: [
        { text: '나는 만화책 코너부터 볼래 ㅋㅋ', tag: '유머러스한' },
        { text: '요즘 재밌는 소설 찾고 있었어. 같이 골라 주라.', tag: '호기심 많은' },
        { text: '쉿, 조용히 해야 해서 말로만 웃는다 ㅋㅋ', tag: '내향적' },
      ],
      lover: [
        { text: '나 네 옆에서 조용히 너 보는 것도 좋은데 ㅎㅎ ♥', tag: '다정한' },
        { text: '시집 하나 골라서 너한테 읽어 주고 싶다 ♥', tag: '감수성 풍부' },
        { text: '같은 책 하나 골라서 번갈아 읽자!', tag: '책임감 강한' },
      ],
      spouse: [
        { text: '요리책이나 인테리어 책 보고 싶다. 같이 보자.', tag: '꼼꼼한' },
        { text: '여기 앉아서 독서하는 것도 꽤 낭만적인데?', tag: '유머러스한' },
        { text: '조용하니까 오랜만에 마음이 편하다.', tag: '차분한' },
      ],
    },
    gain: { intimacy: 2, trust: 2, conflict: 0 },
  },
  {
    id: 'place_home',
    label: '우리 집에서 뭐 할까?',
    icon: '🏠',
    placeId: 'home',
    playerLine: {
      friend: '우리 집이라 편하다! 뭐 하면서 놀까?',
      lover: '우리 집에서 둘이 있으니 설레네… 뭐 할까? ♥',
      spouse: '집이 제일 편하지? 오늘은 뭐 하면서 보낼까?',
    },
    replies: {
      friend: [
        { text: '게임 하자! 내가 진 거 아니야 ㅋㅋ', tag: '활발한' },
        { text: '냉장고에 뭐 있어? 간식 만들자!', tag: '호기심 많은' },
        { text: '그냥 누워서 얘기하는 것도 좋지 ㅋㅋ', tag: '낙천적' },
      ],
      lover: [
        { text: '네가 옆에 있으면 그냥 집에 있어도 데이트야 ♥', tag: '다정한' },
        { text: '영화 보면서 같이 뒹굴뒹굴 하고 싶다 ♥', tag: '감수성 풍부' },
        { text: '너 손 잡고 앉아 있는 것만으로도 행복하다…', tag: '낙천적' },
      ],
      spouse: [
        { text: '우리 오랜만에 같이 요리해 볼까?', tag: '배려심 깊은' },
        { text: '소파에 앉아서 이런저런 이야기나 하자.', tag: '차분한' },
        { text: '집이 최고지. 오늘은 푹 쉬자.', tag: '낙천적' },
      ],
    },
    gain: { intimacy: 3, trust: 1, conflict: 0 },
  },
  {
    id: 'place_studio',
    label: '뭐 만들어 볼까?',
    icon: '🎨',
    placeId: 'studio',
    playerLine: {
      friend: '여기 스튜디오 신기하다! 우리 뭐 만들어 볼까?',
      lover: '너랑 같이 그림 그리니까 왠지 설레네… 뭐 그려 볼까? ♥',
      spouse: '여기 구경하는 것만으로도 재밌다. 뭐 만들어 볼까?',
    },
    replies: {
      friend: [
        { text: '우리 서로 얼굴 그려서 바꿔 보자! ㅋㅋ', tag: '유머러스한' },
        { text: '나 요즘 낙서에 빠졌어. 같이 해 보자!', tag: '호기심 많은' },
        { text: '멋진 거 만들면 사진 찍어서 자랑하자 ㅋㅋ', tag: '외향적' },
      ],
      lover: [
        { text: '우리 둘 다 그려서 나란히 붙여 놓자 ♥', tag: '다정한' },
        { text: '네가 그리는 거 옆에서 구경하고 싶다 ♥', tag: '감수성 풍부' },
        { text: '나 그림 못 그려도 너랑 같이하니까 재밌다 ㅎㅎ', tag: '낙천적' },
      ],
      spouse: [
        { text: '우리 집에 걸어 둘 그림 하나 만들자.', tag: '꼼꼼한' },
        { text: '식탁 그림 그려 볼까? 소소한 게 좋다.', tag: '차분한' },
        { text: '오랜만에 손으로 뭔가 만들니 기분 좋네.', tag: '낙천적' },
      ],
    },
    gain: { intimacy: 2, trust: 1, conflict: 0 },
  },

  /* ---------- 관계·일상 주제 ---------- */
  {
    id: 'daily',
    label: '오늘 하루 어땠어?',
    icon: '🌤️',
    playerLine: {
      friend: '오늘 하루 어땠어? 별일 없었지?',
      lover: '오늘 하루 어땠어? 보고 싶었는데 이야기 들려줘 ♥',
      spouse: '여보, 오늘 하루 어땠어?',
    },
    replies: {
      friend: [
        { text: '그럭저럭? 너 만나러 오는 길이 제일 즐거웠다 ㅋㅋ', tag: '낙천적' },
        { text: '나 오늘 진짜 별일 없었어. 그래서 더 좋아!', tag: '유머러스한' },
        { text: '수업은 좀 졸렸는데 지금은 완전 좋아!', tag: '활발한' },
      ],
      lover: [
        { text: '하루 종일 네 생각났어… 이제 만났으니 완벽해 ♥', tag: '다정한' },
        { text: '힘든 일 있었는데 너 보니까 다 잊어버렸다 ♥', tag: '감수성 풍부' },
        { text: '음… 네가 궁금한 거 하나 있는데, 너는 오늘 어땠어? ♥', tag: '호기심 많은' },
      ],
      spouse: [
        { text: '평범했지만 너랑 이렇게 있으니 충분해.', tag: '차분한' },
        { text: '오늘 집안일 좀 했어. 네 얼굴 보니 피로가 풀린다.', tag: '배려심 깊은' },
        { text: '오늘은 오랜만에 여유로운 하루였어.', tag: '낙천적' },
      ],
    },
    gain: { intimacy: 2, trust: 1, conflict: 0 },
  },
  {
    id: 'recent',
    label: '요즘 어떻게 지내?',
    icon: '🗓️',
    playerLine: {
      friend: '요즘 어떻게 지내? 뭐 재밌는 일 있어?',
      lover: '요즘 어떻게 지내? 나는 계속 네 생각만 했어 ♥',
      spouse: '요즘 요즘 지내기 어때? 힘든 거 있으면 말해.',
    },
    replies: {
      friend: [
        { text: '나 요즘 게임에 푹 빠졌어 ㅋㅋ 나중에 같이 하자!', tag: '호기심 많은' },
        { text: '그냥저냥 지내지! 너는?', tag: '내향적' },
        { text: '요즘 좋은 일 많아. 너를 만난 것도 그중 하나!', tag: '낙천적' },
      ],
      lover: [
        { text: '네가 보고 싶어서 요즘 매일이 설레는 거 있지 ♥', tag: '감수성 풍부' },
        { text: '바빴는데 너한테 연락 올 때 제일 행복했어 ♥', tag: '다정한' },
        { text: '나 요즘 네가 좋아하는 거 배우고 있어! 깜짝 놀랄걸? ㅎㅎ', tag: '호기심 많은' },
      ],
      spouse: [
        { text: '우리 잘 지내지 ㅎㅎ 곁에 있어서 든든해.', tag: '다정한' },
        { text: '요즘 일이 좀 바빴는데 오늘은 쉬는 날이야.', tag: '책임감 강한' },
        { text: '쉬는 날에는 역시 너랑 있으면 충전된다.', tag: '낙천적' },
      ],
    },
    gain: { intimacy: 2, trust: 1, conflict: 0 },
  },
  {
    id: 'next_plan',
    label: '다음에 뭐 하고 놀까?',
    icon: '💡',
    playerLine: {
      friend: '다음에 또 놀면 뭐 할까? 좋은 거 생각났어?',
      lover: '다음 데이트는 어디 가고 싶어? 너랑 가고 싶은 곳 많아 ♥',
      spouse: '다음 휴일에는 뭐 할까?',
    },
    replies: {
      friend: [
        { text: '다음엔 영화관 가자! 팝콘은 내가 쏜다 ㅋㅋ', tag: '활발한' },
        { text: '여기 말고 다른 공원도 가 보고 싶다!', tag: '호기심 많은' },
        { text: '너가 원하는 데 가자. 나는 다 좋아!', tag: '배려심 깊은' },
      ],
      lover: [
        { text: '다음엔 야경 보러 가고 싶어! 너랑이면 더 설레겠지 ♥', tag: '감수성 풍부' },
        { text: '집에서 같이 영화 보는 것도 좋고! 어디든 너랑! ♥', tag: '유머러스한' },
        { text: '다음에도 오늘처럼 꼭 비슷한 시간에 보자 ♥', tag: '다정한' },
      ],
      spouse: [
        { text: '다음엔 가족 나들이 다녀오자. 날씨 좋을 때.', tag: '책임감 강한' },
        { text: '맛있는 식당 예약해 둘게. 기대해.', tag: '꼼꼼한' },
        { text: '어디든 너랑 가면 즐거워.', tag: '다정한' },
      ],
    },
    gain: { intimacy: 2, trust: 1, conflict: 0 },
  },
  {
    id: 'compliment',
    label: '오늘 진짜 멋져 보여',
    icon: '✨',
    playerLine: {
      friend: '야 오늘 너 진짜 멋져 보인다! (닮았다는 말 아님 ㅋㅋ)',
      lover: '오늘 정말 예쁘고 멋져… 자꾸 보게 된다 ♥',
      spouse: '오늘도 정말 멋져. 오늘도 고마워.',
    },
    replies: {
      friend: [
        { text: '헐 갑자기 왜 ㅋㅋㅋ 고맙긴 한데 쑥스럽다!', tag: '내향적' },
        { text: '그치그치? 나도 이렇게 나왔어 ㅋㅋ', tag: '외향적' },
        { text: 'ㅋㅋㅋ 너도 오늘 꽤 괜찮은데? 고마워!', tag: '유머러스한' },
      ],
      lover: [
        { text: '너한테 그런 말 들으니까 얼굴 빨개진다… 나도 너가 제일 멋져 ♥', tag: '감수성 풍부' },
        { text: '헤헤 갑자기 그런 말 하면 더 좋아져 ♥', tag: '다정한' },
        { text: '고마워! 오늘 너를 위해 더 예쁘게 입고 나왔지 ♥', tag: '호기심 많은' },
      ],
      spouse: [
        { text: '고마워, 여보. 네가 그렇게 말해 주니 든든해.', tag: '다정한' },
        { text: 'ㅎㅎ 오늘도 서로 칭찬하며 살자.', tag: '낙천적' },
        { text: '네가 그렇게 말하면 내가 더 잘해 줘야겠네.', tag: '배려심 깊은' },
      ],
    },
    gain: { intimacy: 3, trust: 1, conflict: -1 },
  },
  {
    id: 'friend_banter',
    label: 'ㅋㅋㅋ 진짜 웃기다',
    icon: '😆',
    kinds: ['friend', 'sibling'],
    playerLine: {
      friend: 'ㅋㅋㅋ 네 말 진짜 웃기다. 배꼽 빠지겠어!',
      lover: 'ㅎㅎ 네가 웃는 얼굴 보니까 나도 행복해 ♥',
      spouse: 'ㅎㅎ 여보 유머는 나이가 들수록 좋아지네.',
    },
    replies: {
      friend: [
        { text: 'ㅋㅋㅋㅋ 또 웃기고 싶어졌어. 오늘 내가 예능 담당이다!', tag: '유머러스한' },
        { text: '그치? 나 웃긴 얘기 천재야 ㅋㅋ', tag: '외향적' },
        { text: 'ㅋㅋㅋ 네가 웃어 주니까 더 신난다!', tag: '활발한' },
      ],
      lover: [
        { text: '네 웃음소리 진짜 좋아 ♥', tag: '다정한' },
        { text: '나 너 앞에서는 자꾸 웃게 돼 ♥', tag: '낙천적' },
        { text: '다음에 더 재밌는 얘기 많이 해 줄게 ♥', tag: '유머러스한' },
      ],
      spouse: [
        { text: '그럼 자주 웃겨 줘야겠네.', tag: '유머러스한' },
        { text: '우리 함께 웃을 일이 많아서 좋다.', tag: '낙천적' },
        { text: '네 웃음소리 듣는 게 제일 좋아.', tag: '다정한' },
      ],
    },
    gain: { intimacy: 2, trust: 0, conflict: -1 },
  },
  {
    id: 'lover_miss',
    label: '보고 싶었어',
    icon: '💗',
    kinds: ['lover', 'spouse'],
    playerLine: {
      friend: '오랜만에 보니까 좋다!',
      lover: '나 오늘 계속 네 생각났어. 보고 싶었어 ♥',
      spouse: '오늘 하루도 네 얼굴 보는 게 제일 좋네. 보고 싶었어.',
    },
    replies: {
      friend: [
        { text: 'ㅋㅋ 나도! 다음이라도 빨리 보자!', tag: '활발한' },
        { text: '나도 였어. 괜히 웃겨.', tag: '내향적' },
        { text: '그럼 자주 보지 뭐 ㅋㅋ', tag: '낙천적' },
      ],
      lover: [
        { text: '나도야… 하루가 너무 길게 느껴졌어 ♥', tag: '감수성 풍부' },
        { text: '나도 너 보고 싶어서 아무것도 손에 안 잡히더라 ♥', tag: '다정한' },
        { text: '지금 이렇게 보니까 얼굴 보고 싶어서 견딜 수 없었던 게 사르르 풀린다…', tag: '조용한' },
      ],
      spouse: [
        { text: '나도, 여보. 항상 곁에 있어 줘서 고마워.', tag: '다정한' },
        { text: '오늘 하루 종일 네 생각 했어.', tag: '배려심 깊은' },
        { text: '그 말만 들어도 힘이 난다.', tag: '차분한' },
      ],
    },
    gain: { intimacy: 4, trust: 1, conflict: -1 },
  },
  {
    id: 'lover_future',
    label: '앞으로도 함께하자',
    icon: '💞',
    kinds: ['lover', 'spouse'],
    playerLine: {
      friend: '우리 우정 평생 가는 거 알지?',
      lover: '우리 앞으로도 이렇게 계속 함께하자. 약속해 ♥',
      spouse: '앞으로도 서로 의지하며 오래오래 함께하자.',
    },
    replies: {
      friend: [
        { text: '당연하지! 우리 우정은 평생이다 ㅋㅋ', tag: '낙천적' },
        { text: '그럼! 옛날까지 친구 하자, 우리.', tag: '내향적' },
        { text: '완전 동의! 평생 단짝 ㅋㅋ', tag: '활발한' },
      ],
      lover: [
        { text: '나도 약속할게. 어떤 일이 있어도 네 옆에 있을게 ♥', tag: '책임감 강한' },
        { text: '나도 그럴게. 너랑이라면 무서운 게 없어 ♥', tag: '다정한' },
        { text: '이 순간을 평생 기억하고 싶다… 사랑해 ♥', tag: '감수성 풍부' },
      ],
      spouse: [
        { text: '그래, 여보. 평생 곁에 있자.', tag: '다정한' },
        { text: '좋은 날도 힘든 날도 둘이니까 괜찮아.', tag: '배려심 깊은' },
        { text: '우리가 만든 가정을 꼭 지켜 나가자.', tag: '책임감 강한' },
      ],
    },
    gain: { intimacy: 4, trust: 2, conflict: -1 },
  },
  {
    id: 'make_up',
    label: '아까는 미안했어',
    icon: '🕊️',
    needsConflict: true,
    playerLine: {
      friend: '아까는 내가 좀 심하게 말했어. 미안해.',
      lover: '아까는 내가 너한테 서운하게 굴었어. 미안해 ♥',
      spouse: '아까는 내가 짜증냈어. 미안해.',
    },
    replies: {
      friend: [
        { text: '괜찮아, 나도 좀 예민했어. 서로 잊어버리자!', tag: '낙천적' },
        { text: '알겠어… 나도 말이 세게 나갔어. 미안해.', tag: '다정한' },
        { text: '왜 그런 말 했는지 이야기해 줘. 난 그 게 더 좋아.', tag: '배려심 깊은' },
      ],
      lover: [
        { text: '나도 미안해… 네가 먼저 말해 줘서 다행이야 ♥', tag: '다정한' },
        { text: '괜찮아. 우리 사이엔 이런 일도 있고 더 깊어지는 거지 ♥', tag: '낙천적' },
        { text: '그 말 듣고 마음이 풀렸어. 이제 손잡자 ♥', tag: '감수성 풍부' },
      ],
      spouse: [
        { text: '괜찮아, 여보. 서로 힘들었으니까. 잘 이야기해 줘서 고마워.', tag: '배려심 깊은' },
        { text: '나도 미안했어. 다음엔 차분히 이야기하자.', tag: '차분한' },
        { text: '고마워. 우리 부부니까 다 풀고 가자.', tag: '책임감 강한' },
      ],
    },
    gain: { intimacy: 3, trust: 2, conflict: -12 },
  },
];

/* ------------------------------------------------------------------ */
/* 함께할 활동                                                          */
/* ------------------------------------------------------------------ */

export interface HangoutActivityDef {
  id: string;
  label: string;
  icon: string;
  minutes: number;
  cost?: number;
  description: string;
  places: PlaceType[] | 'all';
  /** 특정 관계 전용 (없으면 누구와나 가능) */
  kinds?: NpcKind[];
  gain: { intimacy: number; trust: number; conflict: number };
  playerLines: Record<RelationGroup, string>;
  npcLines: Record<RelationGroup, string[]>;
}

export const HANGOUT_ACTIVITIES: HangoutActivityDef[] = [
  /* ---------- 공원 ---------- */
  {
    id: 'park_walk',
    label: '산책하기',
    icon: '🚶',
    minutes: 30,
    description: '바람을 맞으며 천천히 걷는다',
    places: ['park'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '우리 여기 한 바퀴 산책하자!',
      lover: '손잡고 천천히 걸을래? ♥',
      spouse: '여보, 가볍게 한 바퀴 걸어 볼까?',
    },
    npcLines: {
      friend: ['좋지! 걸으니까 기분 상쾌하다 ㅋㅋ', 'ㅇㅋ 어디까지 걸어 갈까?', '산책이 최고야!'],
      lover: ['응, 너랑 걸으면 길이 짧게 느껴져 ♥', '발 맞춰 걷는 것도 우리 이제 잘 맞네 ♥', '바람도 좋고 너도 좋고 완벽하다…'],
      spouse: ['그래, 다리 가볍게 풀리고 좋다.', '오랜만에 걷다 나니까 기분이 확실히 달라.', '옆에 있어 주니 든든해.'],
    },
  },
  {
    id: 'park_bench',
    label: '벤치에서 수다 떨기',
    icon: '🪑',
    minutes: 45,
    description: '벤치에 나란히 앉아 이런저런 이야기',
    places: ['park'],
    gain: { intimacy: 4, trust: 2, conflict: -1 },
    playerLines: {
      friend: '벤치에 앉아서 수다 떨자!',
      lover: '벤치에 나란히 앉아 이야기 나누자 ♥',
      spouse: '저 벤치에 앉아서 한참 이야기하자.',
    },
    npcLines: {
      friend: ['ㅇㅋ! 나 오늘 너한테 할 얘기 쌓였어 ㅋㅋ', '좋아, 앉자!', '벤치 수다가 제일 꿀이다'],
      lover: ['응… 네 어깨에 살짝 기대도 돼? ♥', '좋아! 이런 조용한 순간이 제일 좋다 ♥', '이야기하다 보면 시간 가는 줄 모르겠어.'],
      spouse: ['그러자. 앉아서 천천히 이야기하자.', '이런 시간이 참 소중해.', '벤치에 앉으니 생각나는 옛날이야기가 많네.'],
    },
  },
  {
    id: 'park_snack',
    label: '편의점 간식 먹기',
    icon: '🍿',
    minutes: 30,
    cost: 3_000,
    description: '편의점에서 간식을 사서 나눠 먹는다 (3천 원)',
    places: ['park'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '편의점에서 간식 사 오자! 내가 고를게.',
      lover: '편의점에서 간식 사서 나눠 먹자! 뭐가 좋아? ♥',
      spouse: '편의점 들러서 먹을 거 사 갈까?',
    },
    npcLines: {
      friend: ['오 좋아! 나 저 과자 좋아하는데 ㅋㅋ', 'ㅋㅋㅋ 간식 못 참지!', '역시 간식이 최고야!'],
      lover: ['하나 골라서 나눠 먹자 ♥ 네가 고른 거면 다 맛있어 ♥', '헤헤, 학교 끝나고 먹던 거 같아서 설렌다 ♥', '입가에 뭐 묻었어! 내가 닦아 줄게 ♥'],
      spouse: ['좋아. 아이들 거는 다음에 사 주고 우리만 먹자 ㅎㅎ', '그래, 맛있는 거 골라.', '뭐가 땡기는데? 내가 사 줄게.'],
    },
  },
  {
    id: 'park_photo',
    label: '사진 찍기',
    icon: '📸',
    minutes: 15,
    description: '공원 풍경과 함께 기념사진을 남긴다',
    places: ['park'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '여기 배경 좋다! 사진 찍자!',
      lover: '오늘 예쁘니까 사진 같이 찍자! ♥',
      spouse: '여기 좋네. 우리 사진 한 장 남기자.',
    },
    npcLines: {
      friend: ['ㅇㅋㅋ 나 잘 나오게 찍어 줘라!', '좋아! 찍고 나서 보여 줘.', 'ㅋㅋㅋ 이상한 표정으로 찍자!'],
      lover: ['응! 나 먼저 찍어 줄게! 너가 제일 잘 나와야 해 ♥', '이런 사진 남기면 나중에 보면서 좋아할 거야 ♥', '같이 붙어서 찍자! ♥'],
      spouse: ['그래, 오랜만에 사진 찍네. 잘 나와야 할 텐데 ㅎㅎ', '좋아. 이 사진 액자에 넣어 둘까?', '네가 찍어 주면 잘 나올 거야.'],
    },
  },

  /* ---------- 카페 ---------- */
  {
    id: 'cafe_talk',
    label: '커피 마시며 수다',
    icon: '☕',
    minutes: 60,
    cost: 6_000,
    description: '음료를 주문해 앉아서 도란도란 (6천 원)',
    places: ['cafe'],
    gain: { intimacy: 4, trust: 2, conflict: -1 },
    playerLines: {
      friend: '음료 시키고 수다 떨자! 뭐 마실래?',
      lover: '커피 마시면서 이야기 많이 하자 ♥ 뭐 마실래?',
      spouse: '따뜻한 거 한 잔씩 시키고 이야기하자.',
    },
    npcLines: {
      friend: ['아메리카노! 근데 네 거 한 입도 먹어야지 ㅋㅋ', '좋아! 앉아서 얘기하자.', '음료 들고 수다 떠는 거 최고지 ㅋㅋ'],
      lover: ['우리 딸기 라떼 같은 거 시켜서 나눠 마실까? ♥', '네가 주문해 줘. 아무거나 좋아 ♥', '이렇게 마주 앉으니까 괜히 웃음 나온다 ♥'],
      spouse: ['나는 커피, 너는 차 마셔도 돼.', '앉아서 한참 이야기해 보자.', '둘만의 시간이 생겨서 좋네.'],
    },
  },
  {
    id: 'cafe_worry',
    label: '인생 고민 털어놓기',
    icon: '💭',
    minutes: 45,
    description: '요즘 고민을 솔직하게 나눈다',
    places: ['cafe'],
    gain: { intimacy: 3, trust: 3, conflict: -2 },
    playerLines: {
      friend: '요즘 고민 있는데… 들어 줄 수 있어?',
      lover: '나 요즘 고민이 있어. 너한테만 털어놓고 싶어 ♥',
      spouse: '요즘 마음에 걸리는 게 있는데 같이 이야기해 줄래?',
    },
    npcLines: {
      friend: ['당연하지! 뭐든지 말해 봐. 내가 들어 줄게.', '얘기해 봐. 옆에 있어 줄게.', '고민 털어놓는 거지? 진지하게 들어 볼게.'],
      lover: ['무슨 일인데? 나는 네 편이야. 다 말해 줘 ♥', '혼자 끙끙 앓지 말고 나한테 말해 줘… 항상 네 편이야 ♥', '내가 들어 줄게. 안아 주고 싶다 ♥'],
      spouse: ['그래, 여보. 어떤 고민인지 말해 봐. 같이 생각하자.', '내가 모르는 게 있으면 도와줄게. 천천히 말해.', '힘들었겠다. 이제 나한테도 나눠 줘.'],
    },
  },
  {
    id: 'cafe_dessert',
    label: '디저트 나눠 먹기',
    icon: '🍰',
    minutes: 30,
    cost: 5_000,
    description: '케이크와 디저트를 하나 골라 나눠 먹는다 (5천 원)',
    places: ['cafe'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '디저트 하나 골라서 반씩 나눠 먹자!',
      lover: '디저트 하나 골라서 나눠 먹자! 네가 먼저 먹어 ♥',
      spouse: '디저트 하나 골라서 나눠 먹을까?',
    },
    npcLines: {
      friend: ['ㅇㅋ! 나는 초코 쪽!', 'ㅋㅋㅋ 하나에 스푼 두 개 주세요!', '좋아! 마지막 한 입은 가위바위보야.'],
      lover: ['응, 네가 먹여 줘! 아… 아니, 같이 먹자 ♥', '입에 묻으면 안 되니까… 조심히 먹을게 ㅎㅎ ♥', '너가 한 입 먹는 거 보는 게 더 달다 ♥'],
      spouse: ['좋아. 오랜만에 단거 먹으니 기분 좋네.', '반씩 나눠 먹지. 내 쪽 조금 더 줘도 돼 ㅎㅎ', '커피랑 딱 어울린다.'],
    },
  },

  /* ---------- 마트·상가 ---------- */
  {
    id: 'market_browse',
    label: '상가 구경하기',
    icon: '🛍️',
    minutes: 30,
    description: '가게들을 하나씩 구경하며 둘러본다',
    places: ['market'],
    gain: { intimacy: 2, trust: 1, conflict: -1 },
    playerLines: {
      friend: '여기저기 구경하자! 뭐 재밌는 거 있나 보자.',
      lover: '손 잡고 여기저기 구경하자 ♥',
      spouse: '천천히 둘러보자. 살 게 있으면 사고.',
    },
    npcLines: {
      friend: ['좋아! 저 가게 신기하다 ㅋㅋ', '오 저기 뭐지? 가 보자!', '구경만 해도 재밌다 ㅋㅋ'],
      lover: ['응! 네 옆에 있으니 구경하는 것만으로도 설레 ♥', '이거 어때? 너한테 어울릴 것 같아 ♥', '저기 귀여운 가게 많다! 하나씩 다 가 보자 ♥'],
      spouse: ['그래, 필요한 거 있으면 말해.', '이런 구경이 은근 스트레스 해소가 된단다.', '천천히 보자. 서두를 거 없지.'],
    },
  },
  {
    id: 'market_snack',
    label: '길거리 간식 먹기',
    icon: '🌭',
    minutes: 30,
    cost: 4_000,
    description: '상가 간식을 사서 먹으며 걷는다 (4천 원)',
    places: ['market'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '저기 간식 파는 데 있다! 먹으면서 걷자.',
      lover: '맛있어 보인다! 하나 사서 나눠 먹자 ♥',
      spouse: '뭐가 땡기는데? 하나 사서 먹자.',
    },
    npcLines: {
      friend: ['오 나 저거! 같이 사자 ㅋㅋ', '먹으면서 걸으니 꿀맛이다!', '역시 간식이 행복이야 ㅋㅋ'],
      lover: ['응! 네가 한 입 먹여 줘 ♥', '뜨거우니까 조심해! 내가 불어 줄게 ♥', '네가 고른 거니까 무조건 맛있어 ♥'],
      spouse: ['그래. 우리도 간식 하나 정도는 먹어도 되지.', '맛있다. 오랜만에 시장 데이트 같네.', '적당히 먹자. 저녁도 있어야 하니까 ㅎㅎ'],
    },
  },
  {
    id: 'market_photo',
    label: '인생네컷 찍기',
    icon: '📷',
    minutes: 20,
    cost: 5_000,
    description: '네 컷 사진 부스에서 추억을 남긴다 (5천 원)',
    places: ['market'],
    gain: { intimacy: 4, trust: 1, conflict: -1 },
    playerLines: {
      friend: '저기 인생네컷 있다! 찍으러 가자!',
      lover: '인생네컷 찍으러 가자! 오늘의 우리를 남기고 싶어 ♥',
      spouse: '저기 사진 부스 있네. 한번 찍어 볼까?',
    },
    npcLines: {
      friend: ['ㅋㅋㅋ 좋아! 이상한 표정도 찍어야 한다?', 'ㅇㅋㅋ 포즈 뭐 할까!', '좋아! 찍고 나서 서로 한 장씩 나눠 갖자.'],
      lover: ['응! 얼굴이랑 볼을 맞대고 찍자 ♥', '다 찍고 나서 서로 한 장씩 나눠 가지자! ♥', '이 사진은 내 지갑에 평생 넣어 둘 거다 ♥'],
      spouse: ['좋아. 오랜만에 찍는 거니까 예쁘게 나와야 할 텐데.', '우리 둘 사진은 오랜만이네 ㅎㅎ', '찍어서 집 냉장고에 붙여 두자.'],
    },
  },

  /* ---------- 도서관 ---------- */
  {
    id: 'library_read',
    label: '같이 책 읽기',
    icon: '📖',
    minutes: 45,
    description: '각자 고른 책을 나란히 앉아 읽는다',
    places: ['library'],
    gain: { intimacy: 3, trust: 2, conflict: -1 },
    playerLines: {
      friend: '각자 책 고르고 나란히 앉아 읽자!',
      lover: '같은 자리에 앉아서 각자 책 읽어도 좋지 ♥',
      spouse: '조용히 각자? 아니면 같은 책 읽어 볼까?',
    },
    npcLines: {
      friend: ['좋아! 조용히 하라는 말은 못 하는 거 알지 ㅋㅋ', 'ㅇㅋ 재밌는 부분 나오면 몰래 공유하기다.', '좋아, 도서관 분위기 좋다.'],
      lover: ['응… 가끔 고개 들어서 서로 눈 맞추기 하자 ♥', '조용히 옆에 앉아 있는 것만으로도 설레 ♥', '같이 책 읽으면 진짜 데이트 같은데? ㅎㅎ'],
      spouse: ['같은 책은 서로 속도가 달라서… 각자 읽고 공유하자.', '조용한 시간도 우리에겐 필요하지.', '좋다. 마음이 차분해진다.'],
    },
  },
  {
    id: 'library_recommend',
    label: '책 추천해 주기',
    icon: '🔖',
    minutes: 30,
    description: '서로에게 어울리는 책을 골라 추천한다',
    places: ['library'],
    gain: { intimacy: 3, trust: 2, conflict: -1 },
    playerLines: {
      friend: '내가 너한테 어울리는 책 골라 줄게!',
      lover: '너한테 딱 어울릴 책 찾아 줬어. 같이 가 보자 ♥',
      spouse: '이 책 어때? 내가 보고 너 생각났어.',
    },
    npcLines: {
      friend: ['오 진짜? 뭔데 ㅋㅋ 기대된다!', 'ㅋㅋ 나도 너 주려고 한 권 골라 뒀어!', '좋아! 그럼 나도 추천해 줄게.'],
      lover: ['너가 나를 얼마나 알아 보는지 궁금하다… ♥', '헤헤, 너가 골라 준 거면 무조건 좋아 ♥', '나도 오늘부터 너가 좋아하는 거 하나씩 배워 볼게 ♥'],
      spouse: ['그래, 뭐지? 궁금하네.', '네가 나를 생각하며 고른 거라니 기쁘다.', '좋아. 나도 네 별로인 책 하나 추천해 줄게 ㅎㅎ'],
    },
  },
  {
    id: 'library_study',
    label: '같이 공부하기',
    icon: '✏️',
    minutes: 60,
    description: '서로 모르는 걸 알려 주며 함께 공부한다',
    places: ['library'],
    gain: { intimacy: 3, trust: 3, conflict: -1 },
    playerLines: {
      friend: '시험도 있으니까 같이 공부하자! 모르는 거 알려 줄게.',
      lover: '같이 공부하면 집중 잘 될 것 같아 ♥ 서로 가르쳐 주자.',
      spouse: '이왕 온 김에 공부나 책 좀 같이 봐?',
    },
    npcLines: {
      friend: ['ㅇㅋ 그럼 모르는 거 내가 다 알려 줄게 ㅋㅋ', '좋아! 조용히 집중해 보자.', '같이 하면 재밌을 것 같아!'],
      lover: ['응! 나도 잘하는 거 있으면 알려 줄게 ♥', '같이 공부하면 시간 가는 줄 모르겠다… ♥', '집중 안 되면 큰일인데 ㅎㅎ 서로 감시하자 ♥'],
      spouse: ['그러지. 배움은 언제나 좋아.', '오랜만에 머리 쓰니 좋네.', '조용히 집중하다 보면 마음도 가다듬어져.'],
    },
  },

  /* ---------- 우리 집 ---------- */
  {
    id: 'home_movie',
    label: '영화 보기',
    icon: '🎬',
    minutes: 90,
    description: '소파에 앉아 영화 한 편을 본다',
    places: ['home'],
    gain: { intimacy: 4, trust: 1, conflict: -1 },
    playerLines: {
      friend: '영화 한 편 보자! 뭐 볼까?',
      lover: '소파에 붙어서 영화 보자… 뭐 보고 싶어? ♥',
      spouse: '오랜만에 영화 한 편 같이 볼까?',
    },
    npcLines: {
      friend: ['오 좋아! 액션 영화 보자 ㅋㅋ', 'ㅇㅋ! 팝콘은 있어?', '좋아, 나 화면 안 가리고 볼게 ㅋㅋ'],
      lover: ['무서운 거 보자… 무서우면 네가 잡아 줘야 해 ♥', '네가 보고 싶은 거 다 좋아 ♥', '담요 가져와서 같이 덮고 보자 ♥'],
      spouse: ['그래. 오랜만에 영화 보면서 쉬자.', '아무거나 좋아. 채널은 네가.', '이런 게 소소한 행복이지.'],
    },
  },
  {
    id: 'home_cook',
    label: '같이 요리하기',
    icon: '🍳',
    minutes: 60,
    cost: 8_000,
    description: '간단한 재료로 둘이 함께 만든다 (8천 원)',
    places: ['home'],
    gain: { intimacy: 4, trust: 2, conflict: -1 },
    playerLines: {
      friend: '우리 냉장고 재료로 뭐 만들어 먹자!',
      lover: '같이 요리하자! 내가 도와 줄게 ♥ 뭐 만들까?',
      spouse: '재료 사 온 김에 같이 만들어 먹자.',
    },
    npcLines: {
      friend: ['ㅇㅋㅋ 나 칼 잘 못 쓰는데 조심해서 쓰자!', '좋아! 나는 설거지 담당할게 ㅋㅋ', '우리 요리 실력 어디까지 가나 보자 ㅋㅋ'],
      lover: ['네가 요리하는 모습 멋있을 것 같아… ♥', '응! 나는 옆에서 간 볼게. 거 아니고 진짜 간 봐야 해 ♥', '우리 만든 거 같이 먹으면 더 맛있겠지 ♥'],
      spouse: ['그래. 내가 재료 손질할 테니 너가 불 보라.', '오랜만에 같이 부엌에 서니 좋네.', '맛은 둘째치고 함께하는 게 의미 있지.'],
    },
  },
  {
    id: 'home_talk',
    label: '소파에서 수다 떨기',
    icon: '🛋️',
    minutes: 45,
    description: '편하게 기대어 이런저런 이야기를 나눈다',
    places: ['home'],
    gain: { intimacy: 4, trust: 2, conflict: -1 },
    playerLines: {
      friend: '소파에 눕고 수다 떨자!',
      lover: '소파에 기대서 조용히 이야기하자 ♥',
      spouse: '앉아서 차 한잔하면서 이야기하자.',
    },
    npcLines: {
      friend: ['ㅇㅋㅋ 나 베개 가져올게!', '좋아! 오늘은 무슨 얘기 할까?', '아 이게 진짜 휴식이지.'],
      lover: ['응, 내 어깨 빌려 줘… 잠들면 안 되는데 ♥', '이렇게 나란히 있으니 마음이 다 녹는다 ♥', '아무 말 없어도 좋으니까 이대로 있고 싶다…'],
      spouse: ['그러자. 따뜻한 차 한 잔씩 타 오자.', '이런 조용한 시간이 참 좋다.', '너랑 나눈 이야기 중에 기억나는 게 있으면 말해 줘.'],
    },
  },

  /* ---------- 스튜디오 ---------- */
  {
    id: 'studio_draw',
    label: '같이 그림 그리기',
    icon: '🎨',
    minutes: 60,
    description: '서로의 얼굴이나 좋아하는 것을 그린다',
    places: ['studio'],
    gain: { intimacy: 4, trust: 1, conflict: -1 },
    playerLines: {
      friend: '우리 서로 얼굴 그려서 보여 주자!',
      lover: '서로 얼굴 그려 주자! 네 얼굴은 자신 있는데… ♥',
      spouse: '서로 초상화 그려 보는 거 어때?',
    },
    npcLines: {
      friend: ['ㅋㅋㅋ 좋아! 진지하게 그려야 한다?', 'ㅇㅋ! 내가 더 잘 그리면 상 받는 거다', '좋아! 웃긴 거 나와도 서운해 말기!'],
      lover: ['응! 너는 내가 제일 잘 어울리는 색으로 칠해 줄게 ♥', '네가 그린 내 얼굴 기대된다… 꼭 간직할게 ♥', '그리다가 자꾸 네 얼굴만 보게 되네 ♥'],
      spouse: ['좋아. 오랜만에 붓 잡으니 설레네.', '내가 그린 거 잘 나와야 할 텐데 ㅎㅎ', '우리 집 벽에 나란히 걸어 놓자.'],
    },
  },
  {
    id: 'studio_gallery',
    label: '작품 구경하기',
    icon: '🖼️',
    minutes: 30,
    description: '스튜디오의 그림과 작품들을 둘러본다',
    places: ['studio'],
    gain: { intimacy: 2, trust: 1, conflict: -1 },
    playerLines: {
      friend: '여기 작품들 구경하자! 진짜 멋있다.',
      lover: '저 그림들 예쁘다… 같이 천천히 구경하자 ♥',
      spouse: '작품들 구경해 볼까? 하나같이 개성 있네.',
    },
    npcLines: {
      friend: ['오 진짜! 저 거 나도 집에 걸고 싶다.', '우와 이거 어떻게 그린 거지?', '구경하는 재미가 쏠쏠하다 ㅋㅋ'],
      lover: ['우리도 나중에 우리 집에 이런 거 하나 걸자 ♥', '저 그림 보니까 너 헤어스타일 떠오른다 ㅎㅎ ♥', '같이 보니까 감동이 두 배야 ♥'],
      spouse: ['그래. 이런 거 보면 마음이 풍요로워져.', '저 그림은 우리 거실에 어울리겠는데?', '예술은 역시 함께 봐야 제맛이지.'],
    },
  },
  {
    id: 'studio_music',
    label: '음악 틀어놓고 수다',
    icon: '🎧',
    minutes: 45,
    description: '스튜디오의 음악을 들으며 이야기한다',
    places: ['studio'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '음악 틀어놓고 수다 떨자! 뭐 듣고 싶어?',
      lover: '음악 틀어놓고 둘이 이야기하자… 분위기 좋다 ♥',
      spouse: '좋은 음악 틀어놓고 이야기할까?',
    },
    npcLines: {
      friend: ['ㅇㅋㅋ 나 신나는 거 틀게!', '좋아! 이 노래 좋아하는데 ㅋㅋ', '음악 들으면서 얘기하니 꿀이다.'],
      lover: ['신청곡 받나요? 나는 네가 좋아하는 노래 듣고 싶어 ♥', '이 노래 나오면 네 생각나… ♥', '나도 모르게 어깨가 들썩여 ㅎㅎ ♥'],
      spouse: ['좋아. 옛날에 자주 듣던 노래 틀어 볼까?', '우리 노래 같다. 오랜만에 듣네.', '음악 덕분에 분위기가 더 좋다.'],
    },
  },

  /* ---------- 헬스장 ---------- */
  {
    id: 'gym_workout',
    label: '같이 운동하기',
    icon: '🏋️',
    minutes: 60,
    description: '나란히 기구를 쓰며 땀 흘린다',
    places: ['gym'],
    gain: { intimacy: 3, trust: 2, conflict: -1 },
    playerLines: {
      friend: '같이 한 세트씩 돌려 가면서 운동하자!',
      lover: '같이 운동하니까 더 의욕 난다 ♥',
      spouse: '여보, 오늘은 같이 땀 좀 흘려 볼까?',
    },
    npcLines: {
      friend: ['ㅇㅋ! 나 먼저 러닝머신 뛸게!', '좋아, 무리하지 말고 같이 하자 ㅋㅋ', '운동 끝나고 단백질 먹어야 한다?'],
      lover: ['응! 옆에서 자세 봐 줄게 ♥', '나 지치면 네가 손 잡아 주는 거야 ♥', '땀 흘리니 더 건강해 보여 ♥'],
      spouse: ['그래, 천천히 오래 하자.', '오랜만에 같이 운동하니 좋네.', '무리하지 말고 내가 옆에서 챙겨 줄게.'],
    },
  },
  {
    id: 'gym_stretch',
    label: '같이 스트레칭하기',
    icon: '🧘',
    minutes: 20,
    description: '체조 매트 위에서 가볍게 몸을 풀어요',
    places: ['gym'],
    gain: { intimacy: 3, trust: 1, conflict: -2 },
    playerLines: {
      friend: '운동 전에 같이 스트레칭부터 하자!',
      lover: '나 스트레칭 좀 도와줄래? ♥',
      spouse: '몸 풀기부터 천천히 같이 하자.',
    },
    npcLines: {
      friend: ['좋아! 내가 잘 가르쳐 줄게 ㅋㅋ', 'ㅇㅋ 천천히 늘려 보자~', '아 아… 여기까지가 한계야!'],
      lover: ['응, 손 잡아 줄게 ♥ 조금만 더!', '네가 도와주니까 훨씬 편하다 ♥', '이렇게 가까이 있으니 운동이 안 되네 ♥'],
      spouse: ['그래, 천천히. 무리하지 말고.', '같이 하니까 금방 풀린다.', '옆에서 봐 줄게, 조심히 해.'],
    },
  },
  {
    id: 'gym_smoothie',
    label: '헬스장 단백질 음료 마시기',
    icon: '🥤',
    minutes: 20,
    cost: 5_000,
    description: '운동 후 시원한 단백질 음료를 나눠 마신다 (5천 원)',
    places: ['gym'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '운동 끝났으니 단백질 음료 하나 마시자!',
      lover: '운동한 뒤에 마시는 거 한 잔 어때? ♥',
      spouse: '운동 끝나면 시원한 거 한 잔 마실까?',
    },
    npcLines: {
      friend: ['오 좋아! 초코 맛으로!', 'ㅇㅋ 내가 살게 ㅋㅋ', '역시 운동 후에는 이 맛이지!'],
      lover: ['응, 네가 고른 거 빨대 같이 꽂아 마시자 ♥', '운동 후 한 잔이 제일 달다 ♥', '네 거 한 모금 줘! ♥'],
      spouse: ['그래, 한 잔씩 나누자.', '오늘 운동 잘했으니 맛있게 마셔.', '다음엔 집에서도 만들어 먹자.'],
    },
  },

  /* ---------- 학교 ---------- */
  {
    id: 'school_walk',
    label: '학교 운동장 산책하기',
    icon: '🏫',
    minutes: 30,
    description: '운동장을 한 바퀴 걸으며 이야기해요',
    places: ['school'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '학교 운동장 한 바퀴 돌면서 이야기하자!',
      lover: '운동장 걷기 좋지? 같이 걸을래? ♥',
      spouse: '학교가 이런 느낌이었지. 같이 걸어 볼까?',
    },
    npcLines: {
      friend: ['ㅇㅋ! 한 바퀴 돌고 매점 가자 ㅋㅋ', '좋아, 학교 오니까 옛날 생각난다', '걸으면서 하는 수다가 제일 좋다!'],
      lover: ['응, 손 잡고 걸으면 더 좋겠다 ♥', '운동장 보니까 우리 교실 생각난다 ♥', '너랑 걸으니꿈같은 기분 ♥'],
      spouse: ['그래, 천천히 걸어 보자.', '학교 냄새가 새롭네.', '이런 시간이 참 좋다.'],
    },
  },
  {
    id: 'school_read',
    label: '교실에서 같이 공부하기',
    icon: '📖',
    minutes: 45,
    description: '빈 교실에 마주 앉아 책을 펼쳐요',
    places: ['school'],
    gain: { intimacy: 2, trust: 3, conflict: -1 },
    playerLines: {
      friend: '빈 교실 앉아서 같이 공부하자!',
      lover: '같이 이거 풀어 보자… 모르면 알려 줄게 ♥',
      spouse: '앉아서 책 한 권 같이 보자.',
    },
    npcLines: {
      friend: ['ㅇㅋ 모르는 거 있으면 물어봐 ㅋㅋ', '좋아! 먼저 끝나는 사람이 간식 사기!', '같이 하니까 집중 잘 된다'],
      lover: ['응, 내가 한 줄씩 읽어 줄까? ♥', '모르는 거 알려 주면 큰일 등의 수첩에 적어 둘게 ♥', '같이 공부하니 시간 가는 줄 모르겠다 ♥'],
      spouse: ['그래, 조용히 같이 보자.', '이런 시간도 오랜만이네.', '네가 옆에 있으니 마음이 차분하다.'],
    },
  },
  {
    id: 'school_snack',
    label: '매점에서 간식 사 먹기',
    icon: '🍡',
    minutes: 15,
    cost: 3_000,
    description: '매점에서 간식을 골라 나누어 먹는다 (3천 원)',
    places: ['school'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '매점 가서 간식 사 먹자! 뭐가 좋아?',
      lover: '매점 간식 하나 사서 반씩 나누어 먹자 ♥',
      spouse: '매점 한 번 들를까? 먹을 거 사 가자.',
    },
    npcLines: {
      friend: ['오 좋아! 나는 이거!', 'ㅋㅋㅋ 매점 간식은 못 참지!', '하나씩 사서 바꿔 먹자!'],
      lover: ['응! 네가 고른 거 나도 한 입 먹을래 ♥', '같이 먹으면 뭐든 맛있어 ♥', '손에 묻은 거 닦아 줄게 ♥'],
      spouse: ['그래, 후식으로 하나 사자.', '오랜만에 매점 가 보네 ㅎㅎ', '네 먹고 싶은 거 고르고.'],
    },
  },

  /* ---------- 주민센터·문화센터 ---------- */
  {
    id: 'community_class',
    label: '문화센터 체험 교실',
    icon: '🎨',
    minutes: 60,
    description: '원데이 체험 수업을 함께 들어요',
    places: ['community'],
    gain: { intimacy: 4, trust: 2, conflict: -1 },
    playerLines: {
      friend: '문화센터에 원데이 체험 교실 있대! 같이 들을래?',
      lover: '문화센터 체험 수업 같이 들어 보자 ♥ 커플 수업이라더라',
      spouse: '여보, 문화센터에서 같이 뭐 배워 볼까?',
    },
    npcLines: {
      friend: ['오 재밌겠다! 뭐 만드는 건데? ㅋㅋ', '좋아, 손재주 발휘해 보자!', 'ㅇㅋ! 체험 수업은 한 번쯤 들어 보고 싶었어'],
      lover: ['응! 옆자리 앉아서 도와줄게 ♥', '우리가 만든 거 집에 놓으면 딱 좋겠다 ♥', '같이 배우니까 더 설레 ♥'],
      spouse: ['그래, 뭐든 같이 배우면 좋지.', '오랜만에 둘이 뭔가 해 보네.', '잘 안 돼도 서로 웃자.'],
    },
  },
  {
    id: 'community_fair',
    label: '문화센터 행사 구경하기',
    icon: '🎪',
    minutes: 30,
    description: '주민센터에서 열린 행사 부스를 둘러본다',
    places: ['community'],
    gain: { intimacy: 3, trust: 1, conflict: -1 },
    playerLines: {
      friend: '주민센터에 행사 있대! 구경 가자 ㅋㅋ',
      lover: '여기 행사 재밌어 보여… 같이 구경하자 ♥',
      spouse: '여보, 행사 부스 구경하고 인사도 다니자.',
    },
    npcLines: {
      friend: ['좋아! 체험 부스 다 돌아 보자!', 'ㅋㅋㅋ 사은품 챙겨 가야지!', '오 여기 뭐 하는 곳이지?'],
      lover: ['응! 손 잡고 하나씩 둘러보자 ♥', '기념품 받으면 하나 줘야 해 ♥', '행사 구경하니 꿈같은 기분 ♥'],
      spouse: ['그래, 부스가 꽤 많네.', '우리 동네 이런 행사가 있는지 몰랐다.', '한 바퀴 돌고 나서 차 마시자.'],
    },
  },
  {
    id: 'community_volunteer',
    label: '같이 봉사활동 하기',
    icon: '🤝',
    minutes: 60,
    description: '주민센터 봉사활동에 함께 참여한다',
    places: ['community'],
    gain: { intimacy: 3, trust: 3, conflict: -2 },
    playerLines: {
      friend: '여기 봉사활동 신청할 수 있대! 같이 할래?',
      lover: '우리 같이 봉사 한 번 해 볼까? 의미 있을 것 같아 ♥',
      spouse: '말도 있고 시간도 있고, 같이 봉사활동 할까?',
    },
    npcLines: {
      friend: ['오 좋은데? 나도 할래!', 'ㅇㅋ 같이 하면 힘들어도 재밌겠다', '좋은 일 하면 기분 좋지!'],
      lover: ['응, 너랑 같이하니까 더 의미 있는 것 같아 ♥', '우리가 도울 수 있는 게 있어서 다행이다 ♥', '뿌듯하고 뿌듯하다 ♥'],
      spouse: ['그래, 같이 좋은 일 하자.', '우리도 누군가에게 도움이 되니 좋다.', '손발이 척척 맞네.'],
    },
  },

  /* ---------- 연인·배우자 전용 추가 ---------- */
  {
    id: 'couple_hand',
    label: '손잡고 걷기',
    icon: '💞',
    minutes: 30,
    description: '손을 꼭 잡고 천천히 걸어 다닌다',
    places: 'all',
    kinds: ['lover', 'spouse'],
    gain: { intimacy: 5, trust: 1, conflict: -2 },
    playerLines: {
      friend: '손 잡고 걸어 보자!',
      lover: '손… 잡아도 돼? 우리 같이 걸으면서 이야기하자 ♥',
      spouse: '여보, 손 잡고 걸어요. 오랜만에.',
    },
    npcLines: {
      friend: ['ㅋㅋㅋ 어색하지만 좋아!', 'ㅇㅋ 손 잡자!', '이런 것도 좋네 ㅋㅋ'],
      lover: ['응… 손에 힘 빼지 말고 꼭 잡아 줘 ♥', '이렇게 손 잡고 걸으니까 세상에 우리 둘만 있는 것 같아 ♥', '손이 따뜻하다… 더 잡고 싶다 ♥'],
      spouse: ['그래, 여보. 이 손 놓지 말고 오래오래 걷자.', '손잡으니 신혼 때 생각난다.', '네 손이 아직도 설레는 거 있지.'],
    },
  },
  {
    id: 'couple_photo',
    label: '커플 사진 찍기',
    icon: '💑',
    minutes: 15,
    description: '얼굴을 맞대고 커플 사진을 남긴다',
    places: 'all',
    kinds: ['lover', 'spouse'],
    gain: { intimacy: 5, trust: 1, conflict: -1 },
    playerLines: {
      friend: '같이 사진 한 장 찍자!',
      lover: '우리 커플 사진 찍자! 오늘 예쁘잖아 ♥',
      spouse: '부부 사진 한 장 남길까?',
    },
    npcLines: {
      friend: ['ㅇㅋㅋ 찍자!', '좋아! 진짜 예쁘게 나오게 하자.', '사진은 잘 나와야 된다?'],
      lover: ['응! 볼이랑 얼굴 맞대고 찍자 ♥ 하나만… 아니 열 장 찍자 ♥', '나 이 사진 배경화면 할 거야 ♥', '지금 이 표정 그대로 남기자… ♥'],
      spouse: ['좋아. 오랜만에 둘이서 찍는 사진이네.', '잘 나오면 액자에 넣어 두자.', '이런 걸 남겨 두는 게 참 좋다.'],
    },
  },
  {
    id: 'couple_compliment',
    label: '달달한 칭찬하기',
    icon: '💗',
    minutes: 10,
    description: '서로의 좋은 점을 진심으로 칭찬한다',
    places: 'all',
    kinds: ['lover', 'spouse'],
    gain: { intimacy: 4, trust: 2, conflict: -2 },
    playerLines: {
      friend: '너 오늘 칭찬할 게 있어!',
      lover: '너는 웃는 얼굴이 제일 예뻐. 오늘도 너무 좋아 ♥',
      spouse: '여보, 오늘도 고마워. 네가 있어서 내 하루가 좋아.',
    },
    npcLines: {
      friend: ['헐 뭔데 ㅋㅋ 갑자기!', 'ㅋㅋㅋ 고마워!', '어… 오늘은 그냥 그런가 보다 ㅋㅋ'],
      lover: ['갑자기 그런 말 하면 진짜 심장 터지겠어… 나도 너가 최고야 ♥', '헤헤 이러면 나 더 좋아져도 책임 못 져 ♥', '나도 너의 모든 게 좋아. 하나하나 다 ♥'],
      spouse: ['고마워… 여보. 그 말만으로도 오늘 하루가 따뜻해진다.', '나도 네가 있어서 항상 든든해.', '우리 서로 칭찬 많이 하면서 살자.'],
    },
  },
  {
    id: 'couple_heart',
    label: '속마음 나누기',
    icon: '💌',
    minutes: 45,
    description: '평소에 말하지 못했던 진심을 조용히 나눈다',
    places: 'all',
    kinds: ['lover', 'spouse'],
    gain: { intimacy: 5, trust: 4, conflict: -3 },
    playerLines: {
      friend: '우리 진지하게 속마음 얘기해 볼까?',
      lover: '나 오늘 너한테 꼭 하고 싶은 말 있어… 조용히 들어 줄래 ♥',
      spouse: '우리 오랜만에 진솔하게 이야기 좀 해 볼까?',
    },
    npcLines: {
      friend: ['응, 나도 그동안 못 한 얘기 있어. 들어 줄게.', '좋아. 솔직하게 말해도 괜찮아.', '고마워, 나 같은 친구 믿어 줘서.'],
      lover: ['응… 나도 네 앞에서는 다 이야기하고 싶어. 사랑해 ♥', '네가 솔직하게 말해 주니까 나도 마음이 활짝 열려 ♥', '어떤 이야기든 다 들을게. 나는 네 편이야 ♥'],
      spouse: ['그래. 우리 사이에 못 할 이야기가 어디 있겠어.', '네 마음을 들을 수 있어서 좋다.', '솔직한 이야기는 우리를 더 단단하게 해.'],
    },
  },
];

/** 장소·관계에 맞는 활동 목록 */
export function getHangoutActivities(placeId: PlaceType, kind: NpcKind): HangoutActivityDef[] {
  return HANGOUT_ACTIVITIES.filter((activity) => {
    if (activity.places !== 'all' && !activity.places.includes(placeId)) return false;
    if (activity.kinds && !activity.kinds.includes(kind)) return false;
    return true;
  });
}

export function getHangoutActivity(activityId: string): HangoutActivityDef | undefined {
  return HANGOUT_ACTIVITIES.find((activity) => activity.id === activityId);
}

/** DM 채팅 원탭 빠른 말풍선 — 관계·갈등에 따라 달라진다 */
export function getQuickPhrases(kind: NpcKind, hasConflict: boolean): string[] {
  const base = ['뭐해?', '오늘 놀자!', '밥 먹었어?'];
  if (kind === 'lover' || kind === 'spouse') base.push('보고 싶어', '사랑해 ♥');
  else base.push('ㅋㅋㅋㅋ', '고마워!');
  if (hasConflict) base.splice(1, 0, '미안해');
  return base;
}
