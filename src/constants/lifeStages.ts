import type { LifeStageDefinition, LifeStageId } from '../types/game';

/** 7개 인생 단계 — 신생아 / 유아 / 아동 / 청소년 / 성인 / 중년 / 노년 */
export const LIFE_STAGES: LifeStageDefinition[] = [
  {
    id: 'newborn',
    label: '신생아',
    ageRange: '0~1세',
    ageMin: 0,
    ageMax: 1,
    description: '태어나서 처음 가족을 만나는 단계',
  },
  {
    id: 'infant',
    label: '유아',
    ageRange: '2~6세',
    ageMin: 2,
    ageMax: 6,
    description: '말과 걸음을 배우고 세상을 탐색하는 단계',
  },
  {
    id: 'child',
    label: '아동',
    ageRange: '7~12세',
    ageMin: 7,
    ageMax: 12,
    description: '학교와 친구 관계가 시작되는 단계',
  },
  {
    id: 'teen',
    label: '청소년',
    ageRange: '13~18세',
    ageMin: 13,
    ageMax: 18,
    description: '꿈과 진로, 자아를 찾아가는 단계',
  },
  {
    id: 'adult',
    label: '성인',
    ageRange: '19~39세',
    ageMin: 19,
    ageMax: 39,
    description: '대학·취업·독립과 가정을 이루는 단계',
  },
  {
    id: 'middle',
    label: '중년',
    ageRange: '40~59세',
    ageMin: 40,
    ageMax: 59,
    description: '일과 가정을 지키며 인생의 절반을 돌아보는 단계',
  },
  {
    id: 'senior',
    label: '노년',
    ageRange: '60세~',
    ageMin: 60,
    ageMax: null,
    description: '인생을 돌아보고 마무리하는 단계',
  },
];

export const STARTING_STAGE_ID: LifeStageId = 'newborn';

export function getLifeStage(id: LifeStageId): LifeStageDefinition {
  const stage = LIFE_STAGES.find((item) => item.id === id);
  if (!stage) {
    throw new Error(`Unknown life stage: ${id}`);
  }
  return stage;
}

export function stageFromAge(age: number): LifeStageId {
  const found = LIFE_STAGES.find((stage) => age >= stage.ageMin && (stage.ageMax === null || age <= stage.ageMax));
  return found ? found.id : 'senior';
}
