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
