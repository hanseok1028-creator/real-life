import type { Goal } from '../types/game';

/** 선택 가능한 꿈/목표 목록 — Status 화면에서 추가할 수 있다 */
export const GOAL_CATALOG: Goal[] = [
  { id: 'graduate_university', title: '대학 졸업하기', description: '대학교에 진학해 학위를 얻는다', done: false },
  { id: 'first_job', title: '첫 직장 구하기', description: '정규직으로 취업한다', done: false },
  { id: 'independent', title: '부모님에게서 독립하기', description: '월세라도 내 이름의 집에서 산다', done: false },
  { id: 'own_home', title: '내 집 마련하기', description: '내 이름의 집을 산다', done: false },
  { id: 'own_car', title: '내 차 마련하기', description: '자동차를 산다', done: false },
  { id: 'savings_1000', title: '저축 1,000만 원 모으기', description: '예금 잔액 1,000만 원을 만든다', done: false },
  { id: 'travel_3_regions', title: '국내 3개 지역 여행하기', description: '출생지 말고 3곳을 여행한다', done: false },
  { id: 'travel_abroad', title: '해외여행 가기', description: '제주도 밖? 일단 제주 여행으로 대신한다', done: false },
  { id: 'marriage', title: '좋은 사람과 결혼하기', description: '연인과 결혼한다', done: false },
  { id: 'child', title: '자녀 키우기', description: '아이를 얻고 잘 키운다', done: false },
  { id: 'expert', title: '능력치 80 이상 만들기', description: '핵심 능력치 하나를 80 이상으로 키운다', done: false },
  { id: 'long_life', title: '건강하게 오래 살기', description: '노년까지 건강을 유지한다', done: false },
  { id: 'fame', title: '평판 높이기', description: '사회적 평판 70을 넘긴다', done: false },
  { id: 'debt_free', title: '빚 없이 살기', description: '대출을 모두 갚고 자산을 모은다', done: false },
];

export function createGoal(id: string): Goal | null {
  const found = GOAL_CATALOG.find((goal) => goal.id === id);
  return found ? { ...found } : null;
}
