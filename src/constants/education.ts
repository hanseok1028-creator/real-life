import type { SchoolLevel } from '../types/game';

export const SCHOOL_LEVEL_LABEL: Record<SchoolLevel, string> = {
  elementary: '초등학교',
  middle: '중학교',
  high: '고등학교',
  university: '대학교',
};

export const SCHOOL_LEVEL_RANK: Record<SchoolLevel | 'none', number> = {
  none: 0,
  elementary: 1,
  middle: 2,
  high: 3,
  university: 4,
};

export const SCHOOL_YEARS: Record<SchoolLevel, number> = {
  elementary: 6,
  middle: 3,
  high: 3,
  university: 4,
};

export const UNIVERSITY_TUITION: Record<string, number> = {
  컴퓨터공학: 4_800_000,
  경영학: 4_200_000,
  의예과: 6_500_000,
  간호학: 4_400_000,
  국어국문학: 3_600_000,
  심리학: 4_000_000,
  디자인학: 4_500_000,
  기계공학: 4_700_000,
  교육학: 3_800_000,
  경제학: 4_100_000,
  미디어커뮤니케이션: 4_200_000,
  체육학: 3_900_000,
};

export const CERTIFICATIONS: { id: string; label: string; cost: number; minutes: number; minAge: number; ability: string; requirement: number }[] = [
  { id: 'computer', label: '컴퓨터활용능력', cost: 30_000, minutes: 180, minAge: 15, ability: 'technical', requirement: 35 },
  { id: 'english', label: '영어능력시험', cost: 60_000, minutes: 180, minAge: 15, ability: 'intelligence', requirement: 45 },
  { id: 'driver', label: '운전면허', cost: 150_000, minutes: 300, minAge: 18, ability: 'technical', requirement: 30 },
  { id: 'cook', label: '조리기능사', cost: 80_000, minutes: 240, minAge: 18, ability: 'technical', requirement: 40 },
  { id: 'cpa', label: '공인회계사', cost: 200_000, minutes: 600, minAge: 20, ability: 'intelligence', requirement: 75 },
];
