import type { PlaceDefinition, PlaceType } from '../types/game';

/** 지역 공통 장소 — 각 장소에서 할 수 있는 행동이 다르다 */
export const PLACES: PlaceDefinition[] = [
  { id: 'home', name: '우리 집', icon: '🏠', description: '잠을 자고 식사하고 가족과 시간을 보내는 곳' },
  { id: 'school', name: '학교', icon: '🏫', description: '수업을 듣고 친구를 만들고 시험을 보는 곳' },
  { id: 'work', name: '직장', icon: '🏢', description: '출근해서 일하는 곳' },
  { id: 'office', name: '사무실', icon: '🏢', description: '회사 사무실 — 출근과 업무를 본다' },
  { id: 'hospital', name: '병원', icon: '🏥', description: '진료와 건강검진을 받는 곳' },
  { id: 'market', name: '마트·상가', icon: '🛒', description: '장을 보고 아르바이트를 하거나 가게를 차리는 곳' },
  { id: 'park', name: '공원', icon: '🌳', description: '산책하고 운동하며 쉬는 곳' },
  { id: 'gym', name: '헬스장', icon: '🏋️', description: '체력과 건강을 단련하는 곳' },
  { id: 'library', name: '도서관', icon: '📚', description: '조용히 공부하고 책을 읽는 곳' },
  { id: 'cafe', name: '카페', icon: '☕', description: '음료를 마시며 쉬거나 아르바이트를 하는 곳' },
  { id: 'bank', name: '은행', icon: '🏦', description: '예금·대출·저축을 관리하는 곳' },
  { id: 'studio', name: '스튜디오', icon: '🎨', description: '디자인과 창작 작업을 하는 곳' },
  { id: 'community', name: '주민센터·문화센터', icon: '🏛️', description: '봉사활동과 행사, 공공 업무를 보는 곳' },
];

export function getPlace(id: PlaceType): PlaceDefinition {
  const found = PLACES.find((place) => place.id === id);
  if (!found) return PLACES[0];
  return found;
}
