import type { GeneticTrait, PersonalityTraitDef, TalentDefinition } from '../types/game';

/** 성격 특성 (능력치와 별도 관리) */
export const PERSONALITY_TRAITS: PersonalityTraitDef[] = [
  { id: 'outgoing', label: '외향적', description: '사람들과 어울릴 때 에너지를 얻는다', abilityHint: { social: 1, confidence: 1 } },
  { id: 'introverted', label: '내향적', description: '혼자만의 시간에서 에너지를 채운다', abilityHint: { intelligence: 1 } },
  { id: 'diligent', label: '성실한', description: '꾸준히 계획을 지키는 편이다', abilityHint: { intelligence: 1, resilience: 1 } },
  { id: 'optimistic', label: '낙천적', description: '힘든 일도 금방 털어낸다', abilityHint: { resilience: 1 } },
  { id: 'sensitive', label: '감수성 풍부', description: '작은 감정 변화도 잘 느낀다', abilityHint: { appearance: 1 } },
  { id: 'curious', label: '호기심 많음', description: '새로운 것을 배우고 탐구한다', abilityHint: { intelligence: 2, technical: 1 } },
  { id: 'kind', label: '다정한', description: '주변 사람을 잘 챙긴다', abilityHint: { social: 1 } },
  { id: 'stubborn', label: '고집 센', description: '한번 정한 생각을 잘 바꾸지 않는다', abilityHint: { confidence: 1 } },
  { id: 'humorous', label: '유머러스', description: '분위기를 밝게 만드는 재주가 있다', abilityHint: { social: 1 } },
  { id: 'cautious', label: '신중한', description: '행동하기 전에 꼼꼼히 따져본다', abilityHint: { resilience: 1 } },
  { id: 'passionate', label: '열정적', description: '좋아하는 일에 온 힘을 쏟는다', abilityHint: { stamina: 1, confidence: 1 } },
  { id: 'calm', label: '차분한', description: '어떤 상황에서도 침착하다', abilityHint: { resilience: 2 } },
];

export function getPersonalityTrait(id: string): PersonalityTraitDef | undefined {
  return PERSONALITY_TRAITS.find((trait) => trait.id === id);
}

/** 재능 (능력치와 별도 관리, 성장 속도에 영향) */
export const TALENTS: TalentDefinition[] = [
  { id: 'memory', label: '기억력', description: '배운 것을 오래 기억한다', ability: 'intelligence', growth: 1.4 },
  { id: 'logic', label: '논리력', description: '복잡한 문제도 차근차근 푼다', ability: 'intelligence', growth: 1.3 },
  { id: 'empathy', label: '공감 능력', description: '다른 사람의 마음을 잘 헤아린다', ability: 'social', growth: 1.4 },
  { id: 'athletic', label: '운동 신경', description: '몸을 쓰는 일을 빠르게 익힌다', ability: 'stamina', growth: 1.4 },
  { id: 'handson', label: '손재주', description: '도구를 다루는 감각이 뛰어나다', ability: 'technical', growth: 1.4 },
  { id: 'charm', label: '매력', description: '사람들의 시선을 끄는 힘이 있다', ability: 'appearance', growth: 1.3 },
  { id: 'speech', label: '언변', description: '말로 사람을 설득하는 재주가 있다', ability: 'confidence', growth: 1.4 },
  { id: 'grit', label: '끈기', description: '어려워도 포기하지 않는다', ability: 'resilience', growth: 1.4 },
  { id: 'vitality', label: '튼튼한 몸', description: '병에 잘 걸리지 않는다', ability: 'health', growth: 1.3 },
  { id: 'pitch', label: '음감', description: '소리와 리듬을 잘 느낀다', ability: 'appearance', growth: 1.2 },
];

export function getTalent(id: string): TalentDefinition | undefined {
  return TALENTS.find((talent) => talent.id === id);
}

/** 유전 / 가족 특성 (부모에게서 물려받는다) */
export const GENETIC_TRAITS: GeneticTrait[] = [
  {
    id: 'longevity',
    label: '장수 가계',
    description: '가족들이 대체로 오래 산다. 건강과 회복력이 좋다.',
    abilityBonus: { health: 5, resilience: 3 },
    growth: { health: 1.15 },
    healthMod: 2,
    lifespanMod: 6,
  },
  {
    id: 'athletic_family',
    label: '운동 신경 가계',
    description: '체력과 운동 관련 성장이 빠르다.',
    abilityBonus: { stamina: 6, health: 2 },
    growth: { stamina: 1.2 },
  },
  {
    id: 'brainy_family',
    label: '두뇌형 가계',
    description: '머리 쓰는 일을 잘하는 집안이다.',
    abilityBonus: { intelligence: 6 },
    growth: { intelligence: 1.15 },
  },
  {
    id: 'artistic_family',
    label: '예술가 가계',
    description: '예술적 감각과 외모가 뛰어나다.',
    abilityBonus: { appearance: 5, confidence: 2 },
    growth: { appearance: 1.1 },
  },
  {
    id: 'social_family',
    label: '인싸 가계',
    description: '사람들과 잘 어울리는 집안이다.',
    abilityBonus: { social: 6 },
    growth: { social: 1.15 },
  },
  {
    id: 'tech_family',
    label: '기술자 가계',
    description: '기술을 다루는 재능이 대를 이어 내려온다.',
    abilityBonus: { technical: 6 },
    growth: { technical: 1.2 },
  },
  {
    id: 'bold_family',
    label: '대범한 가계',
    description: '자신감이 넘치고 앞에 나서기를 좋아한다.',
    abilityBonus: { confidence: 5, resilience: 2 },
    growth: { confidence: 1.15 },
  },
  {
    id: 'fragile_family',
    label: '허약한 가계',
    description: '건강이 조금 약하지만 감수성이 예민하다.',
    abilityBonus: { health: -5, appearance: 3, resilience: 2 },
    growth: { health: 0.9 },
  },
  {
    id: 'business_family',
    label: '장사꾼 가계',
    description: '돈을 굴리는 감각이 있다. 재산 관리에 유리하다.',
    abilityBonus: { confidence: 2, social: 2 },
    growth: { confidence: 1.1 },
    wealthMod: 1.05,
  },
];

export function getGeneticTrait(id: string): GeneticTrait | undefined {
  return GENETIC_TRAITS.find((trait) => trait.id === id);
}

/** NPC 직업 풀 (부모·형제·친구 등 NPC 생성용) */
export const NPC_JOBS: { title: string; minAge: number; maxAge: number }[] = [
  { title: '회사원', minAge: 22, maxAge: 64 },
  { title: '공무원', minAge: 22, maxAge: 64 },
  { title: '교사', minAge: 23, maxAge: 64 },
  { title: '간호사', minAge: 22, maxAge: 64 },
  { title: '의사', minAge: 27, maxAge: 68 },
  { title: '개발자', minAge: 22, maxAge: 60 },
  { title: '디자이너', minAge: 22, maxAge: 60 },
  { title: '요리사', minAge: 20, maxAge: 65 },
  { title: '자영업자', minAge: 25, maxAge: 68 },
  { title: '택배 기사', minAge: 22, maxAge: 65 },
  { title: '프리랜서 작가', minAge: 23, maxAge: 70 },
  { title: '은행원', minAge: 22, maxAge: 60 },
  { title: '연구원', minAge: 25, maxAge: 65 },
  { title: '전업주부', minAge: 24, maxAge: 65 },
  { title: '농부', minAge: 22, maxAge: 70 },
  { title: '음악가', minAge: 20, maxAge: 70 },
  { title: '운동 코치', minAge: 22, maxAge: 60 },
  { title: '상담사', minAge: 25, maxAge: 65 },
];

export const NPC_GOALS: string[] = [
  '가족과 행복하게 지내기',
  '내 집 마련하기',
  '해외여행 떠나기',
  '건강하게 오래 살기',
  '자녀를 훌륭하게 키우기',
  '사업 성공하기',
  '전문 자격증 따기',
  '취미를 직업으로 만들기',
  '저축 1억 모으기',
  '좋은 사람과 결혼하기',
  '고향에 내려가 살기',
  '책 한 권 출간하기',
];

export const NPC_TRAITS: string[] = [
  '다정한',
  '엄격한',
  '유머러스한',
  '조용한',
  '활발한',
  '낙천적',
  '꼼꼼한',
  '대범한',
  '고집 센',
  '배려심 깊은',
  '호기심 많은',
  '책임감 강한',
];
