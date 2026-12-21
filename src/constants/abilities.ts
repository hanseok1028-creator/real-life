import type { AbilityDefinition, AbilityKey, AbilityScores, SkillDefinition, SkillId } from '../types/game';

/** 8개 핵심 능력치 정의 (표시 순서 고정) */
export const ABILITIES: AbilityDefinition[] = [
  {
    key: 'health',
    label: '건강',
    description: '몸 상태와 질병에 대한 회복력',
    min: 0,
    max: 100,
    tone: 'rose',
  },
  {
    key: 'stamina',
    label: '체력',
    description: '활동을 버티는 힘과 지구력',
    min: 0,
    max: 100,
    tone: 'orange',
  },
  {
    key: 'intelligence',
    label: '지능',
    description: '이해력, 학습 속도, 문제 해결력',
    min: 0,
    max: 100,
    tone: 'indigo',
  },
  {
    key: 'social',
    label: '사회성',
    description: '사람들과 어울리고 관계를 맺는 능력',
    min: 0,
    max: 100,
    tone: 'sky',
  },
  {
    key: 'appearance',
    label: '외모',
    description: '첫인상과 스타일링',
    min: 0,
    max: 100,
    tone: 'pink',
  },
  {
    key: 'confidence',
    label: '자신감',
    description: '스스로를 믿고 표현하는 힘',
    min: 0,
    max: 100,
    tone: 'amber',
  },
  {
    key: 'resilience',
    label: '정신적 회복력',
    description: '힘든 일을 견디고 다시 일어서는 힘',
    min: 0,
    max: 100,
    tone: 'mint',
  },
  {
    key: 'technical',
    label: '기술 능력',
    description: '도구·기술을 다루고 익히는 능력',
    min: 0,
    max: 100,
    tone: 'violet',
  },
];

export const ABILITY_KEYS: AbilityKey[] = ABILITIES.map((ability) => ability.key);

export function getAbility(key: AbilityKey): AbilityDefinition {
  const found = ABILITIES.find((ability) => ability.key === key);
  if (!found) throw new Error(`Unknown ability: ${key}`);
  return found;
}

/** 숙련도(능력치와 별도 관리) */
export const SKILLS: SkillDefinition[] = [
  { id: 'study', label: '학습', description: '공부·시험 준비 숙련도' },
  { id: 'exercise', label: '운동', description: '체력 단련 숙련도' },
  { id: 'cooking', label: '요리', description: '집밥·생활 요리 숙련도' },
  { id: 'coding', label: '코딩', description: '프로그래밍·디지털 도구 숙련도' },
  { id: 'music', label: '음악', description: '악기·노래 숙련도' },
  { id: 'art', label: '미술', description: '그림·디자인 숙련도' },
  { id: 'social', label: '사교', description: '대화·관계 형성 숙련도' },
  { id: 'work', label: '업무', description: '직장 업무 숙련도' },
  { id: 'finance', label: '재테크', description: '저축·투자·소비 관리 숙련도' },
  { id: 'parenting', label: '육아', description: '아이 돌보기 숙련도' },
];

export const SKILL_IDS: SkillId[] = SKILLS.map((skill) => skill.id);

export function emptySkills(): Record<SkillId, number> {
  return SKILL_IDS.reduce(
    (acc, id) => {
      acc[id] = 0;
      return acc;
    },
    {} as Record<SkillId, number>,
  );
}

export function emptyAbilities(value = 0): AbilityScores {
  return ABILITY_KEYS.reduce(
    (acc, key) => {
      acc[key] = value;
      return acc;
    },
    {} as AbilityScores,
  );
}
