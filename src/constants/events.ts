import type { World } from '../types/game';

export interface LifeEventOptionDef {
  id: string;
  label: string;
  description: string;
  effectHint?: string;
}

export interface LifeEventDef {
  id: string;
  title: string;
  text: string;
  minAge?: number;
  maxAge?: number;
  when?: (world: World) => boolean;
  options: LifeEventOptionDef[];
}

const hasParentAlive = (world: World) =>
  Object.values(world.npcs).some((npc) => npc.kind === 'parent' && npc.alive && npc.age >= 68);

const hasFriend = (world: World) =>
  Object.values(world.npcs).some((npc) => npc.kind === 'friend' && npc.alive);

export const LIFE_EVENTS: LifeEventDef[] = [
  {
    id: 'first_birthday',
    title: '첫 돌잔치',
    text: '태어난 지 1년. 가족들이 모여 첫 생일을 축하해 줍니다. 돌잡이 앞에서 무엇을 고를까요?',
    minAge: 1,
    maxAge: 1,
    options: [
      { id: 'save', label: '돌반지 대신 저축', description: '축의금을 모아 내 이름의 통장에 넣는다', effectHint: '내 예금 +50만 원' },
      { id: 'photo', label: '가족사진 남기기', description: '가족과 오래 남을 사진을 찍는다', effectHint: '가족 친밀감 상승' },
    ],
  },
  {
    id: 'kindergarten',
    title: '유치원 첫날',
    text: '유치원에 처음 가는 날입니다. 낯선 교실 앞에서 어떻게 할까요?',
    minAge: 3,
    maxAge: 3,
    options: [
      { id: 'play', label: '먼저 다가가 놀자', description: '친구들에게 먼저 말을 건다', effectHint: '사회성·자신감 상승' },
      { id: 'art', label: '그림 그리기에 집중', description: '조용히 앉아 그림을 그린다', effectHint: '기술 능력·외모 상승' },
    ],
  },
  {
    id: 'school_entry',
    title: '초등학교 입학식',
    text: '초등학교에 입학했습니다. 새 가방을 메고 교문 앞에 섰어요.',
    minAge: 7,
    maxAge: 7,
    options: [
      { id: 'excited', label: '설레며 먼저 인사', description: '선생님과 친구들에게 밝게 인사한다', effectHint: '자신감·사회성 상승' },
      { id: 'nervous', label: '긴장되지만 차분히', description: '떨리지만 마음을 가다듬고 교실로 들어간다', effectHint: '정신적 회복력 상승' },
    ],
  },
  {
    id: 'middle_entry',
    title: '중학교 입학',
    text: '중학교에 진학했습니다. 초등학교 때와는 분위기가 사뭇 다릅니다.',
    minAge: 13,
    maxAge: 13,
    options: [
      { id: 'study', label: '공부에 집중하기로', description: '첫 시험부터 좋은 성적을 노린다', effectHint: '지능·학습 숙련도 상승' },
      { id: 'friends', label: '새 친구 만들기', description: '반 친구들과 먼저 친해진다', effectHint: '사회성 상승, 친구 생성' },
    ],
  },
  {
    id: 'high_entry',
    title: '고등학교 진학',
    text: '고등학교에 진학했습니다. 진로에 따라 분위기가 달라집니다. 어떤 길을 택할까요?',
    minAge: 16,
    maxAge: 16,
    options: [
      { id: 'humanities', label: '인문계', description: '국어·영어·사회 중심으로 공부한다', effectHint: '지능 +3, 사회성 +2' },
      { id: 'science', label: '이공계', description: '수학·과학 중심으로 공부한다', effectHint: '지능 +3, 기술 능력 +4' },
      { id: 'arts', label: '예체능', description: '예술·체육 분야를 파고든다', effectHint: '외모 +4, 자신감 +3' },
    ],
  },
  {
    id: 'university_choice',
    title: '고등학교 졸업 — 갈림길',
    text: '고등학교를 졸업했습니다. 이제 대학에 갈지, 사회에 나갈지 정해야 합니다.',
    minAge: 19,
    maxAge: 19,
    when: (world) => !world.player.education.current,
    options: [
      { id: 'go_university', label: '대학 진학', description: '입시를 치르고 대학교에 도전한다', effectHint: '성적에 따라 대학 진학' },
      { id: 'work_first', label: '바로 사회에', description: '일을 먼저 시작하며 경험을 쌓는다', effectHint: '자신감 +3, 일 경험' },
    ],
  },
  {
    id: 'adult_day',
    title: '성인이 되는 날',
    text: '만 19세, 이제 성인입니다. 스스로에게 어떤 약속을 할까요?',
    minAge: 19,
    maxAge: 19,
    options: [
      { id: 'independent', label: '독립을 결심한다', description: '부모님에게서 경제적으로 독립할 준비를 한다', effectHint: '자신감 +4' },
      { id: 'save', label: '저축을 시작한다', description: '첫 통장에 꾸준히 모으기로 한다', effectHint: '예금 +20만 원, 재테크 숙련도 상승' },
      { id: 'travel', label: '세상을 보러 다닌다', description: '틈틈이 여행하며 경험을 넓힌다', effectHint: '사회성 +3, 기분 상승' },
    ],
  },
  {
    id: 'first_love',
    title: '첫사랑의 설렘',
    text: '마음에 드는 사람이 생겼습니다. 용기를 내볼까요?',
    minAge: 19,
    maxAge: 34,
    when: (world) =>
      !Object.values(world.npcs).some((npc) => npc.kind === 'lover' || npc.kind === 'spouse') && (world.flags.first_love_done !== true),
    options: [
      { id: 'confess', label: '고백해 본다', description: '떨리지만 솔직한 마음을 전한다', effectHint: '새 인연 생성' },
      { id: 'focus_self', label: '나를 먼저 가꾼다', description: '지금은 자기 계발에 집중한다', effectHint: '자신감·외모 상승' },
    ],
  },
  {
    id: 'career_crisis',
    title: '커리어의 고비',
    text: '일이 손에 잡히지 않을 만큼 지칩니다. 어떻게 할까요?',
    minAge: 30,
    maxAge: 55,
    when: (world) => world.player.career.status === 'employed' && world.flags.career_crisis_done !== true,
    options: [
      { id: 'change', label: '새로운 일을 배운다', description: '힘들지만 새로운 업무에 도전한다', effectHint: '업무 성과 상승, 스트레스 증가' },
      { id: 'stay', label: '지금 자리를 지킨다', description: '하던 일을 묵묵히 해낸다', effectHint: '회복력 상승, 성과 소폭 상승' },
    ],
  },
  {
    id: 'health_check',
    title: '40대 건강검진',
    text: '마흔이 되었습니다. 병원에서 건강검진을 받아볼까요?',
    minAge: 40,
    maxAge: 40,
    options: [
      { id: 'checkup', label: '검진을 받는다', description: '시간과 돈을 들여 몸 상태를 확인한다', effectHint: '건강 +4, 돈 -10만 원' },
      { id: 'ignore', label: '바빠서 다음에', description: '지금은 일이 우선이다', effectHint: '건강 -3' },
    ],
  },
  {
    id: 'midlife_reflection',
    title: '쉰 살의 문턱',
    text: '인생의 절반을 지나왔습니다. 남은 시간을 어디에 쓸까요?',
    minAge: 50,
    maxAge: 50,
    options: [
      { id: 'family', label: '가족과 시간 보내기', description: '주말마다 가족과 함께 보낸다', effectHint: '가족 관계 상승, 기분 상승' },
      { id: 'hobby', label: '새로운 취미 시작', description: '배워보고 싶었던 것을 시작한다', effectHint: '기술 능력·숙련도 상승' },
      { id: 'work', label: '일에서 성취 찾기', description: '마지막 커리어 도약을 노린다', effectHint: '업무 성과 상승' },
    ],
  },
  {
    id: 'retirement',
    title: '은퇴의 시간',
    text: '환갑이 되었습니다. 회사에서 은퇴할지, 계속 일할지 선택해야 합니다.',
    minAge: 60,
    maxAge: 60,
    when: (world) => world.player.career.status === 'employed',
    options: [
      { id: 'retire', label: '은퇴하고 여유를 즐긴다', description: '40년 가까이 일한 몸을 쉬게 한다', effectHint: '은퇴, 기분 상승' },
      { id: 'continue', label: '조금 더 일한다', description: '건강을 돌보며 일을 이어간다', effectHint: '계속 근무, 건강 소폭 하락' },
    ],
  },
  {
    id: 'parents_care',
    title: '부모님의 나이',
    text: '부모님이 많이 늙으셨습니다. 돌볼 방법을 고민하게 됩니다.',
    minAge: 40,
    maxAge: 70,
    when: hasParentAlive,
    options: [
      { id: 'care', label: '직접 챙긴다', description: '시간과 돈을 들여 곁을 지킨다', effectHint: '부모 신뢰·친밀감 상승, 돈 -100만 원' },
      { id: 'call', label: '자주 연락한다', description: '매일 전화로 안부를 묻는다', effectHint: '부모 친밀감 상승' },
      { id: 'avoid', label: '바쁘다는 핑계를 댄다', description: '당분간 연락을 미룬다', effectHint: '부모 갈등 상승' },
    ],
  },
  {
    id: 'friend_loan',
    title: '친구의 부탁',
    text: '친한 친구가 급하게 돈을 빌려달라고 합니다. 50만 원이 필요하다고 합니다.',
    minAge: 20,
    maxAge: 55,
    when: hasFriend,
    options: [
      { id: 'lend', label: '빌려준다', description: '믿고 빌려준다. 나중에 갚기로 했다', effectHint: '돈 -50만 원, 신뢰 상승' },
      { id: 'refuse', label: '정중히 거절한다', description: '사정을 설명하고 거절한다', effectHint: '갈등 상승' },
    ],
  },
  {
    id: 'found_wallet',
    title: '길에서 주운 지갑',
    text: '길을 걷다가 돈이 든 지갑을 주웠습니다. 어떻게 할까요?',
    minAge: 7,
    maxAge: 80,
    options: [
      { id: 'return', label: '경찰서에 맡긴다', description: '주인을 찾아줄 수 있게 한다', effectHint: '평판 상승' },
      { id: 'keep', label: '그냥 가지기', description: '아무도 못 봤으니 챙긴다', effectHint: '돈 +5만 원, 평판 하락' },
    ],
  },
  {
    id: 'sudden_cold',
    title: '갑작스러운 감기',
    text: '몸살 기운이 있습니다. 어떻게 할까요?',
    minAge: 5,
    maxAge: 85,
    options: [
      { id: 'hospital', label: '병원에 간다', description: '진료를 받고 약을 지어 먹는다', effectHint: '돈 -1만 원, 건강 유지' },
      { id: 'rest', label: '집에서 푹 쉰다', description: '이불 속에서 하루를 보낸다', effectHint: '건강 -2, 기분 소폭 하락' },
    ],
  },
];

export function getLifeEventDef(id: string): LifeEventDef | undefined {
  return LIFE_EVENTS.find((event) => event.id === id);
}
