import { getLifeStage, LIFE_STAGES } from '../constants/lifeStages';
import { NEWS_TEMPLATES } from '../constants/news';
import { getRegion } from '../constants/regions';
import { getJob } from '../constants/jobs';
import type { GameDate, World } from '../types/game';
import { addDays, addMinutes, compareDate, computeWeather, currentSemester, dayIndex, formatDateLabel, getAge, getHolidayName, isBirthday, weekdayIndex } from './time';
import { rngFromWorld, saveRng } from './rng';
import {
  addDiary,
  addNews,
  addSkill,
  adjustRelation,
  clamp100,
  formatManWon,
  formatWon,
  logTimeline,
  updateMood,
} from './core';
import { chargeUniversityTuition, isSchoolDay, syncSchoolOnBirthday } from './education';
import {
  checkMissedPromises,
  checkPromiseReminders,
  deliverChild,
  npcAgeSync,
  runNpcAutonomousMonth,
  triggerGroupMessage,
  triggerProactiveContact,
} from './relations';
import { checkGoals, checkLifeEventTrigger, checkNaturalEnding as checkNaturalEndingTrigger } from './events';
import { payMonthlySalary, payWeeklyAllowance, processMonthlyFinance } from './economy';
import { updateCareerMonthly } from './career';
import { refreshPlayerStage } from './character';

export interface AdvanceOptions {
  /** 자동 일과 스킵 중이면 선연락/단체 메시지는 줄인다 */
  autoSkip?: boolean;
  /** 사건이 발생하면 시간 진행을 멈춘다 (시간 건너뛰기용) */
  stopOnEvent?: boolean;
}

function decayNeeds(world: World, minutes: number): void {
  const hours = minutes / 60;
  const needs = world.player.needs;
  needs.hunger = clamp100(needs.hunger - 4 * hours);
  needs.energy = clamp100(needs.energy - 3.2 * hours);
  needs.cleanliness = clamp100(needs.cleanliness - 1.1 * hours);
  if (needs.hunger <= 5) updateMood(world, -0.5 * hours, 0.5 * hours);
  if (needs.energy <= 5) updateMood(world, -0.5 * hours, 0.5 * hours);
  if (world.player.emotion.stress > 10 && needs.energy > 35) {
    world.player.emotion.stress = clamp100(world.player.emotion.stress - 0.25 * hours);
  }
  // 기분은 60을 향해 조금씩 수렴
  const mood = world.player.emotion.mood;
  if (mood < 60) world.player.emotion.mood = clamp100(mood + 0.12 * hours);
  else if (mood > 65) world.player.emotion.mood = clamp100(mood - 0.08 * hours);
  world.player.emotion.label = world.player.emotion.mood >= 80 ? '기쁨' : world.player.emotion.mood >= 65 ? '평온' : world.player.emotion.mood >= 45 ? '무난함' : world.player.emotion.mood >= 30 ? '가라앉음' : '우울함';
}

function hourlyTick(world: World, rng: ReturnType<typeof rngFromWorld>, options: AdvanceOptions): void {
  const hour = world.time.hour;
  if (world.player.needs.hunger <= 3) world.player.abilities.health = clamp100(world.player.abilities.health - 0.05);
  if (world.player.needs.energy <= 3) world.player.abilities.health = clamp100(world.player.abilities.health - 0.05);
  if (world.player.emotion.stress >= 85) world.player.abilities.health = clamp100(world.player.abilities.health - 0.04);
  if (options.autoSkip) return;
  if ([10, 15, 19].includes(hour)) triggerProactiveContact(world, rng);
  if ([12, 20].includes(hour)) triggerGroupMessage(world, rng);
}

export function advanceTime(world: World, totalMinutes: number, options: AdvanceOptions = {}): void {
  if (totalMinutes <= 0 || world.ending) return;
  const rng = rngFromWorld(world);
  let remaining = Math.round(totalMinutes);
  let guard = 0;
  while (remaining > 0 && guard < 100_000) {
    guard += 1;
    if (world.ending) break;
    if (options.stopOnEvent && world.pendingEvent) break;
    const step = Math.min(remaining, 60 - world.time.minute);
    const prevDay = dayIndex(world.time);
    const prevHour = world.time.hour;
    world.time = addMinutes(world.time, step);
    remaining -= step;
    decayNeeds(world, step);
    checkPromiseReminders(world);
    if (world.time.hour !== prevHour) hourlyTick(world, rng, options);
    if (dayIndex(world.time) !== prevDay) onNewDay(world, rng);
  }
  saveRng(world, rng);
  world.updatedAt = new Date().toISOString();
}

function onNewDay(world: World, rng: ReturnType<typeof rngFromWorld>): void {
  const date: GameDate = world.time;
  world.weather = computeWeather(date, world.seed);

  // NPC 나이·학생/직장 상태 동기화
  npcAgeSync(world);

  checkMissedPromises(world);

  if (world.player.pregnancy && compareDate(world.player.pregnancy.dueDate, world.time) <= 0) {
    deliverChild(world, rng);
  }

  // 월요일 용돈
  if (weekdayIndex(world.time) === 1) payWeeklyAllowance(world);

  // 매월 25일 월급
  if (world.time.day === 25) payMonthlySalary(world);

  // 매월 1일 월간 정산
  if (world.time.day === 1) onNewMonth(world, rng);

  // 생일 처리
  const age = getAge(world.player.birthDate, world.time);
  if (isBirthday(world.player.birthDate, world.time) && world.player.lastBirthdayYear !== world.time.year) {
    onBirthday(world, age, rng);
  }

  // 뉴스
  if (dayIndex(world.time) !== world.lastNewsDay) {
    world.lastNewsDay = dayIndex(world.time);
    if (world.time.day % 3 === 1 || world.time.month === 1 && world.time.day === 1) {
      const tpl = rng.pick(NEWS_TEMPLATES);
      addNews(world, tpl.category, tpl.title, `${tpl.body} (${getRegion(world.player.regionId).shortName} 지역 소식)`);
    }
  }

  // 사건 · 목표 · 자연 종료
  checkLifeEventTrigger(world);
  checkGoals(world);
  checkNaturalEndingTrigger(world, rng);
  refreshPlayerStage(world);
  void age;
}

function onNewMonth(world: World, rng: ReturnType<typeof rngFromWorld>): void {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);

  processMonthlyFinance(world);
  updateCareerMonthly(world);
  chargeUniversityTuition(world);

  // 건강 변화
  if (age >= 40 && age < 60) player.abilities.health = clamp100(player.abilities.health - 0.2);
  else if (age >= 60 && age < 75) player.abilities.health = clamp100(player.abilities.health - 0.45);
  else if (age >= 75) player.abilities.health = clamp100(player.abilities.health - 0.9);
  else if (player.abilities.health < 65 && player.needs.energy > 50) {
    player.abilities.health = clamp100(player.abilities.health + 0.4);
  }

  // 학교 행사 (재학 중일 때 가끔)
  const schoolNow = player.education.current;
  if (schoolNow && rng.chance(0.4)) {
    const uniEvents = ['대학교 축제', '학과 MT', '전공 발표회', '동아리 박람회', '졸업생 선배 특강'];
    const teenEvents = ['체육대회', '학교 축제', '현장학습', '수학여행', '동아리 발표회'];
    const kidEvents = ['체육대회', '현장학습', '학예회', '운동회', '독서 골든벨'];
    const pool = schoolNow.level === 'university' ? uniEvents : schoolNow.level === 'high' || schoolNow.level === 'middle' ? teenEvents : kidEvents;
    const eventName = rng.pick(pool);
    player.abilities.social = clamp100(player.abilities.social + 0.5);
    player.abilities.confidence = clamp100(player.abilities.confidence + 0.3);
    addSkill(world, 'social', 2);
    updateMood(world, 5, -3);
    logTimeline(world, 'school', `${schoolNow.name} ${eventName}에 참여했다!`, '친구들과 잊지 못할 추억을 만들었다');
    addDiary(world, `${eventName}`, `${schoolNow.name}에서 ${eventName}이(가) 열렸다. 친구들과 어울리며 즐거운 하루를 보냈다.`);
  }

  // 노년 건강 악화 시 병환
  if (age >= 55 && player.abilities.health < 40 && rng.chance(0.25) && player.healthConditions.length === 0) {
    const condition = rng.pick(['고혈압', '관절염', '당뇨', '심장 질환']);
    player.healthConditions.push(condition);
    logTimeline(world, 'health', `${condition} 진단을 받았다.`, '정기적인 관리가 필요하다');
    addDiary(world, `${condition} 진단`, `병원에서 ${condition} 진단을 받았다. 앞으로 건강을 더 챙겨야겠다.`);
    updateMood(world, -10, 8);
  } else if (player.healthConditions.length > 0 && rng.chance(0.15)) {
    player.healthConditions.shift();
    logTimeline(world, 'health', '건강이 많이 좋아져 병환이 나았다.', '몸이 가벼워졌다');
  }

  // NPC들의 자율 인생 진행
  runNpcAutonomousMonth(world, rng);

  // 부모 모두 사망 시 유산 상속
  const parents = Object.values(world.npcs).filter((npc) => npc.kind === 'parent');
  const aliveParents = parents.filter((npc) => npc.alive);
  if (parents.length > 0 && aliveParents.length === 0 && world.flags.inherited !== true) {
    world.flags.inherited = true;
    const inheritance = Math.round(parents.reduce((sum, npc) => sum + npc.wealth, 0) * 0.7);
    if (inheritance > 0) {
      player.money += inheritance;
      player.totalEarned += inheritance;
      logTimeline(world, 'family', '부모님이 남긴 재산을 상속받았다.', `${formatManWon(inheritance)}`);
      addDiary(world, '상속', `부모님이 남겨 주신 ${formatManWon(inheritance)}을 상속받았다. 무거운 마음으로 잘 간직하겠다.`);
    }
  }
}

function onBirthday(world: World, age: number, rng: ReturnType<typeof rngFromWorld>): void {
  const player = world.player;
  player.lastBirthdayYear = world.time.year;

  logTimeline(world, 'milestone', `${age}세 생일을 맞았다.`, `${getRegion(player.regionId).name} · ${getLifeStage(player.stage).label}`);

  // 인생 단계 전환
  refreshPlayerStage(world);
  const prevIndex = LIFE_STAGES.findIndex((stage) => stage.id === world.player.stage);
  const newStageDef = LIFE_STAGES[prevIndex];
  const prevStage = (world.flags.lastStage as string | undefined) ?? 'newborn';
  if (prevStage !== newStageDef.id) {
    world.flags.lastStage = newStageDef.id;
    if (world.timeline.length > 0) {
      logTimeline(world, 'milestone', `${newStageDef.label} 단계에 들어섰다.`, newStageDef.description);
      addDiary(world, `${newStageDef.label}이 되다`, `${age}세, ${newStageDef.description}.`);
      updateMood(world, 3, 0);
    }
  }

  // 성장 곡선
  applyBirthdayGrowth(world, age, rng);

  // 학교 진급·입학·졸업
  syncSchoolOnBirthday(world, rng);

  // 가족 관계 생일 축하
  for (const npc of Object.values(world.npcs)) {
    if (npc.alive && ['parent', 'sibling'].includes(npc.kind)) {
      adjustRelation(world, npc.id, { intimacy: 2 }, { text: `${age}번째 생일을 함께 축하했다.`, weight: 1 });
    }
  }
  if (age >= 19) {
    // 생일마다 가족이 축하 메시지
    const parent = Object.values(world.npcs).find((npc) => npc.kind === 'parent' && npc.alive) ?? Object.values(world.npcs).find((npc) => npc.kind === 'spouse' && npc.alive);
    if (parent) {
      const thread = world.threads.find((item) => item.id === `dm:${parent.id}`);
      if (thread) {
        thread.messages.push({
          id: `msg_bday_${age}_${parent.id}`,
          senderId: parent.id,
          text: parent.kind === 'parent' ? `생일 축하해! 우리 ${player.givenName}, ${age}살이 되었구나 ♥` : `생일 축하해 사랑! 오늘 특별한 하루 보내자 ♥`,
          timeLabel: `생일 ${world.time.hour}:00`,
          kind: 'text',
          mood: 'happy',
        });
        thread.unread += 1;
      }
    }
  }
}

/** 생일마다 나이 단계에 맞게 능력치가 자연 성장/쇠퇴한다 */
export function applyBirthdayGrowth(world: World, age: number, rng: ReturnType<typeof rngFromWorld>): void {
  const player = world.player;
  type Growth = Partial<Record<keyof typeof player.abilities, number>>;
  let growth: Growth = {};
  if (age <= 2) growth = { health: 1.5, stamina: 2, social: 1.5, appearance: 1, resilience: 1 };
  else if (age <= 6) growth = { health: 1, stamina: 2, intelligence: 2, social: 2, appearance: 1, confidence: 1, technical: 1, resilience: 1 };
  else if (age <= 12) growth = { health: 1, stamina: 2, intelligence: 2.2, social: 2, appearance: 1.2, confidence: 1.2, resilience: 1, technical: 1.2 };
  else if (age <= 18) growth = { health: 0.8, stamina: 2, intelligence: 2.2, social: 1.2, appearance: 2, confidence: 1.8, resilience: 1.2, technical: 2 };
  else if (age <= 39) growth = { health: 0.3, stamina: 0.8, intelligence: 0.9, social: 0.9, appearance: 0.6, confidence: 0.8, resilience: 0.8, technical: 0.9 };
  else if (age <= 59) growth = { health: -0.6, stamina: -0.8, intelligence: 0.4, social: 0.3, appearance: -0.5, confidence: 0.2, resilience: 0.9, technical: 0.3 };
  else growth = { health: -1.4, stamina: -1.4, intelligence: 0.1, social: 0.1, appearance: -0.6, confidence: 0, resilience: 0.6, technical: -0.2 };

  // 유전 특성 성장 보정
  for (const trait of player.geneticTraits) {
    if (trait.growth) {
      for (const [key, factor] of Object.entries(trait.growth)) {
        const k = key as keyof typeof player.abilities;
        if (growth[k] !== undefined) growth[k] = (growth[k] ?? 0) * (factor ?? 1);
      }
    }
  }
  // 재능 보정
  for (const talentId of player.talents) {
    const talent = player.talents.includes(talentId) ? talentId : null;
    if (!talent) continue;
    const map: Record<string, keyof typeof player.abilities> = {
      memory: 'intelligence',
      logic: 'intelligence',
      empathy: 'social',
      athletic: 'stamina',
      handson: 'technical',
      charm: 'appearance',
      speech: 'confidence',
      grit: 'resilience',
      vitality: 'health',
      pitch: 'appearance',
    };
    const key = map[talentId];
    if (key && growth[key] !== undefined && (growth[key] ?? 0) > 0) growth[key] = (growth[key] ?? 0) * 1.4;
  }
  // 성격 보정
  for (const pid of player.personality) {
    const hint: Record<string, Partial<Record<keyof typeof player.abilities, number>>> = {
      outgoing: { social: 1, confidence: 1 },
      introverted: { intelligence: 1 },
      diligent: { intelligence: 1, resilience: 1 },
      optimistic: { resilience: 1 },
      sensitive: { appearance: 1 },
      curious: { intelligence: 2, technical: 1 },
      kind: { social: 1 },
      stubborn: { confidence: 1 },
      humorous: { social: 1 },
      cautious: { resilience: 1 },
      passionate: { stamina: 1, confidence: 1 },
      calm: { resilience: 2 },
    };
    const hints = hint[pid];
    if (hints) {
      for (const [k, v] of Object.entries(hints)) {
        const key = k as keyof typeof player.abilities;
        if (growth[key] !== undefined && (growth[key] ?? 0) > 0) growth[key] = (growth[key] ?? 0) + (v ?? 0) * 0.25;
      }
    }
  }

  const noiseKeys = Object.keys(growth) as (keyof typeof player.abilities)[];
  for (const key of noiseKeys) {
    const base = growth[key] ?? 0;
    const jitter = base > 0 ? rng.int(-1, 1) * 0.3 : 0;
    player.abilities[key] = clamp100(player.abilities[key] + base + jitter);
  }
  // 성장 결과가 반영되도록 감정 라벨 갱신
  updateMood(world, 0, -1);
}

/* ------------------------------------------------------------------ */
/* 시간 건너뛰기 (하루 일과 자동 진행)                                  */
/* ------------------------------------------------------------------ */

export function skipTime(world: World, days: number): { message: string; stoppedByEvent: boolean } {
  const rng = rngFromWorld(world);
  let completedDays = 0;
  let stoppedByEvent = false;

  for (let i = 0; i < days; i += 1) {
    if (world.ending) break;
    if (world.pendingEvent) {
      stoppedByEvent = true;
      break;
    }

    autoDailyRoutine(world, rng);

    // 밤 10시로 맞추고 다음 날 아침 7시까지 진행
    const date = world.time;
    world.time = { year: date.year, month: date.month, day: date.day, hour: 22, minute: 0 };
    // 다음 날 07:00까지 = 9시간
    advanceTime(world, 540, { autoSkip: true });
    completedDays += 1;

    // 아침 기본 욕구 충족 (자동 일과)
    if (!world.ending) {
      world.player.needs.hunger = Math.max(world.player.needs.hunger, 78);
      world.player.needs.energy = Math.max(world.player.needs.energy, 85);
      world.player.needs.cleanliness = Math.max(world.player.needs.cleanliness, 80);
    }
    if (world.pendingEvent) {
      stoppedByEvent = true;
      break;
    }
  }

  saveRng(world, rng);
  world.updatedAt = new Date().toISOString();
  if (world.ending) return { message: `${completedDays}일이 지나고 인생이 마무리되었다.`, stoppedByEvent };
  if (stoppedByEvent) return { message: `${completedDays}일 뒤, 중요한 사건이 생겨 시간이 멈췄습니다.`, stoppedByEvent };
  return { message: `${completedDays}일이 지났습니다. (${formatDateLabel(world.time, false)} ${String(world.time.hour).padStart(2, '0')}시)`, stoppedByEvent };
}

function autoDailyRoutine(world: World, rng: ReturnType<typeof rngFromWorld>): void {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  const wd = weekdayIndex(world.time);
  const holiday = getHolidayName(world.time);
  const isWorkday = wd >= 1 && wd <= 5 && !holiday;

  if (age < 7) {
    // 부모 돌봄 속에 하루가 지나간다
    player.abilities.social = clamp100(player.abilities.social + 0.05);
    updateMood(world, 1, -1);
    if (rng.chance(0.2)) addSkill(world, 'social', 1);
    return;
  }

  const school = player.education.current;
  if (school && isWorkday && (school.level !== 'university' || world.time.hour >= 8)) {
    if (school.level === 'university') {
      school.attendance = clamp100(school.attendance + 4);
      school.grades = clamp100(school.grades + 1.5);
      player.semesterStudyMinutes += 180;
      addSkill(world, 'study', 1);
    } else {
      school.attendance = clamp100(school.attendance + 4);
      school.grades = clamp100(school.grades + 2);
      player.semesterStudyMinutes += 120;
      addSkill(world, 'study', 1);
    }
    player.needs.energy = clamp100(player.needs.energy - 10);
    if (rng.chance(0.12)) addSkill(world, 'social', 1);
  }

  const job = getJob(player.career.jobId);
  if (job && player.career.status === 'employed' && job.workDays.includes(wd) && !holiday) {
    player.workDaysThisMonth += 1;
    player.career.performance = clamp100(player.career.performance + 3);
    addSkill(world, 'work', 2);
    player.needs.energy = clamp100(player.needs.energy - 15);
    player.emotion.stress = clamp100(player.emotion.stress + 5);
  }

  // 주말에는 조금 더 쉬고 기분 회복
  if (!isWorkday) updateMood(world, 2, -2);
  // 어린 시절 부모와 시간
  if (age < 19 && rng.chance(0.25)) {
    const parent = Object.values(world.npcs).find((npc) => npc.kind === 'parent' && npc.alive);
    if (parent) adjustRelation(world, parent.id, { intimacy: 1 }, { text: '부모님과 하루를 함께 보냈다.', weight: 1 });
  }
}

/* ------------------------------------------------------------------ */
/* 오늘의 상황 · 일정 요약                                              */
/* ------------------------------------------------------------------ */

export function getSituationText(world: World): string {
  const p = world.player;
  const age = getAge(p.birthDate, world.time);
  if (world.ending) return `${p.name}의 인생이 마무리되었습니다.`;
  if (world.pendingEvent) return `중요한 사건이 일어났어요: ${world.pendingEvent.title}`;
  const hour = world.time.hour;
  const region = getRegion(p.regionId);
  const school = p.education.current;

  if (p.pregnancy) return `새 생명을 기다리고 있어요. 출산 예정일은 ${formatDateLabel(p.pregnancy.dueDate, false)}입니다.`;
  if (p.needs.hunger <= 20) return '배가 많이 고파요. 밥을 먹어야 해요.';
  if (p.needs.energy <= 18) return '너무 피곤해요. 푹 쉬어야 해요.';
  if (p.emotion.stress >= 80) return '스트레스가 한계에 달했어요. 휴식이 필요해요.';
  if (!p.alive) return '인생이 끝났습니다.';
  if (hour >= 23 || hour < 6) return '밤이 깊었어요. 내일을 위해 잠을 자요.';
  if (age < 2) return '부모님 품에 안겨 하루를 보내고 있어요.';
  if (age < 7) return school ? `${school.name}에서 즐겁게 놀고 있어요.` : `${region.environment}에서 뛰어놀기 좋은 나이예요.`;
  if (school && school.level !== 'university') {
    return isSchoolDay(world) && hour >= 8 && hour < 16 ? `${school.name} ${school.grade}학년 — 수업에 집중하고 있어요.` : `${school.name} ${school.grade}학년 학생이에요. 오늘은 어떤 하루를 보낼까요?`;
  }
  if (school && school.level === 'university') return `${school.name} ${school.major ?? ''} ${school.grade}학년 — 대학생이에요.`;
  if (p.career.status === 'employed') return `${p.career.company} ${p.career.jobTitle}(으)로 일하고 있어요.`;
  if (p.career.status === 'retired') return '은퇴 후 여유로운 노년을 보내고 있어요.';
  if (age >= 19) return `${region.shortName}에서 새로운 시작을 준비하고 있어요.`;
  return `${region.environment}에서 하루를 보내고 있어요.`;
}

export interface ScheduleItem {
  time: string;
  label: string;
  kind: 'school' | 'work' | 'promise' | 'event' | 'holiday' | 'birthday' | 'health';
}

export function getTodaySchedule(world: World): ScheduleItem[] {
  const items: ScheduleItem[] = [];
  const p = world.player;
  const holiday = getHolidayName(world.time);
  if (holiday) items.push({ time: '종일', label: `${holiday} 공휴일`, kind: 'holiday' });

  const school = p.education.current;
  if (school && isSchoolDay(world) && school.level !== 'university') {
    items.push({ time: '08:00~15:00', label: `${school.name} 수업 (${school.grade}학년)`, kind: 'school' });
  }
  if (school && school.level === 'university' && isSchoolDay(world)) {
    items.push({ time: '10:00~16:00', label: `${school.name} 강의`, kind: 'school' });
  }
  const job = getJob(p.career.jobId);
  if (job && p.career.status === 'employed' && job.workDays.includes(weekdayIndex(world.time)) && !holiday) {
    items.push({ time: `${job.workStart}:00~${job.workEnd}:00`, label: `${p.career.company} 출근`, kind: 'work' });
  }
  for (const promise of world.promises) {
    if ((promise.status === 'accepted' || promise.status === 'pending') && promise.date.year === world.time.year && promise.date.month === world.time.month && promise.date.day === world.time.day) {
      const npc = world.npcs[promise.npcId];
      items.push({ time: `${promise.hour}:00`, label: `${npc?.name ?? '약속'}과 ${promise.place} 약속`, kind: 'promise' });
    }
  }
  if (isBirthday(p.birthDate, world.time)) items.push({ time: '종일', label: '내 생일 🎂', kind: 'birthday' });
  for (const npc of Object.values(world.npcs)) {
    if (npc.alive && ['parent', 'sibling', 'spouse', 'child'].includes(npc.kind) && isBirthday(npc.birthDate, world.time) && npc.age > 0) {
      items.push({ time: '종일', label: `${npc.name} 생일`, kind: 'birthday' });
    }
  }
  if (world.pendingEvent) items.push({ time: '지금', label: world.pendingEvent.title, kind: 'event' });
  // 학기 시험 응시 가능
  if (school && p.lastExamSeason !== currentSemester(world.time)) {
    items.push({ time: '자유', label: '이번 학기 시험 응시 가능', kind: 'event' });
  }
  return items;
}

export function stageProgress(world: World): { stageIndex: number; nextStage: string | null; nextAge: number | null } {
  const stage = getLifeStage(world.player.stage);
  const index = LIFE_STAGES.findIndex((item) => item.id === stage.id);
  const next = LIFE_STAGES[index + 1];
  return { stageIndex: index, nextStage: next?.label ?? null, nextAge: next?.ageMin ?? null };
}

export { currentSemester, addDays, formatWon };
