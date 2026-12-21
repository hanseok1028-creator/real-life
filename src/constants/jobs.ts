import type { AbilityKey, PlaceType, SchoolLevel } from '../types/game';

export interface JobLevel {
  title: string;
  salaryMultiplier: number;
  monthsRequired: number;
}

export interface JobDefinition {
  id: string;
  title: string;
  category: string;
  description: string;
  minAge: number;
  education: SchoolLevel;
  abilities: Partial<Record<AbilityKey, number>>;
  salaryMonthly: number;
  workStart: number;
  workEnd: number;
  workDays: number[]; // 0=일 ~ 6=토
  workplace: PlaceType;
  levels: JobLevel[];
  /** 이 직업이 생길 수 있는 지역별 특성 (빈 배열이면 전 지역) */
  industries?: string[];
}

/** 정규직 직업 목록 — 취업 조건(나이·학력·능력치)을 만족해야 지원할 수 있다 */
export const JOBS: JobDefinition[] = [
  {
    id: 'office_worker',
    title: '회사원',
    category: '사무·경영',
    description: '기업 사무실에서 서류와 업무를 처리한다. 안정적이고 전 지역에 자리가 많다.',
    minAge: 19,
    education: 'high',
    abilities: { intelligence: 35, social: 35 },
    salaryMonthly: 2_600_000,
    workStart: 9,
    workEnd: 18,
    workDays: [1, 2, 3, 4, 5],
    workplace: 'office',
    levels: [
      { title: '사원', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '대리', salaryMultiplier: 1.25, monthsRequired: 24 },
      { title: '과장', salaryMultiplier: 1.55, monthsRequired: 60 },
      { title: '차장', salaryMultiplier: 1.9, monthsRequired: 108 },
      { title: '부장', salaryMultiplier: 2.3, monthsRequired: 156 },
    ],
  },
  {
    id: 'developer',
    title: 'IT 개발자',
    category: 'IT·기술',
    description: '소프트웨어를 설계하고 만든다. 지능과 기술 능력이 중요하다.',
    minAge: 19,
    education: 'high',
    abilities: { intelligence: 55, technical: 55 },
    salaryMonthly: 3_400_000,
    workStart: 10,
    workEnd: 19,
    workDays: [1, 2, 3, 4, 5],
    workplace: 'office',
    industries: ['IT', '연구·과학', '금융', '게임'],
    levels: [
      { title: '주니어 개발자', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '개발자', salaryMultiplier: 1.3, monthsRequired: 24 },
      { title: '시니어 개발자', salaryMultiplier: 1.75, monthsRequired: 60 },
      { title: '테크 리드', salaryMultiplier: 2.3, monthsRequired: 108 },
    ],
  },
  {
    id: 'public_officer',
    title: '공무원',
    category: '공공·행정',
    description: '정부와 지자체에서 행정 업무를 맡는다. 안정적인 직장이다.',
    minAge: 19,
    education: 'high',
    abilities: { intelligence: 50, resilience: 45 },
    salaryMonthly: 2_500_000,
    workStart: 9,
    workEnd: 18,
    workDays: [1, 2, 3, 4, 5],
    workplace: 'community',
    levels: [
      { title: '9급 공무원', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '8급 공무원', salaryMultiplier: 1.18, monthsRequired: 24 },
      { title: '7급 공무원', salaryMultiplier: 1.42, monthsRequired: 60 },
      { title: '6급 공무원', salaryMultiplier: 1.7, monthsRequired: 120 },
      { title: '5급 사무관', salaryMultiplier: 2.1, monthsRequired: 180 },
    ],
  },
  {
    id: 'teacher',
    title: '교사',
    category: '교육',
    description: '학교에서 아이들을 가르친다. 대학교 졸업이 필요하다.',
    minAge: 22,
    education: 'university',
    abilities: { intelligence: 55, social: 50, resilience: 40 },
    salaryMonthly: 2_800_000,
    workStart: 8,
    workEnd: 17,
    workDays: [1, 2, 3, 4, 5],
    workplace: 'school',
    levels: [
      { title: '교사', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '주임교사', salaryMultiplier: 1.2, monthsRequired: 48 },
      { title: '부장교사', salaryMultiplier: 1.45, monthsRequired: 120 },
      { title: '교감', salaryMultiplier: 1.75, monthsRequired: 216 },
    ],
  },
  {
    id: 'nurse',
    title: '간호사',
    category: '의료',
    description: '병원에서 환자를 돌본다. 체력과 회복력이 필요하다.',
    minAge: 22,
    education: 'university',
    abilities: { intelligence: 50, health: 50, resilience: 50 },
    salaryMonthly: 3_000_000,
    workStart: 8,
    workEnd: 17,
    workDays: [1, 2, 3, 4, 5, 6],
    workplace: 'hospital',
    levels: [
      { title: '신규 간호사', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '간호사', salaryMultiplier: 1.2, monthsRequired: 36 },
      { title: '책임 간호사', salaryMultiplier: 1.5, monthsRequired: 96 },
      { title: '수간호사', salaryMultiplier: 1.85, monthsRequired: 168 },
    ],
  },
  {
    id: 'doctor',
    title: '의사',
    category: '의료',
    description: '환자를 진단하고 치료한다. 높은 지능과 대학교 졸업이 필요하다.',
    minAge: 25,
    education: 'university',
    abilities: { intelligence: 80, resilience: 60 },
    salaryMonthly: 7_200_000,
    workStart: 8,
    workEnd: 18,
    workDays: [1, 2, 3, 4, 5],
    workplace: 'hospital',
    levels: [
      { title: '전공의', salaryMultiplier: 0.65, monthsRequired: 0 },
      { title: '전문의', salaryMultiplier: 1.0, monthsRequired: 48 },
      { title: '과장', salaryMultiplier: 1.5, monthsRequired: 120 },
      { title: '병원장', salaryMultiplier: 2.4, monthsRequired: 240 },
    ],
  },
  {
    id: 'designer',
    title: '디자이너',
    category: '예술·디자인',
    description: '브랜드와 콘텐츠를 디자인한다. 외모와 기술 능력이 도움이 된다.',
    minAge: 19,
    education: 'high',
    abilities: { appearance: 55, technical: 40 },
    salaryMonthly: 2_700_000,
    workStart: 10,
    workEnd: 19,
    workDays: [1, 2, 3, 4, 5],
    workplace: 'studio',
    industries: ['미디어', 'IT', '문화·예술', '게임'],
    levels: [
      { title: '주니어 디자이너', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '디자이너', salaryMultiplier: 1.3, monthsRequired: 24 },
      { title: '시니어 디자이너', salaryMultiplier: 1.7, monthsRequired: 60 },
      { title: '아트 디렉터', salaryMultiplier: 2.2, monthsRequired: 108 },
    ],
  },
  {
    id: 'chef',
    title: '요리사',
    category: '서비스·조리',
    description: '식당에서 요리를 만든다. 체력과 기술 능력이 중요하다.',
    minAge: 19,
    education: 'high',
    abilities: { stamina: 45, technical: 45 },
    salaryMonthly: 2_400_000,
    workStart: 10,
    workEnd: 19,
    workDays: [1, 2, 3, 4, 5, 6],
    workplace: 'cafe',
    levels: [
      { title: '조리 보조', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '요리사', salaryMultiplier: 1.25, monthsRequired: 24 },
      { title: '주방장', salaryMultiplier: 1.65, monthsRequired: 72 },
      { title: '셰프', salaryMultiplier: 2.1, monthsRequired: 144 },
    ],
  },
  {
    id: 'banker',
    title: '은행원',
    category: '금융',
    description: '은행 창구와 금융 업무를 처리한다. 대학교 졸업이 필요하다.',
    minAge: 22,
    education: 'university',
    abilities: { intelligence: 50, social: 45 },
    salaryMonthly: 3_000_000,
    workStart: 9,
    workEnd: 18,
    workDays: [1, 2, 3, 4, 5],
    workplace: 'bank',
    industries: ['금융', 'IT', '미디어', '서비스'],
    levels: [
      { title: '행원', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '대리', salaryMultiplier: 1.25, monthsRequired: 36 },
      { title: '과장', salaryMultiplier: 1.6, monthsRequired: 84 },
      { title: '지점장', salaryMultiplier: 2.2, monthsRequired: 168 },
    ],
  },
  {
    id: 'researcher',
    title: '연구원',
    category: '연구·과학',
    description: '연구소와 기업에서 새로운 기술을 연구한다. 높은 지능이 필요하다.',
    minAge: 22,
    education: 'university',
    abilities: { intelligence: 70, technical: 55 },
    salaryMonthly: 3_800_000,
    workStart: 9,
    workEnd: 18,
    workDays: [1, 2, 3, 4, 5],
    workplace: 'office',
    industries: ['연구·과학', '바이오', '반도체', 'IT', '의료'],
    levels: [
      { title: '연구원', salaryMultiplier: 0.8, monthsRequired: 0 },
      { title: '선임 연구원', salaryMultiplier: 1.0, monthsRequired: 24 },
      { title: '책임 연구원', salaryMultiplier: 1.4, monthsRequired: 72 },
      { title: '수석 연구원', salaryMultiplier: 1.9, monthsRequired: 144 },
    ],
  },
  {
    id: 'delivery_driver',
    title: '물류·택배 기사',
    category: '물류·운송',
    description: '택배와 물류를 운송한다. 체력이 중요하고 아직 학력 조건이 낮다.',
    minAge: 19,
    education: 'high',
    abilities: { stamina: 50, health: 45 },
    salaryMonthly: 2_800_000,
    workStart: 8,
    workEnd: 17,
    workDays: [1, 2, 3, 4, 5, 6],
    workplace: 'community',
    levels: [
      { title: '택배 기사', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '베테랑 기사', salaryMultiplier: 1.2, monthsRequired: 24 },
      { title: '물류 팀장', salaryMultiplier: 1.55, monthsRequired: 72 },
    ],
  },
  {
    id: 'self_employed',
    title: '자영업자',
    category: '사업',
    description: '가게를 차려 직접 운영한다. 사회성과 자신감이 필요하다.',
    minAge: 22,
    education: 'high',
    abilities: { social: 50, confidence: 50, resilience: 45 },
    salaryMonthly: 3_000_000,
    workStart: 9,
    workEnd: 19,
    workDays: [1, 2, 3, 4, 5, 6],
    workplace: 'market',
    levels: [
      { title: '점주', salaryMultiplier: 1.0, monthsRequired: 0 },
      { title: '동네 가게 사장', salaryMultiplier: 1.35, monthsRequired: 36 },
      { title: '프랜차이즈 대표', salaryMultiplier: 1.9, monthsRequired: 120 },
    ],
  },
];

export function getJob(id: string | null | undefined): JobDefinition | undefined {
  if (!id) return undefined;
  return JOBS.find((job) => job.id === id);
}

/** 아르바이트 목록 */
export interface PartTimeJob {
  id: string;
  title: string;
  description: string;
  minAge: number;
  minutes: number;
  hourlyWage: number;
  abilities?: Partial<Record<AbilityKey, number>>;
  workplace: PlaceType;
  skill: 'social' | 'work' | 'study' | 'cooking' | 'exercise';
}

export const PART_TIME_JOBS: PartTimeJob[] = [
  {
    id: 'convenience',
    title: '편의점 아르바이트',
    description: '계산과 진열, 매장 정리를 한다.',
    minAge: 16,
    minutes: 240,
    hourlyWage: 11_000,
    workplace: 'market',
    skill: 'work',
  },
  {
    id: 'cafe',
    title: '카페 아르바이트',
    description: '음료를 만들고 손님을 응대한다.',
    minAge: 17,
    minutes: 240,
    hourlyWage: 12_000,
    abilities: { social: 25 },
    workplace: 'cafe',
    skill: 'social',
  },
  {
    id: 'event_staff',
    title: '행사 스태프',
    description: '축제와 행사장을 꾸리고 안내한다.',
    minAge: 18,
    minutes: 300,
    hourlyWage: 12_000,
    abilities: { social: 30, stamina: 30 },
    workplace: 'community',
    skill: 'social',
  },
  {
    id: 'delivery_part',
    title: '배달 아르바이트',
    description: '음식과 소포를 오토바이로 배달한다.',
    minAge: 18,
    minutes: 180,
    hourlyWage: 17_000,
    abilities: { stamina: 40 },
    workplace: 'community',
    skill: 'work',
  },
  {
    id: 'tutor',
    title: '과외 아르바이트',
    description: '학생을 가르친다. 지능이 높아야 한다.',
    minAge: 19,
    minutes: 120,
    hourlyWage: 24_000,
    abilities: { intelligence: 65 },
    workplace: 'home',
    skill: 'study',
  },
];

export function getPartTimeJob(id: string): PartTimeJob | undefined {
  return PART_TIME_JOBS.find((job) => job.id === id);
}
