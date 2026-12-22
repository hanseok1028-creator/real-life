import type { ActionCategory, PlaceType, World } from '../types/game';
import {
  addDiary,
  addExperience,
  addSkill,
  adjustRelation,
  addMemory,
  clamp100,
  formatManWon,
  formatWon,
  logTimeline,
  updateMood,
  updateReputation,
} from './core';
import { payFromAssets } from './economy';
import {
  attendSchoolClass,
  attendUniversityLecture,
  createClassmateFriend,
  doHomework,
  isSchoolDay,
  studySession,
  takeExam,
  takeUniversityEntranceExam,
} from './education';
import { getJob, getPartTimeJob, PART_TIME_JOBS } from '../constants/jobs';
import { isWorkDayToday, partTimeRequirementCheck, workPartTime, workShift, workOvertime } from './career';
import { rngFromWorld, saveRng } from './rng';
import { currentSemester, dayIndex, getAge } from './time';
import { getRegion } from '../constants/regions';

export interface ActionView {
  id: string;
  label: string;
  icon: string;
  category: ActionCategory;
  minutes: number;
  description: string;
  available: boolean;
  reason?: string;
  place?: PlaceType;
  featured?: boolean;
  cost?: number;
}

function makeAction(view: Omit<ActionView, 'available'> & { reason?: string }): ActionView {
  return { ...view, available: !view.reason };
}

export function getActions(world: World): ActionView[] {
  const p = world.player;
  const age = getAge(p.birthDate, world.time);
  const hour = world.time.hour;
  const student = p.education.current;
  const job = getJob(p.career.jobId);
  const actions: ActionView[] = [];

  /* ---------- 기본 생활 ---------- */
  actions.push(
    makeAction({
      id: 'feed',
      label: age < 3 ? '수유·이유식 먹기' : age < 7 ? '간식·밥 먹기' : '식사하기',
      icon: age < 3 ? '🍼' : '🍚',
      category: 'basic',
      minutes: 30,
      description: age < 3 ? '부모님이 먹여 주신다' : '배고픔을 해소한다 (+45)',
      featured: true,
    }),
  );

  const isNightSleep = hour >= 20 || hour < 5;
  const sleepMinutes = age < 3 ? 180 : isNightSleep ? 480 : 120;
  actions.push(
    makeAction({
      id: 'sleep',
      label: isNightSleep ? '푹 자기 (8시간)' : age < 7 ? '낮잠 자기' : '짧게 낮잠 자기',
      icon: '😴',
      category: 'basic',
      minutes: sleepMinutes,
      description: '체력을 회복하고 스트레스를 푼다',
      featured: true,
    }),
  );

  actions.push(
    makeAction({
      id: 'rest',
      label: '휴식하기',
      icon: '🛋️',
      category: 'basic',
      minutes: 30,
      description: '스트레스 -8, 기분 +3',
      featured: p.emotion.stress >= 60,
    }),
  );

  actions.push(
    makeAction({
      id: 'wash',
      label: age < 7 ? '목욕하기' : '씻기',
      icon: '🛁',
      category: 'basic',
      minutes: 30,
      description: '청결을 유지하고 기분을 상쾌하게 한다',
    }),
  );

  if (age < 7) {
    actions.push(
      makeAction({
        id: 'play_parent',
        label: '부모님과 놀기',
        icon: '🧸',
        category: 'care',
        minutes: 60,
        description: '기분 +8, 사회성 상승, 부모 관계 상승',
        featured: true,
      }),
    );
  }

  actions.push(
    makeAction({
      id: 'play',
      label: age < 19 ? '놀기·게임' : '게임·취미 휴식',
      icon: '🎮',
      category: 'hobby',
      minutes: 60,
      description: '기분 +6, 스트레스 -6',
      featured: age >= 3 && age < 19,
    }),
  );

  /* ---------- 어린이집 · 학교 ---------- */
  if (age >= 3 && age <= 6) {
    const canKindergarten = isSchoolDay(world) && hour >= 7 && hour < 11;
    actions.push(
      makeAction({
        id: 'kindergarten',
        label: '유치원 가기',
        icon: '🧒',
        category: 'study',
        minutes: 240,
        description: '사회성·기술 능력 상승, 친구와 놀고 배운다',
        featured: canKindergarten,
        reason: canKindergarten ? undefined : '유치원은 평일 오전(7~11시)에 갑니다',
      }),
    );
  }

  if (student && student.level !== 'university') {
    const canClass = isSchoolDay(world) && hour >= 7 && hour < 15;
    actions.push(
      makeAction({
        id: 'school_class',
        label: '수업 듣기',
        icon: '🏫',
        category: 'study',
        minutes: 240,
        place: 'school',
        description: '출석·성적 상승, 지능·학습 숙련도 상승',
        featured: canClass,
        reason: canClass ? undefined : '수업은 평일 7~15시에 있습니다',
      }),
    );
    actions.push(
      makeAction({
        id: 'homework',
        label: '숙제하기',
        icon: '📝',
        category: 'study',
        minutes: 30,
        description: '성적 +1.5, 학습 숙련도 상승',
      }),
    );
  }
  if (student && student.level === 'university') {
    const canLecture = isSchoolDay(world) && hour >= 8 && hour < 18;
    actions.push(
      makeAction({
        id: 'lecture',
        label: '대학 강의 듣기',
        icon: '🎓',
        category: 'study',
        minutes: 180,
        place: 'school',
        description: '출석·학점 상승, 전공 지식 습득',
        featured: canLecture,
        reason: canLecture ? undefined : '강의는 평일 8~18시에 있습니다',
      }),
    );
  }

  if (age >= 7) {
    actions.push(
      makeAction({
        id: 'study',
        label: '공부하기',
        icon: '📖',
        category: 'study',
        minutes: 60,
        description: '지능·학습 숙련도 상승, 성적 상승 (도서관에서 더 효과적)',
        featured: age >= 7,
      }),
      makeAction({
        id: 'read',
        label: '독서하기',
        icon: '📚',
        category: 'study',
        minutes: 45,
        description: '지능 +0.4, 학습 숙련도 상승, 스트레스 -3',
      }),
    );
  }

  if (student && p.lastExamSeason !== currentSemester(world.time)) {
    actions.push(
      makeAction({
        id: 'exam',
        label: student.level === 'university' ? '학기 시험 응시' : '중간·기말고사 응시',
        icon: '✏️',
        category: 'study',
        minutes: 90,
        description: '이번 학기 시험을 치른다 (학기당 1회)',
        featured: true,
      }),
    );
  }

  if (age >= 18 && age <= 26 && !student && p.education.highest === 'high' && !p.education.universityGraduated && world.flags.entranceExamYear !== world.time.year) {
    actions.push(
      makeAction({
        id: 'entrance_exam',
        label: '대학 입시 응시',
        icon: '🎓',
        category: 'study',
        minutes: 180,
        description: '입시를 치러 대학교에 진학한다',
        featured: true,
      }),
    );
  }

  if (age >= 7) {
    const friends = Object.values(world.npcs).filter((npc) => npc.kind === 'friend' && npc.alive).length;
    actions.push(
      makeAction({
        id: 'make_friend',
        label: '친구 만들기',
        icon: '🤝',
        category: 'social',
        minutes: 60,
        description: '학교·동네에서 새 친구를 사귄다',
        featured: friends < 4 && age >= 7 && age <= 30,
        reason: friends >= 12 ? '이미 친구가 많습니다' : undefined,
      }),
    );
  }

  /* ---------- 운동 · 취미 · 생활 ---------- */
  if (age >= 7) {
    actions.push(
      makeAction({
        id: 'exercise',
        label: '운동하기',
        icon: '🏃',
        category: 'health',
        minutes: 45,
        description: '체력·건강 상승, 스트레스 -6 (헬스장에서 더 효과적)',
        featured: true,
      }),
      makeAction({
        id: 'walk',
        label: '산책하기',
        icon: '🚶',
        category: 'health',
        minutes: 30,
        description: '기분 +4, 스트레스 -4',
      }),
      makeAction({
        id: 'hobby_music',
        label: '음악 연주·노래',
        icon: '🎵',
        category: 'hobby',
        minutes: 60,
        description: '외모·자신감 상승, 음악 숙련도 상승',
      }),
      makeAction({
        id: 'hobby_art',
        label: '그림·디자인',
        icon: '🎨',
        category: 'hobby',
        minutes: 60,
        description: '외모·기술 능력 상승, 미술 숙련도 상승',
      }),
      makeAction({
        id: 'hobby_coding',
        label: '코딩·컴퓨터',
        icon: '💻',
        category: 'hobby',
        minutes: 60,
        description: '기술 능력·지능 상승, 코딩 숙련도 상승',
      }),
      makeAction({
        id: 'hobby_cooking',
        label: '요리하기',
        icon: '🍳',
        category: 'hobby',
        minutes: 60,
        description: '기술 능력·건강 상승, 요리 숙련도 상승',
      }),
      makeAction({
        id: 'clean_house',
        label: '집안일 돕기',
        icon: '🧹',
        category: 'care',
        minutes: 45,
        place: 'home',
        description: '가족 관계 상승, 요리 숙련도 상승',
      }),
      makeAction({
        id: 'write_diary',
        label: '일기 쓰기',
        icon: '📔',
        category: 'life',
        minutes: 15,
        description: '오늘을 일기로 남긴다. 회복력 +0.2',
      }),
    );
  }

  if (age >= 13) {
    actions.push(
      makeAction({
        id: 'volunteer',
        label: '봉사활동',
        icon: '🤲',
        category: 'social',
        minutes: 120,
        place: 'community',
        description: '평판 상승, 사회성 상승, 기분 +4',
      }),
    );
  }

  /* ---------- 병원 ---------- */
  actions.push(
    makeAction({
      id: 'hospital',
      label: '병원 진료',
      icon: '🏥',
      category: 'health',
      minutes: 60,
      place: 'hospital',
      cost: 5_000,
      description: '건강 회복, 병환 치료 (진료비 5,000원)',
      featured: p.abilities.health < 45 || p.healthConditions.length > 0,
      reason: p.money + p.savings < 5_000 ? '진료비 5,000원이 부족합니다' : undefined,
    }),
  );
  if (age >= 20) {
    actions.push(
      makeAction({
        id: 'checkup',
        label: '건강검진',
        icon: '🩺',
        category: 'health',
        minutes: 90,
        place: 'hospital',
        cost: 100_000,
        description: '건강 상태를 점검한다 (10만 원)',
        reason: p.money + p.savings < 100_000 ? '검진비 10만 원이 부족합니다' : undefined,
      }),
    );
  }

  /* ---------- 아르바이트 · 직장 ---------- */
  if (age >= 16 && !world.ending) {
    for (const partJob of PART_TIME_JOBS) {
      const check = partTimeRequirementCheck(world, partJob);
      const alreadyToday = world.flags.lastPartTimeDay === dayIndex(world.time) && world.flags.lastPartTimeJob === partJob.id;
      const done = p.career.partTimeHistory[partJob.id] ?? 0;
      actions.push(
        makeAction({
          id: `parttime_${partJob.id}`,
          label: partJob.title,
          icon: partJob.id === 'tutor' ? '📚' : partJob.id === 'delivery_part' ? '🛵' : '💼',
          category: 'work',
          minutes: partJob.minutes,
          place: partJob.workplace,
          description: `${partJob.description} (시급 ${formatWon(partJob.hourlyWage)})${done > 0 ? ` · 지금까지 ${done}회` : ''}`,
          featured: check.eligible && age >= 16 && age <= 26 && p.money < 100_000,
          reason: alreadyToday ? '오늘은 이미 이 알바를 했습니다' : !check.eligible ? check.reasons.join(', ') : hour < 7 || hour + partJob.minutes / 60 > 23 ? '7시~23시 사이에만 가능' : undefined,
        }),
      );
    }
  }

  if (p.career.status === 'employed' && job) {
    const workDay = isWorkDayToday(world);
    const workedToday = world.flags.lastWorkDay === dayIndex(world.time);
    const inTime = hour >= job.workStart - 1 && hour < job.workStart + 4;
    const workMinutes = (job.workEnd - job.workStart) * 60;
    actions.push(
      makeAction({
        id: 'work',
        label: '출근하기',
        icon: '💼',
        category: 'work',
        minutes: workMinutes,
        place: job.workplace,
        description: `${job.workStart}:00~${job.workEnd}:00 근무 — 업무 성과 상승, 월급은 25일에 지급`,
        featured: workDay && inTime && !workedToday,
        reason: !workDay ? '오늘은 출근일이 아닙니다' : workedToday ? '오늘은 이미 출근했습니다' : !inTime ? `출근 시간은 ${job.workStart}~${job.workStart + 3}시입니다` : undefined,
      }),
      makeAction({
        id: 'overtime',
        label: '야근하기',
        icon: '🌙',
        category: 'work',
        minutes: 120,
        place: job.workplace,
        description: '2시간 야근 — 야근 수당 지급, 스트레스 상승',
        reason: !workedToday ? '먼저 출근해야 야근할 수 있습니다' : world.flags.lastOvertimeDay === dayIndex(world.time) ? '오늘은 이미 야근했습니다' : undefined,
      }),
    );
  }

  /* ---------- 신생아(0세) 돌봄·성장 행동 ---------- */
  if (age <= 0) {
    actions.push(
      makeAction({ id: 'baby_babble', label: '옹알이하기', icon: '👶', category: 'care', minutes: 10, featured: true, description: '기분 +4, 사회성 상승, 부모가 응애응애에 반갑게 답해 준다' }),
      makeAction({ id: 'baby_hug', label: '엄마/아빠한테 안기기', icon: '🤗', category: 'care', minutes: 15, featured: true, description: '기분 +6, 스트레스 -4, 부모 친밀도 상승' }),
      makeAction({ id: 'baby_cry_hungry', label: '배고프다고 울기', icon: '😢', category: 'basic', minutes: 10, featured: true, description: '부모가 분유를 물려 배고픔 해소 (+30)' }),
      makeAction({ id: 'baby_tummy', label: '뒤집기 연습', icon: '🔄', category: 'health', minutes: 15, description: '체력·건강 상승, 성장 경험' }),
      makeAction({ id: 'baby_mobile', label: '모빌 쳐다보기', icon: '🎠', category: 'hobby', minutes: 10, featured: true, description: '지능 상승, 기분 +4' }),
      makeAction({ id: 'baby_finger', label: '손가락 잡기', icon: '👆', category: 'care', minutes: 10, description: '사회성 상승, 부모 친밀도 상승' }),
      makeAction({ id: 'baby_pacifier', label: '쪽쪽이 물기', icon: '🍼', category: 'basic', minutes: 10, description: '기분 +5, 스트레스 -3' }),
    );
  }

  /* ---------- 유아(1~6세) 놀이·성장 행동 ---------- */
  if (age >= 1 && age <= 6) {
    actions.push(
      makeAction({ id: 'toddle_walk', label: '걸음마 연습', icon: '👣', category: 'health', minutes: 20, featured: true, description: '체력·건강 상승, 기분 +3' }),
      makeAction({ id: 'block_stack', label: '블록 쌓기', icon: '🧱', category: 'hobby', minutes: 30, featured: true, description: '지능·기술 상승, 기분 +4' }),
      makeAction({ id: 'picture_book', label: '그림책 보기', icon: '📖', category: 'study', minutes: 20, featured: true, description: '지능·사회성 상승, 기분 +2' }),
      makeAction({ id: 'mimic_parent', label: '엄마 따라 말하기', icon: '🗣️', category: 'study', minutes: 15, description: '사회성·지능 상승, 부모 친밀도 상승' }),
      makeAction({ id: 'doodle', label: '낙서하기', icon: '🖍️', category: 'hobby', minutes: 20, description: '기술·미술 숙련도 상승, 기분 +4' }),
      makeAction({ id: 'ask_snack', label: '간식 조르기', icon: '🍪', category: 'care', minutes: 10, description: '배고픔 +20, 기분 +4, 부모 친밀도 상승' }),
      makeAction({ id: 'doll_play', label: '인형이랑 놀기', icon: '🧸', category: 'hobby', minutes: 30, description: '기분 +5, 사회성 상승, 스트레스 -3' }),
      makeAction({ id: 'playground', label: '놀이터 가기', icon: '🛝', category: 'social', minutes: 60, place: 'park', featured: true, description: '기분 +7, 사회성·체력 상승 (공원으로 이동)' }),
    );
  }

  /* ---------- 아동(3~12세) 놀이·학교 밖 활동 ---------- */
  if (age >= 3 && age <= 12) {
    actions.push(
      makeAction({ id: 'tag_game', label: '친구랑 술래잡기', icon: '🏃', category: 'social', minutes: 45, featured: true, description: '기분 +6, 사회성·체력 상승' }),
      makeAction({ id: 'cartoons', label: '만화 보기', icon: '📺', category: 'hobby', minutes: 30, featured: true, description: '기분 +5, 스트레스 -4' }),
      makeAction({
        id: 'stationery_draw',
        label: '문방구 뽑기',
        icon: '🎁',
        category: 'hobby',
        minutes: 15,
        cost: 1_000,
        description: '설레는 랜덤 뽑기 (1,000원)',
        reason: p.money + p.savings < 1_000 ? '용돈 1,000원이 부족합니다' : undefined,
      }),
      makeAction({ id: 'dictation', label: '받아쓰기 연습', icon: '✏️', category: 'study', minutes: 20, description: '학습 숙련도·지능 상승' }),
      makeAction({ id: 'learn_bike', label: '자전거 배우기', icon: '🚲', category: 'health', minutes: 45, featured: true, description: '체력·자신감 상승, 기분 +5' }),
      makeAction({ id: 'ask_allowance', label: '용돈 조르기', icon: '💰', category: 'money', minutes: 10, description: '부모님께 용돈 1,000원을 받는다' }),
      makeAction({ id: 'console_game', label: '게임기 하기', icon: '🕹️', category: 'hobby', minutes: 45, featured: true, description: '기분 +8, 스트레스 -6, 기술 상승' }),
      makeAction({ id: 'origami', label: '종이접기', icon: '🦢', category: 'hobby', minutes: 25, description: '기술·미술 숙련도 상승, 기분 +4' }),
    );
  }

  /* ---------- 청소년 이상 일상·취미·성장 행동 ---------- */
  if (age >= 7) {
    actions.push(
      makeAction({ id: 'stretch', label: '스트레칭', icon: '🧘', category: 'health', minutes: 15, description: '체력·건강 상승, 스트레스 -4' }),
      makeAction({ id: 'watch_shorts', label: '유튜브·쇼츠 보기', icon: '▶️', category: 'hobby', minutes: 30, featured: true, description: '기분 +5, 스트레스 -5' }),
      makeAction({ id: 'gossip_friend', label: '친구한테 썰 풀기', icon: '📣', category: 'social', minutes: 20, featured: true, description: '친구 친밀도 상승, 기분 +4' }),
      makeAction({
        id: 'cinema',
        label: '영화 보기',
        icon: '🎬',
        category: 'hobby',
        minutes: 120,
        place: 'market',
        cost: 12_000,
        featured: true, description: '기분 +8, 스트레스 -8 (12,000원)',
        reason: p.money + p.savings < 12_000 ? '영화 관람료 12,000원이 부족합니다' : undefined,
      }),
      makeAction({ id: 'family_check', label: '가족한테 안부 묻기', icon: '📞', category: 'social', minutes: 15, description: '가족 친밀도 상승, 기분 +3' }),
      makeAction({ id: 'home_organize', label: '방 정리하기', icon: '🧹', category: 'life', minutes: 30, place: 'home', description: '청결 +15, 스트레스 -3, 기분 +2' }),
      makeAction({ id: 'library_focus', label: '도서관에서 집중 공부', icon: '📚', category: 'study', minutes: 90, place: 'library', description: '지능·학습 숙련도 상승 (도서관으로 이동)' }),
      makeAction({ id: 'park_jog', label: '공원 달리기', icon: '🏞️', category: 'health', minutes: 30, place: 'park', description: '체력·건강 상승, 스트레스 -5 (공원으로 이동)' }),
    );
  }

  if (age >= 13) {
    actions.push(
      makeAction({ id: 'self_study', label: '독학하기', icon: '🧠', category: 'study', minutes: 60, featured: true, description: '지능·학습 숙련도 상승' }),
      makeAction({ id: 'sns_post', label: 'SNS 올리기', icon: '📱', category: 'social', minutes: 20, featured: true, description: '평판·자신감 상승, 기분 +4' }),
      makeAction({ id: 'running', label: '러닝하기', icon: '🏃‍♂️', category: 'health', minutes: 40, featured: true, description: '체력·건강 상승, 스트레스 -7' }),
      makeAction({
        id: 'cook_meal',
        label: '집밥 요리하기',
        icon: '🍲',
        category: 'hobby',
        minutes: 50,
        cost: 5_000,
        featured: true, description: '배고픔 +40, 요리 숙련도 상승 (5,000원)',
        reason: p.money + p.savings < 5_000 ? '재료비 5,000원이 부족합니다' : undefined,
      }),
      makeAction({
        id: 'karaoke',
        label: '노래방 가기',
        icon: '🎤',
        category: 'hobby',
        minutes: 90,
        cost: 10_000,
        featured: true, description: '기분 +10, 스트레스 -10 (10,000원)',
        reason: p.money + p.savings < 10_000 ? '노래방비 10,000원이 부족합니다' : undefined,
      }),
      makeAction({ id: 'used_trade', label: '중고거래하기', icon: '📦', category: 'money', minutes: 30, featured: true, description: '안 쓰는 물건을 팔아 3,000원을 번다' }),
      makeAction({
        id: 'cafe_time',
        label: '카페에서 여유 즐기기',
        icon: '☕',
        category: 'hobby',
        minutes: 40,
        place: 'cafe',
        cost: 5_000,
        description: '기분 +6, 스트레스 -6 (5,000원)',
        reason: p.money + p.savings < 5_000 ? '음료값 5,000원이 부족합니다' : undefined,
      }),
      makeAction({ id: 'gym_workout', label: '헬스장 개인 운동', icon: '🏋️', category: 'health', minutes: 60, place: 'gym', description: '체력·건강 대폭 상승, 스트레스 -8 (헬스장으로 이동)' }),
      makeAction({ id: 'walk_think', label: '산책하며 생각 정리', icon: '🌳', category: 'health', minutes: 30, description: '스트레스 -8, 회복력 상승, 기분 +4' }),
    );
  }

  if (age >= 19) {
    actions.push(
      makeAction({ id: 'invest_study', label: '투자 공부하기', icon: '📈', category: 'money', minutes: 45, description: '재테크 숙련도·지능 상승' }),
    );
  }

  /* ---------- 특수 행동 ---------- */
  actions.push(
    makeAction({
      id: 'date_idea',
      label: '오늘 하루 기록하기',
      icon: '🌟',
      category: 'life',
      minutes: 5,
      description: '지금까지의 인생을 일기로 정리한다',
      reason: age < 5 ? '5세부터 가능합니다' : undefined,
    }),
  );

  return actions;
}

export interface ActionExecutionResult {
  ok: boolean;
  message: string;
  minutes: number;
}

/** 시간 진행은 호출부(context)에서 minutes만큼 advanceTime으로 처리한다 */
export function executeAction(world: World, actionId: string): ActionExecutionResult {
  if (world.ending || !world.player.alive) {
    return { ok: false, message: '인생이 마무리되었습니다. 새 인생을 시작하거나 저장한 기록을 불러와 주세요.', minutes: 0 };
  }
  const action = getActions(world).find((item) => item.id === actionId);
  if (!action) return { ok: false, message: '알 수 없는 행동입니다.', minutes: 0 };
  if (!action.available) return { ok: false, message: action.reason ?? '지금은 할 수 없습니다.', minutes: 0 };

  const p = world.player;
  const age = getAge(p.birthDate, world.time);
  const region = getRegion(p.regionId);
  let message = action.label;
  let minutes = action.minutes;

  switch (actionId) {
    case 'feed': {
      p.needs.hunger = clamp100(p.needs.hunger + 45);
      updateMood(world, 2, -1);
      if (age < 3) {
        adjustRelation(world, 'parent_mother', { intimacy: 1 }, { text: '어머니가 우유를 먹여 주셨다.', weight: 1 });
        adjustRelation(world, 'parent_father', { intimacy: 1 });
      }
      message = age < 3 ? '부모님이 먹여 주셔서 배가 불렀습니다.' : '든든하게 식사를 마쳤습니다.';
      break;
    }
    case 'sleep': {
      p.needs.energy = clamp100(p.needs.energy + 100);
      p.needs.hunger = clamp100(p.needs.hunger - 18);
      p.emotion.stress = clamp100(p.emotion.stress - 15);
      p.emotion.mood = clamp100(p.emotion.mood + 4);
      p.abilities.health = clamp100(p.abilities.health + 0.3);
      message = minutes >= 480 ? '푹 잤습니다. 개운합니다.' : '낮잠을 자고 일어났습니다.';
      break;
    }
    case 'rest': {
      p.emotion.stress = clamp100(p.emotion.stress - 8);
      updateMood(world, 3, 0);
      p.needs.energy = clamp100(p.needs.energy + 8);
      break;
    }
    case 'wash': {
      p.needs.cleanliness = 100;
      updateMood(world, 3, -2);
      message = age < 7 ? '목욕하고 뽀송뽀송해졌습니다.' : '씻고 나니 기분이 상쾌합니다.';
      break;
    }
    case 'play_parent': {
      updateMood(world, 8, -4);
      p.abilities.social = clamp100(p.abilities.social + 0.6);
      p.abilities.confidence = clamp100(p.abilities.confidence + 0.3);
      p.needs.energy = clamp100(p.needs.energy - 5);
      for (const npc of Object.values(world.npcs)) {
        if (npc.kind === 'parent' && npc.alive) adjustRelation(world, npc.id, { intimacy: 2 }, { text: `함께 놀아 주셨다. 정말 즐거웠다.`, weight: 1 });
      }
      addExperience(world, 'play_parent', '부모와 놀기');
      message = '부모님과 신나게 놀았습니다.';
      break;
    }
    case 'play': {
      updateMood(world, 6, -6);
      p.abilities.social = clamp100(p.abilities.social + 0.2);
      if (age < 19) addSkill(world, 'social', 1);
      p.needs.energy = clamp100(p.needs.energy - 5);
      message = age < 19 ? '친구들과 신나게 놀았습니다.' : '게임을 하며 스트레스를 풀었습니다.';
      break;
    }
    case 'kindergarten': {
      p.abilities.social = clamp100(p.abilities.social + 0.8);
      p.abilities.technical = clamp100(p.abilities.technical + 0.4);
      p.abilities.confidence = clamp100(p.abilities.confidence + 0.3);
      addSkill(world, 'art', 2);
      p.needs.energy = clamp100(p.needs.energy - 10);
      updateMood(world, 3, -1);
      addExperience(world, 'kindergarten', '유치원');
      logTimeline(world, 'school', '유치원에서 친구들과 놀고 새로운 것을 배웠다.');
      message = '유치원에서 즐거운 하루를 보냈습니다.';
      break;
    }
    case 'school_class': {
      p.placeId = 'school';
      const result = attendSchoolClass(world);
      if (!result.ok) return { ok: false, message: result.message, minutes: 0 };
      p.needs.energy = clamp100(p.needs.energy - 12);
      updateMood(world, 1, 1);
      message = result.message;
      break;
    }
    case 'homework': {
      doHomework(world);
      p.needs.energy = clamp100(p.needs.energy - 4);
      updateMood(world, -1, 1);
      message = '숙제를 끝냈습니다.';
      break;
    }
    case 'lecture': {
      p.placeId = 'school';
      const result = attendUniversityLecture(world);
      if (!result.ok) return { ok: false, message: result.message, minutes: 0 };
      p.needs.energy = clamp100(p.needs.energy - 10);
      message = result.message;
      break;
    }
    case 'study': {
      const atLibrary = p.placeId === 'library';
      const atHome = p.placeId === 'home';
      const before = p.abilities.intelligence;
      studySession(world);
      if (atLibrary || atHome) p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.3);
      if (p.placeId === 'cafe') updateMood(world, 2, -2);
      p.needs.energy = clamp100(p.needs.energy - 8);
      updateMood(world, -2, 2);
      addExperience(world, 'study', '공부하기');
      message = `공부했습니다. 지능 ${Math.round(before)} → ${Math.round(p.abilities.intelligence)}${atLibrary ? ' (도서관 보너스)' : ''}`;
      break;
    }
    case 'read': {
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.4);
      addSkill(world, 'study', 2);
      p.emotion.stress = clamp100(p.emotion.stress - 3);
      updateMood(world, 2, 0);
      addExperience(world, 'read', '독서하기');
      message = '책을 읽으며 새로운 지식을 얻었습니다.';
      break;
    }
    case 'exam': {
      const result = takeExam(world);
      if (!result.ok) return { ok: false, message: result.message, minutes: 0 };
      p.needs.energy = clamp100(p.needs.energy - 15);
      p.emotion.stress = clamp100(p.emotion.stress + 5);
      message = result.message;
      break;
    }
    case 'entrance_exam': {
      const result = takeUniversityEntranceExam(world);
      if (!result.ok) return { ok: false, message: result.message, minutes: 0 };
      p.needs.energy = clamp100(p.needs.energy - 20);
      p.emotion.stress = clamp100(p.emotion.stress + 10);
      message = result.message;
      break;
    }
    case 'make_friend': {
      const rng = rngFromWorld(world);
      const level = p.education.current?.level ?? 'elementary';
      const id = createClassmateFriend(world, rng, level === 'university' ? 'high' : level);
      saveRng(world, rng);
      const friend = world.npcs[id];
      adjustRelation(world, id, { intimacy: 6, trust: 4 }, { text: `${friend.name}와(과) 처음 인사를 나누고 친구가 되었다.`, weight: 2 });
      addMemory(world, id, '먼저 다가가 말을 걸었다.', 1);
      p.abilities.social = clamp100(p.abilities.social + 0.6);
      p.abilities.confidence = clamp100(p.abilities.confidence + 0.3);
      addSkill(world, 'social', 2);
      updateMood(world, 4, -2);
      addExperience(world, 'make_friend', '새 친구 사귀기');
      logTimeline(world, 'relation', `새 친구 ${friend.name}을(를) 사귀었다!`, `${friend.bio} · 취미: ${friend.personality.join(', ')}`);
      message = `${friend.name}와(과) 친구가 되었습니다!`;
      break;
    }
    case 'exercise': {
      const atGym = p.placeId === 'gym';
      const talent = p.talents.includes('athletic') ? 1.4 : 1;
      const bonus = atGym ? 1.25 : 1;
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.8 * talent * bonus);
      p.abilities.health = clamp100(p.abilities.health + 0.4 * bonus);
      addSkill(world, 'exercise', atGym ? 4 : 3);
      p.emotion.stress = clamp100(p.emotion.stress - 6);
      updateMood(world, 3, 0);
      p.needs.energy = clamp100(p.needs.energy - 10);
      p.needs.cleanliness = clamp100(p.needs.cleanliness - 8);
      p.needs.hunger = clamp100(p.needs.hunger - 8);
      addExperience(world, 'exercise', '운동하기');
      message = `운동했습니다. 체력 ${Math.round(p.abilities.stamina)}${atGym ? ' (헬스장 보너스)' : ''}`;
      break;
    }
    case 'walk': {
      updateMood(world, 4, -4);
      p.abilities.health = clamp100(p.abilities.health + 0.2);
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.1);
      if (world.weather.icon === 'sun') updateMood(world, 1, -1);
      if (world.weather.icon === 'rain') updateMood(world, -2, 2);
      message = `${region.environment}를 산책했습니다. (${world.weather.condition} ${world.weather.temperatureC}°)`;
      break;
    }
    case 'hobby_music': {
      p.abilities.appearance = clamp100(p.abilities.appearance + 0.5);
      p.abilities.confidence = clamp100(p.abilities.confidence + 0.7);
      addSkill(world, 'music', 4);
      updateMood(world, 5, -4);
      addExperience(world, 'hobby_music', '음악 활동');
      message = '음악을 하며 자신감이 자랐습니다.';
      break;
    }
    case 'hobby_art': {
      p.abilities.appearance = clamp100(p.abilities.appearance + 0.4);
      p.abilities.technical = clamp100(p.abilities.technical + 0.5);
      addSkill(world, 'art', 4);
      updateMood(world, 5, -4);
      addExperience(world, 'hobby_art', '미술 활동');
      message = '그림을 그리며 미적 감각을 키웠습니다.';
      break;
    }
    case 'hobby_coding': {
      p.abilities.technical = clamp100(p.abilities.technical + 0.8);
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.4);
      addSkill(world, 'coding', 4);
      updateMood(world, 4, -3);
      addExperience(world, 'hobby_coding', '코딩 활동');
      message = '코딩을 하며 기술 능력이 늘었습니다.';
      break;
    }
    case 'hobby_cooking': {
      p.abilities.technical = clamp100(p.abilities.technical + 0.4);
      p.abilities.health = clamp100(p.abilities.health + 0.3);
      addSkill(world, 'cooking', 4);
      updateMood(world, 4, -3);
      p.needs.hunger = clamp100(p.needs.hunger + 20);
      addExperience(world, 'hobby_cooking', '요리하기');
      message = '요리를 하고 맛있게 먹었습니다.';
      break;
    }
    case 'clean_house': {
      p.placeId = 'home';
      addSkill(world, 'cooking', 1);
      addSkill(world, 'work', 1);
      for (const npc of Object.values(world.npcs)) {
        if (npc.alive && npc.kind === 'parent') adjustRelation(world, npc.id, { intimacy: 2 }, { text: '집안일을 도와주었다.', weight: 1 });
        if (npc.alive && npc.kind === 'spouse') adjustRelation(world, npc.id, { intimacy: 2 }, { text: '집안일을 함께 했다.', weight: 1 });
      }
      p.needs.cleanliness = clamp100(p.needs.cleanliness + 15);
      updateMood(world, 1, -2);
      message = '집안일을 도왔습니다.';
      break;
    }
    case 'write_diary': {
      const lines = [
        `오늘은 ${formatManWon(p.money)}을 가지고 ${region.shortName}에서 하루를 보냈다.`,
        p.education.current ? `${p.education.current.name} 생활이 이어지고 있다.` : p.career.status === 'employed' ? `${p.career.company}에서 일하는 하루였다.` : '특별한 일정 없이 나만의 시간을 보냈다.',
        `기분은 ${p.emotion.label}, 스트레스는 ${Math.round(p.emotion.stress)} 정도.`,
      ];
      addDiary(world, `${world.time.month}월 ${world.time.day}일의 일기`, lines.join(' '));
      p.abilities.resilience = clamp100(p.abilities.resilience + 0.2);
      updateMood(world, 2, -2);
      addExperience(world, 'write_diary', '일기 쓰기');
      message = '오늘 하루를 일기로 남겼습니다.';
      break;
    }
    case 'volunteer': {
      p.placeId = 'community';
      updateReputation(world, 2);
      p.abilities.social = clamp100(p.abilities.social + 0.5);
      p.abilities.resilience = clamp100(p.abilities.resilience + 0.3);
      addSkill(world, 'social', 3);
      updateMood(world, 4, -3);
      p.needs.energy = clamp100(p.needs.energy - 10);
      addExperience(world, 'volunteer', '봉사활동');
      logTimeline(world, 'event', '주민센터에서 봉사활동을 했다.', `평판 ${p.reputation.score} · ${p.reputation.label}`);
      message = '봉사활동으로 마음이 뿌듯해졌습니다.';
      break;
    }
    case 'hospital': {
      p.placeId = 'hospital';
      payFromAssets(world, 5_000);
      p.totalSpent += 5_000;
      p.abilities.health = clamp100(p.abilities.health + 4);
      if (p.healthConditions.length > 0 && Math.random() < 0.5) {
        const cured = p.healthConditions.shift();
        message = `진료를 받고 ${cured}이(가) 많이 좋아졌습니다. (건강 ${Math.round(p.abilities.health)})`;
      } else {
        message = `진료를 받고 건강이 회복되었습니다. (건강 ${Math.round(p.abilities.health)})`;
      }
      updateMood(world, 2, -2);
      logTimeline(world, 'health', '병원에서 진료를 받았다.', `건강 ${Math.round(p.abilities.health)} · -5,000원`);
      break;
    }
    case 'checkup': {
      p.placeId = 'hospital';
      payFromAssets(world, 100_000);
      p.totalSpent += 100_000;
      p.abilities.health = clamp100(p.abilities.health + 1);
      const summary = `건강 ${Math.round(p.abilities.health)} · 체력 ${Math.round(p.abilities.stamina)} · 병환 ${p.healthConditions.length > 0 ? p.healthConditions.join(', ') : '없음'}`;
      logTimeline(world, 'health', '건강검진을 받았다.', summary);
      addDiary(world, '건강검진', `병원에서 건강검진을 받았다. 결과: ${summary}.`);
      message = `건강검진 결과 — ${summary}`;
      break;
    }
    case 'work': {
      if (p.placeId !== getJob(p.career.jobId)?.workplace) p.placeId = getJob(p.career.jobId)?.workplace ?? p.placeId;
      const result = workShift(world);
      if (!result.ok) return { ok: false, message: result.message, minutes: 0 };
      message = result.message;
      break;
    }
    case 'overtime': {
      const result = workOvertime(world);
      if (!result.ok) return { ok: false, message: result.message, minutes: 0 };
      message = result.message;
      break;
    }
    case 'date_idea': {
      addDiary(world, '지금까지의 인생 돌아보기', `${p.name}, 만 ${age}세. ${region.name}에서 살고 있다. 기분은 ${p.emotion.label}. 그동안 많은 일이 있었다.`);
      updateMood(world, 3, -3);
      message = '지금까지의 인생을 일기로 정리했습니다.';
      break;
    }
    /* ---------- 신생아(0세) ---------- */
    case 'baby_babble': {
      updateMood(world, 4, -2);
      p.abilities.social = clamp100(p.abilities.social + 0.4);
      for (const npc of Object.values(world.npcs)) {
        if (npc.alive && npc.kind === 'parent') adjustRelation(world, npc.id, { intimacy: 1 }, { text: '아기가 옹알이를 하자 부모가 반갑게 답해 주었다.', weight: 1 });
      }
      addExperience(world, 'baby_babble', '옹알이하기');
      message = '옹알이를 했어요! 부모님이 "우쭈쭈, 옹알이도 잘하네!"라고 웃어 주셨어요.';
      break;
    }
    case 'baby_hug': {
      updateMood(world, 6, -4);
      p.emotion.stress = clamp100(p.emotion.stress - 4);
      p.needs.energy = clamp100(p.needs.energy + 3);
      for (const npc of Object.values(world.npcs)) {
        if (npc.alive && npc.kind === 'parent') adjustRelation(world, npc.id, { intimacy: 2 }, { text: '부모님 품에 안겨 포근한 시간을 보냈다.', weight: 1 });
      }
      addExperience(world, 'baby_hug', '부모님께 안기기');
      message = '엄마/아빠 품에 안겨 꼬물꼬물… 마음이 포근해졌어요.';
      break;
    }
    case 'baby_cry_hungry': {
      p.needs.hunger = clamp100(p.needs.hunger + 30);
      updateMood(world, 2, -1);
      adjustRelation(world, 'parent_mother', { intimacy: 1 }, { text: '배고프다고 우는 아기에게 분유를 물렸다.', weight: 1 });
      adjustRelation(world, 'parent_father', { intimacy: 1 });
      message = '"응애응애!" 하고 울자 부모님이 분유를 물려 주었어요. 배가 든든해졌습니다.';
      break;
    }
    case 'baby_tummy': {
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.6);
      p.abilities.health = clamp100(p.abilities.health + 0.2);
      p.needs.energy = clamp100(p.needs.energy - 4);
      updateMood(world, 2, -1);
      addExperience(world, 'baby_tummy', '뒤집기 연습');
      message = '이리저리 꿈틀꿈틀… 뒤집기에 한 발짝 더 가까워졌어요!';
      break;
    }
    case 'baby_mobile': {
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.3);
      updateMood(world, 4, -2);
      addExperience(world, 'baby_mobile', '모빌 쳐다보기');
      message = '빙글빙글 도는 모빌을 한참 쳐다보았어요. 눈이 반짝반짝!';
      break;
    }
    case 'baby_finger': {
      p.abilities.social = clamp100(p.abilities.social + 0.2);
      updateMood(world, 3, -1);
      adjustRelation(world, 'parent_mother', { intimacy: 1 });
      adjustRelation(world, 'parent_father', { intimacy: 1 });
      addExperience(world, 'baby_finger', '손가락 잡기');
      message = '엄마/아빠 손가락을 꼬옥 잡았어요. 꼼지락꼼지락, 힘이 제법 센데요?';
      break;
    }
    case 'baby_pacifier': {
      updateMood(world, 5, -3);
      p.needs.cleanliness = clamp100(p.needs.cleanliness - 2);
      message = '쪽쪽이를 물고 오물오물… 마음이 차분해졌어요.';
      break;
    }
    /* ---------- 유아(1~6세) ---------- */
    case 'toddle_walk': {
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.5);
      p.abilities.health = clamp100(p.abilities.health + 0.2);
      p.abilities.social = clamp100(p.abilities.social + 0.2);
      p.needs.energy = clamp100(p.needs.energy - 5);
      updateMood(world, 3, -1);
      addExperience(world, 'toddle_walk', '걸음마 연습');
      message = '한 걸음, 두 걸음… 걸음마가 점점 안정돼요!';
      break;
    }
    case 'block_stack': {
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.4);
      p.abilities.technical = clamp100(p.abilities.technical + 0.3);
      p.needs.energy = clamp100(p.needs.energy - 3);
      updateMood(world, 4, -2);
      addExperience(world, 'block_stack', '블록 쌓기');
      message = '블록을 높이높이 쌓았어요. 무너지기 직전의 아슬아슬한 탑!';
      break;
    }
    case 'picture_book': {
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.3);
      p.abilities.social = clamp100(p.abilities.social + 0.2);
      addSkill(world, 'study', 1);
      updateMood(world, 2, 0);
      addExperience(world, 'picture_book', '그림책 보기');
      message = '그림책을 보며 상상의 세계로 빠져들었어요.';
      break;
    }
    case 'mimic_parent': {
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.2);
      p.abilities.social = clamp100(p.abilities.social + 0.4);
      addSkill(world, 'social', 1);
      updateMood(world, 3, -1);
      for (const npc of Object.values(world.npcs)) {
        if (npc.alive && npc.kind === 'parent') adjustRelation(world, npc.id, { intimacy: 1 }, { text: '아기가 부모를 따라 말하기 시작했다.', weight: 1 });
      }
      addExperience(world, 'mimic_parent', '부모 따라 말하기');
      message = '엄마 말을 따라 했어요: "엄마… 사랑해!" 부모님이 감동했어요.';
      break;
    }
    case 'doodle': {
      p.abilities.technical = clamp100(p.abilities.technical + 0.3);
      addSkill(world, 'art', 2);
      p.needs.energy = clamp100(p.needs.energy - 3);
      updateMood(world, 4, -2);
      addExperience(world, 'doodle', '낙서하기');
      message = '벽과 종이에 낙서를 했어요. 우주를 그린 것 같기도 하고…';
      break;
    }
    case 'ask_snack': {
      p.needs.hunger = clamp100(p.needs.hunger + 20);
      updateMood(world, 4, -1);
      adjustRelation(world, 'parent_mother', { intimacy: 1 });
      adjustRelation(world, 'parent_father', { intimacy: 1 });
      message = '간식을 조르자 부모님이 웃으며 과자를 나눠 주셨어요.';
      break;
    }
    case 'doll_play': {
      updateMood(world, 5, -3);
      p.abilities.social = clamp100(p.abilities.social + 0.3);
      p.needs.energy = clamp100(p.needs.energy - 4);
      addExperience(world, 'doll_play', '인형 놀이');
      message = '인형이랑 소꿉놀이를 했어요. 인형도 배부르다고 해요!';
      break;
    }
    case 'playground': {
      p.placeId = 'park';
      updateMood(world, 7, -2);
      p.abilities.social = clamp100(p.abilities.social + 0.8);
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.3);
      p.needs.energy = clamp100(p.needs.energy - 10);
      p.needs.cleanliness = clamp100(p.needs.cleanliness - 5);
      addExperience(world, 'playground', '놀이터 가기');
      message = '놀이터에서 미끄럼틀을 타고 마음껏 뛰어놀았어요!';
      break;
    }
    /* ---------- 아동(3~12세) ---------- */
    case 'tag_game': {
      updateMood(world, 6, -2);
      p.abilities.social = clamp100(p.abilities.social + 0.6);
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.5);
      p.needs.energy = clamp100(p.needs.energy - 10);
      p.needs.cleanliness = clamp100(p.needs.cleanliness - 5);
      addExperience(world, 'tag_game', '술래잡기');
      message = '친구랑 술래잡기를 했어요. 숨이 차지만 정말 신났어요!';
      break;
    }
    case 'cartoons': {
      updateMood(world, 5, -4);
      p.needs.energy = clamp100(p.needs.energy - 2);
      message = '만화를 보며 깔깔 웃었어요. 다음 화가 궁금해요!';
      break;
    }
    case 'stationery_draw': {
      payFromAssets(world, 1_000);
      p.totalSpent += 1_000;
      const jackpot = Math.random() < 0.25;
      updateMood(world, jackpot ? 10 : 2, -1);
      p.abilities.technical = clamp100(p.abilities.technical + 0.1);
      message = jackpot ? '문방구 뽑기에서 대박이 나왔어요! 친구들이 부러워해요!' : '문방구 뽑기를 했어요. 꽝이지만 뽑는 순간이 제일 설렜어요!';
      break;
    }
    case 'dictation': {
      addSkill(world, 'study', 3);
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.3);
      updateMood(world, -1, 1);
      addExperience(world, 'dictation', '받아쓰기 연습');
      message = '받아쓰기 연습을 했어요. 틀린 글자는 세 번씩 써 보았어요.';
      break;
    }
    case 'learn_bike': {
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.6);
      p.abilities.health = clamp100(p.abilities.health + 0.3);
      p.abilities.confidence = clamp100(p.abilities.confidence + 0.4);
      p.needs.energy = clamp100(p.needs.energy - 10);
      updateMood(world, 5, -2);
      addExperience(world, 'learn_bike', '자전거 배우기');
      message = '자전거 타는 법을 배웠어요. 넘어졌지만 다시 일어나 달려 보았어요!';
      break;
    }
    case 'ask_allowance': {
      p.money += 1_000;
      p.totalEarned += 1_000;
      updateMood(world, 3, -1);
      adjustRelation(world, 'parent_mother', { intimacy: 1 });
      adjustRelation(world, 'parent_father', { intimacy: 1 });
      logTimeline(world, 'money', '부모님께 용돈을 조르는 데 성공했다.', '+1,000원');
      message = '용돈 1,000원을 받았어요! 어디에 쓸지 고민이에요.';
      break;
    }
    case 'console_game': {
      updateMood(world, 8, -6);
      p.abilities.technical = clamp100(p.abilities.technical + 0.3);
      p.needs.energy = clamp100(p.needs.energy - 5);
      addExperience(world, 'console_game', '게임기 하기');
      message = '게임기로 한 판 승부! 이번 판은 아슬아슬하게 이겼어요.';
      break;
    }
    case 'origami': {
      p.abilities.technical = clamp100(p.abilities.technical + 0.3);
      addSkill(world, 'art', 2);
      updateMood(world, 4, -2);
      addExperience(world, 'origami', '종이접기');
      message = '종이를 접어 학을 만들었어요. 날개가 살짝 삐뚤빼뚤해도 귀여워요.';
      break;
    }
    /* ---------- 청소년 이상 일상·취미·성장 ---------- */
    case 'stretch': {
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.3);
      p.abilities.health = clamp100(p.abilities.health + 0.2);
      updateMood(world, 2, -4);
      message = '기지개를 쭉! 몸이 한결 가벼워졌어요.';
      break;
    }
    case 'watch_shorts': {
      updateMood(world, 5, -5);
      p.needs.energy = clamp100(p.needs.energy - 2);
      message = '유튜브 쇼츠를 하나만 보려다 다섯 개나 봤어요… 재밌었어요!';
      break;
    }
    case 'gossip_friend': {
      updateMood(world, 4, -2);
      p.abilities.social = clamp100(p.abilities.social + 0.4);
      addSkill(world, 'social', 2);
      for (const npc of Object.values(world.npcs)) {
        if (npc.alive && npc.kind === 'friend') adjustRelation(world, npc.id, { intimacy: 2 }, { text: '친구에게 재미있는 이야기를 풀어 주었다.', weight: 1 });
      }
      addExperience(world, 'gossip_friend', '친구와 수다');
      message = '친구한테 최근 있었던 일을 썰로 풀었어요. 웃음이 끊이지 않았어요.';
      break;
    }
    case 'cinema': {
      p.placeId = 'market';
      payFromAssets(world, 12_000);
      p.totalSpent += 12_000;
      updateMood(world, 8, -8);
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.2);
      p.needs.energy = clamp100(p.needs.energy - 5);
      message = '영화를 봤어요. 팝콘 냄새까지 완벽했던 상영관!';
      break;
    }
    case 'family_check': {
      updateMood(world, 3, -1);
      p.abilities.social = clamp100(p.abilities.social + 0.2);
      for (const npc of Object.values(world.npcs)) {
        if (npc.alive && (npc.kind === 'parent' || npc.kind === 'sibling')) adjustRelation(world, npc.id, { intimacy: 2 }, { text: '가족에게 안부를 물었다.', weight: 1 });
      }
      addExperience(world, 'family_check', '가족에게 안부 묻기');
      message = '가족에게 안부 전화를 걸었어요. 반가운 목소리를 들었어요.';
      break;
    }
    case 'home_organize': {
      p.placeId = 'home';
      p.needs.cleanliness = clamp100(p.needs.cleanliness + 15);
      updateMood(world, 2, -3);
      message = '방을 깨끗하게 정리했어요. 책상 위가 보이니 마음도 상쾌해요.';
      break;
    }
    case 'library_focus': {
      p.placeId = 'library';
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.8);
      addSkill(world, 'study', 4);
      p.needs.energy = clamp100(p.needs.energy - 10);
      updateMood(world, -1, 1);
      addExperience(world, 'library_focus', '도서관 집중 공부');
      message = '도서관에서 휴대폰 없이 집중 공부했어요. 머리가 빡빡 채워지는 기분!';
      break;
    }
    case 'park_jog': {
      p.placeId = 'park';
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.5);
      p.abilities.health = clamp100(p.abilities.health + 0.3);
      updateMood(world, 4, -5);
      p.needs.energy = clamp100(p.needs.energy - 8);
      p.needs.cleanliness = clamp100(p.needs.cleanliness - 4);
      message = '공원을 한 바퀴 달렸어요. 바람이 상쾌했어요!';
      break;
    }
    case 'self_study': {
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.5);
      addSkill(world, 'study', 3);
      p.needs.energy = clamp100(p.needs.energy - 6);
      updateMood(world, 0, 1);
      addExperience(world, 'self_study', '독학하기');
      message = '혼자 독학을 했어요. 모르던 개념이 하나 손에 잡혔어요.';
      break;
    }
    case 'sns_post': {
      updateReputation(world, 1);
      p.abilities.confidence = clamp100(p.abilities.confidence + 0.3);
      p.abilities.social = clamp100(p.abilities.social + 0.3);
      updateMood(world, 4, -2);
      addExperience(world, 'sns_post', 'SNS 올리기');
      message = 'SNS에 사진을 올렸어요. 좋아요 알림이 하나둘 울려요!';
      break;
    }
    case 'running': {
      p.abilities.stamina = clamp100(p.abilities.stamina + 0.8);
      p.abilities.health = clamp100(p.abilities.health + 0.4);
      addSkill(world, 'exercise', 3);
      updateMood(world, 3, -7);
      p.needs.energy = clamp100(p.needs.energy - 12);
      p.needs.cleanliness = clamp100(p.needs.cleanliness - 5);
      addExperience(world, 'running', '러닝하기');
      message = '러닝을 하고 나니 땀이 뻔질나요. 머리가 맑아졌어요!';
      break;
    }
    case 'cook_meal': {
      payFromAssets(world, 5_000);
      p.totalSpent += 5_000;
      p.needs.hunger = clamp100(p.needs.hunger + 40);
      addSkill(world, 'cooking', 3);
      p.abilities.technical = clamp100(p.abilities.technical + 0.3);
      updateMood(world, 3, -2);
      addExperience(world, 'cook_meal', '집밥 요리하기');
      message = '직접 집밥을 차렸어요. 냄비 하나로도 괜찮은 한 끼 완성!';
      break;
    }
    case 'karaoke': {
      payFromAssets(world, 10_000);
      p.totalSpent += 10_000;
      updateMood(world, 10, -10);
      addSkill(world, 'music', 3);
      p.abilities.appearance = clamp100(p.abilities.appearance + 0.2);
      p.needs.energy = clamp100(p.needs.energy - 10);
      addExperience(world, 'karaoke', '노래방 가기');
      message = '노래방에서 목이 터져라 불렀어요. 스트레스가 싹 날아갔어요!';
      break;
    }
    case 'used_trade': {
      p.money += 3_000;
      p.totalEarned += 3_000;
      addSkill(world, 'finance', 1);
      updateMood(world, 2, -1);
      logTimeline(world, 'money', '안 쓰는 물건을 중고거래로 팔았다.', '+3,000원');
      addExperience(world, 'used_trade', '중고거래');
      message = '안 쓰는 물건을 중고거래로 팔았어요. 3,000원이 통장에 들어왔어요.';
      break;
    }
    case 'cafe_time': {
      p.placeId = 'cafe';
      payFromAssets(world, 5_000);
      p.totalSpent += 5_000;
      updateMood(world, 6, -6);
      p.abilities.appearance = clamp100(p.abilities.appearance + 0.2);
      message = '카페에서 향긋한 커피 한 잔. 여유로운 시간이었어요.';
      break;
    }
    case 'gym_workout': {
      p.placeId = 'gym';
      p.abilities.stamina = clamp100(p.abilities.stamina + 1.2);
      p.abilities.health = clamp100(p.abilities.health + 0.5);
      addSkill(world, 'exercise', 4);
      updateMood(world, 3, -8);
      p.needs.energy = clamp100(p.needs.energy - 15);
      p.needs.cleanliness = clamp100(p.needs.cleanliness - 8);
      p.needs.hunger = clamp100(p.needs.hunger - 6);
      addExperience(world, 'gym_workout', '헬스장 개인 운동');
      message = '헬스장에서 제대로 땀을 흘렸어요. 근육이 회복되는 기분!';
      break;
    }
    case 'walk_think': {
      updateMood(world, 4, -8);
      p.abilities.resilience = clamp100(p.abilities.resilience + 0.3);
      p.abilities.health = clamp100(p.abilities.health + 0.2);
      addExperience(world, 'walk_think', '생각 정리 산책');
      message = '산책하며 고민을 하나씩 정리했어요. 걸을수록 생각이 맑아져요.';
      break;
    }
    case 'invest_study': {
      addSkill(world, 'finance', 3);
      p.abilities.intelligence = clamp100(p.abilities.intelligence + 0.3);
      updateMood(world, 1, 0);
      addExperience(world, 'invest_study', '투자 공부');
      message = '투자 공부를 했어요. 수익보다 원칙이 먼저라는 걸 배웠어요.';
      break;
    }
    default: {
      if (actionId.startsWith('parttime_')) {
        const partId = actionId.slice('parttime_'.length);
        const partJob = getPartTimeJob(partId);
        if (!partJob) return { ok: false, message: '알바를 찾을 수 없습니다.', minutes: 0 };
        p.placeId = partJob.workplace;
        const result = workPartTime(world, partId);
        if (!result.ok) return { ok: false, message: result.message, minutes: 0 };
        message = result.message;
        minutes = partJob.minutes;
      } else {
        return { ok: false, message: '아직 준비되지 않은 행동입니다.', minutes: 0 };
      }
    }
  }

  world.updatedAt = new Date().toISOString();
  return { ok: true, message, minutes };
}
