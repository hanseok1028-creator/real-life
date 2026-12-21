import { CERTIFICATIONS, SCHOOL_LEVEL_RANK, SCHOOL_LEVEL_LABEL } from '../constants/education';
import { COMPANIES, FEMALE_GIVEN_NAMES, MALE_GIVEN_NAMES, SURNAMES } from '../constants/names';
import { JOBS, PART_TIME_JOBS, getJob, getPartTimeJob, type JobDefinition, type PartTimeJob } from '../constants/jobs';
import { getRegion } from '../constants/regions';
import type { AbilityKey, World } from '../types/game';
import {
  addDiary,
  addExperience,
  addSkill,
  clamp100,
  ensureRelation,
  formatManWon,
  formatWon,
  logTimeline,
  nowDateLabel,
  updateMood,
} from './core';
import { createNpc } from './character';
import { createRng } from './rng';
import { dayIndex, getAge, getHolidayName, weekdayIndex } from './time';

export function isJobAvailableInRegion(job: JobDefinition, regionId: World['player']['regionId']): boolean {
  const region = getRegion(regionId);
  if (!job.industries || job.industries.length === 0) return true;
  return job.industries.some((industry) => region.industries.includes(industry)) || region.jobOpportunity >= 80;
}

export function jobsForRegion(world: World): JobDefinition[] {
  return JOBS.filter((job) => isJobAvailableInRegion(job, world.player.regionId));
}

export function jobRequirementCheck(world: World, job: JobDefinition): { eligible: boolean; reasons: string[] } {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  const reasons: string[] = [];
  if (age < job.minAge) reasons.push(`만 ${job.minAge}세 이상 (현재 ${age}세)`);
  if (SCHOOL_LEVEL_RANK[player.education.highest] < SCHOOL_LEVEL_RANK[job.education]) {
    reasons.push(`${SCHOOL_LEVEL_LABEL[job.education]} 졸업 이상`);
  }
  for (const [key, value] of Object.entries(job.abilities)) {
    if ((player.abilities[key as AbilityKey] ?? 0) < (value ?? 0)) {
      reasons.push(`${keyLabel(key as AbilityKey)} ${value} 이상`);
    }
  }
  if (!isJobAvailableInRegion(job, player.regionId)) {
    reasons.push(`${getRegion(player.regionId).shortName} 지역에는 이 직종 자리가 없음`);
  }
  return { eligible: reasons.length === 0, reasons };
}

function keyLabel(key: AbilityKey): string {
  const map: Record<AbilityKey, string> = {
    health: '건강',
    stamina: '체력',
    intelligence: '지능',
    social: '사회성',
    appearance: '외모',
    confidence: '자신감',
    resilience: '정신적 회복력',
    technical: '기술 능력',
  };
  return map[key];
}

/** 취업 지원 — 호출부에서 60분 진행 */
export function applyForJob(world: World, jobId: string): { ok: boolean; message: string } {
  const player = world.player;
  const job = getJob(jobId);
  if (!job) return { ok: false, message: '직업을 찾을 수 없습니다.' };
  if (player.career.status === 'employed') return { ok: false, message: '이미 직장이 있습니다. 이직하려면 먼저 퇴사하세요.' };
  const check = jobRequirementCheck(world, job);
  if (!check.eligible) return { ok: false, message: `지원 조건이 맞지 않습니다: ${check.reasons.join(', ')}` };
  const today = dayIndex(world.time);
  if (player.lastJobApplyDay !== null && today - player.lastJobApplyDay < 2) {
    return { ok: false, message: '최근에 지원한 지 얼마 안 됐습니다. 이틀 뒤에 다시 지원하세요.' };
  }
  player.lastJobApplyDay = today;

  // 서류·면접 합격 확률
  let ratioSum = 0;
  let count = 0;
  for (const [key, required] of Object.entries(job.abilities)) {
    ratioSum += Math.min(1.4, (player.abilities[key as AbilityKey] ?? 0) / (required ?? 1));
    count += 1;
  }
  const abilityRatio = count > 0 ? ratioSum / count : 1;
  const eduBonus = (SCHOOL_LEVEL_RANK[player.education.highest] - SCHOOL_LEVEL_RANK[job.education]) * 0.12;
  const gradeBonus = player.education.current ? (player.education.current.grades - 60) / 400 : 0;
  const chance = Math.max(0.12, Math.min(0.93, 0.22 + abilityRatio * 0.42 + eduBonus + gradeBonus + player.abilities.confidence / 500 + player.reputation.score / 600));

  addExperience(world, 'job_application', '취업 지원');
  if (Math.random() > chance) {
    updateMood(world, -6, 5);
    logTimeline(world, 'career', `${job.title} 면접에서 탈락했다.`, `합격 확률 ${Math.round(chance * 100)}% · 다음 지원까지 2일`);
    return { ok: true, message: `아쉽게도 ${job.title} 면접에서 탈락했습니다. (다른 직업에 다시 지원해 보세요)` };
  }

  const region = getRegion(player.regionId);
  const regionFactor = 0.92 + region.jobOpportunity / 500;
  const baseSalary = Math.round((job.salaryMonthly * regionFactor) / 10_000) * 10_000;
  const company = COMPANIES[Math.floor(Math.random() * COMPANIES.length)];
  const firstLevel = job.levels[0];
  player.career.jobId = job.id;
  player.career.jobTitle = firstLevel.title;
  player.career.company = `${company} · ${region.shortName}`;
  player.career.level = 0;
  player.career.salaryMonthly = Math.round((baseSalary * firstLevel.salaryMultiplier) / 10_000) * 10_000;
  player.career.experienceMonths = 0;
  player.career.performance = 55;
  player.career.status = 'employed';
  player.career.lastPromotionDate = nowDateLabel(world);
  player.workDaysThisMonth = 0;
  player.workDaysRequired = job.workDays.length >= 6 ? 24 : 20;
  player.placeId = job.workplace;

  // 직장 동료 NPC 1명 생성
  addColleague(world, job, company);

  logTimeline(world, 'career', `${company} ${job.title}(으)로 첫 출근했다!`, `첫 직급 ${firstLevel.title} · 월급 ${formatManWon(player.career.salaryMonthly)} (세전)`);
  addDiary(world, '첫 직장', `${company}에 ${job.title}(으)로 취업했다. 월급은 세전 ${formatManWon(player.career.salaryMonthly)}. 설레고 떨린다.`);
  updateMood(world, 16, -8);
  return { ok: true, message: `${company} ${job.title} 합격! 월급 ${formatManWon(player.career.salaryMonthly)}` };
}

function addColleague(world: World, job: JobDefinition, company: string): void {
  world.npcCounter += 1;
  const rng = createRng(world.rngState ^ world.npcCounter);
  const id = `colleague_${world.npcCounter}`;
  const gender = rng.chance(0.5) ? 'male' : 'female';
  const surname = rng.pick(SURNAMES);
  const given = rng.pick(gender === 'male' ? MALE_GIVEN_NAMES : FEMALE_GIVEN_NAMES);
  const age = rng.int(24, 50);
  const npc = createNpc(
    rng,
    id,
    {
      kind: 'colleague',
      gender,
      age,
      surname,
      givenName: given,
      regionId: world.player.regionId,
      jobTitle: job.title,
      abilityBase: 50,
      met: true,
      bio: `${company}의 ${job.title} 동료`,
    },
    world.time,
  );
  npc.company = company;
  npc.phone = `010-${rng.int(2000, 9999)}-${rng.int(1000, 9999)}`;
  npc.schedule = [
    { startHour: job.workStart, endHour: job.workEnd, activity: '일하기' },
    { startHour: 22, endHour: 7, activity: '잠자기' },
  ];
  world.npcs[id] = npc;
  world.relations[id] = {
    npcId: id,
    trust: rng.int(30, 45),
    intimacy: rng.int(20, 38),
    conflict: 0,
    memories: [{ id: `mem_${id}_meet`, dateLabel: nowDateLabel(world), text: `${company}에서 첫 인사를 나눴다.`, weight: 1 }],
    lastInteractionDay: dayIndex(world.time),
    interactionCount: 0,
  };
  world.threads.unshift({
    id: `dm:${id}`,
    type: 'dm',
    title: npc.name,
    participantIds: [id],
    messages: [
      {
        id: `msg_${id}_1`,
        senderId: id,
        text: '신입 오셨다고 들었어요! 환영합니다 😊 궁금한 거 있으면 편하게 물어보세요.',
        timeLabel: `${world.time.month}월 ${world.time.day}일 ${String(world.time.hour).padStart(2, '0')}:${String(world.time.minute).padStart(2, '0')}`,
        kind: 'text',
        mood: 'happy',
      },
    ],
    unread: 1,
    lastActivityDay: dayIndex(world.time),
  });
}

export function isWorkDayToday(world: World): boolean {
  const job = getJob(world.player.career.jobId);
  if (!job) return false;
  const wd = weekdayIndex(world.time);
  if (!job.workDays.includes(wd)) return false;
  if (getHolidayName(world.time)) return false;
  return true;
}

/** 출근하기 — 호출부에서 (workEnd-workStart)시간 진행 */
export function workShift(world: World): { ok: boolean; message: string } {
  const player = world.player;
  const job = getJob(player.career.jobId);
  if (!job || player.career.status !== 'employed') return { ok: false, message: '직장이 없습니다.' };
  if (!isWorkDayToday(world)) return { ok: false, message: '오늘은 출근하는 날이 아닙니다.' };
  const today = dayIndex(world.time);
  if (world.flags.lastWorkDay === today) return { ok: false, message: '오늘은 이미 출근했습니다.' };
  if (world.time.hour < job.workStart - 1 || world.time.hour >= job.workStart + 4) {
    return { ok: false, message: `출근 시간은 ${job.workStart}시~${job.workStart + 3}시입니다. (현재 ${world.time.hour}시)` };
  }
  world.flags.lastWorkDay = today;
  if (world.time.hour < job.workStart) {
    world.time.hour = job.workStart;
    world.time.minute = 0;
  }
  player.workDaysThisMonth += 1;
  const perfGain = 3 + Math.round(player.abilities.resilience / 40) + (player.abilities.social >= 60 ? 1 : 0);
  player.career.performance = clamp100(player.career.performance + perfGain);
  addSkill(world, 'work', 3);
  player.abilities.resilience = clamp100(player.abilities.resilience + 0.3);
  addExperience(world, 'work_day', '출근');
  player.needs.hunger = clamp100(player.needs.hunger - 25);
  player.needs.energy = clamp100(player.needs.energy - 30);
  player.emotion.stress = clamp100(player.emotion.stress + 8);
  logTimeline(world, 'career', `${player.career.company}에 출근해 하루를 일했다.`, `이번 달 출근 ${player.workDaysThisMonth}/${player.workDaysRequired}일 · 업무 성과 ${player.career.performance}`);
  return { ok: true, message: `${player.career.jobTitle}(으)로 하루 근무를 마쳤습니다.` };
}

export function workOvertime(world: World): { ok: boolean; message: string } {
  const player = world.player;
  const job = getJob(player.career.jobId);
  if (!job || player.career.status !== 'employed') return { ok: false, message: '직장이 없습니다.' };
  if (world.flags.lastWorkDay !== dayIndex(world.time)) return { ok: false, message: '먼저 출근해서 근무한 뒤에 야근할 수 있습니다.' };
  if (world.flags.lastOvertimeDay === dayIndex(world.time)) return { ok: false, message: '오늘은 이미 야근했습니다.' };
  world.flags.lastOvertimeDay = dayIndex(world.time);
  const hourly = player.career.salaryMonthly / 209;
  const overtimePay = Math.round((hourly * 1.5 * 2) / 1000) * 1000;
  player.money += overtimePay;
  player.totalEarned += overtimePay;
  player.career.performance = clamp100(player.career.performance + 4);
  player.emotion.stress = clamp100(player.emotion.stress + 8);
  player.emotion.mood = clamp100(player.emotion.mood - 4);
  player.needs.energy = clamp100(player.needs.energy - 15);
  logTimeline(world, 'career', '야근을 했다.', `야근 수당 ${formatWon(overtimePay)} · 업무 성과 ${player.career.performance}`);
  return { ok: true, message: `야근 완료 — 야근 수당 ${formatWon(overtimePay)}` };
}

/** 월간 경력 갱신 및 승진 심사 */
export function updateCareerMonthly(world: World): void {
  const player = world.player;
  if (player.career.status !== 'employed') return;
  player.career.experienceMonths += 1;
  const job = getJob(player.career.jobId);
  if (!job) return;
  const nextLevel = job.levels[player.career.level + 1];
  if (nextLevel && player.career.experienceMonths >= nextLevel.monthsRequired && player.career.performance >= 60) {
    const region = getRegion(player.regionId);
    const regionFactor = 0.92 + region.jobOpportunity / 500;
    player.career.level += 1;
    player.career.jobTitle = nextLevel.title;
    player.career.salaryMonthly = Math.round((job.salaryMonthly * regionFactor * nextLevel.salaryMultiplier) / 10_000) * 10_000;
    player.career.lastPromotionDate = nowDateLabel(world);
    player.career.performance = clamp100(player.career.performance - 15);
    logTimeline(world, 'career', `승진했다! ${nextLevel.title}이(가) 되었다.`, `월급 ${formatManWon(player.career.salaryMonthly)} (세전)`);
    addDiary(world, '승진', `드디어 ${nextLevel.title}(으)로 승진했다. 그동안의 노력이 인정받은 것 같아 뿌듯하다.`);
    updateMood(world, 14, -5);
  } else if (player.career.performance < 35 && player.career.experienceMonths > 3) {
    logTimeline(world, 'career', '업무 성과가 낮아 팀장에게 주의를 받았다.', '출근과 업무에 더 신경 쓰자');
    updateMood(world, -4, 4);
  }
}

export function resignJob(world: World, reason = '자발적 퇴사'): { ok: boolean; message: string } {
  const player = world.player;
  if (player.career.status !== 'employed') return { ok: false, message: '재직 중인 직장이 없습니다.' };
  const job = getJob(player.career.jobId);
  const prevTitle = player.career.jobTitle ?? job?.title ?? '직원';
  const prevCompany = player.career.company ?? '';
  player.career.history.push({
    jobTitle: prevTitle,
    company: prevCompany,
    period: `${nowDateLabel(world)}까지`,
    reason,
  });
  logTimeline(world, 'career', `${prevCompany}에서 ${reason}했다.`, `마지막 직급: ${prevTitle}`);
  addDiary(world, '퇴사', `${prevCompany}에서 ${prevTitle}(으)로 일한 시간을 마무리했다. ${reason === '정년 은퇴' ? '긴 직장 생활을 마치고 은퇴했다.' : '새로운 출발을 준비한다.'}`);
  player.career.jobId = null;
  player.career.jobTitle = null;
  player.career.company = null;
  player.career.level = 0;
  player.career.salaryMonthly = 0;
  player.career.performance = 0;
  player.career.experienceMonths = 0;
  player.career.status = reason === '정년 은퇴' ? 'retired' : 'none';
  player.workDaysRequired = 0;
  return { ok: true, message: reason === '정년 은퇴' ? '은퇴했습니다. 수고 많으셨습니다.' : '퇴사했습니다.' };
}

export function partTimeRequirementCheck(world: World, job: PartTimeJob): { eligible: boolean; reasons: string[] } {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  const reasons: string[] = [];
  if (age < job.minAge) reasons.push(`만 ${job.minAge}세 이상 (현재 ${age}세)`);
  for (const [key, value] of Object.entries(job.abilities ?? {})) {
    if ((player.abilities[key as AbilityKey] ?? 0) < (value ?? 0)) reasons.push(`${keyLabel(key as AbilityKey)} ${value} 이상`);
  }
  if (player.career.status === 'employed' && job.id !== 'tutor') {
    // 직장인도 주말 알바 가능하지만 평일 출근일과 겹치면 안내
  }
  return { eligible: reasons.length === 0, reasons };
}

/** 아르바이트 — 호출부에서 job.minutes 진행 */
export function workPartTime(world: World, jobId: string): { ok: boolean; message: string } {
  const player = world.player;
  const job = getPartTimeJob(jobId);
  if (!job) return { ok: false, message: '아르바이트를 찾을 수 없습니다.' };
  const check = partTimeRequirementCheck(world, job);
  if (!check.eligible) return { ok: false, message: `조건이 맞지 않습니다: ${check.reasons.join(', ')}` };
  const today = dayIndex(world.time);
  if (world.flags.lastPartTimeDay === today && world.flags.lastPartTimeJob === jobId) {
    return { ok: false, message: '오늘은 이미 이 아르바이트를 했습니다. 내일 다시 하세요.' };
  }
  if (world.time.hour < 7 || world.time.hour + job.minutes / 60 > 23) {
    return { ok: false, message: '아르바이트는 7시~23시 사이에만 할 수 있습니다.' };
  }
  world.flags.lastPartTimeDay = today;
  world.flags.lastPartTimeJob = jobId;
  const region = getRegion(player.regionId);
  const wage = Math.round((job.hourlyWage * (job.minutes / 60) * (0.95 + region.costIndex * 0.08)) / 100) * 100;
  player.money += wage;
  player.totalEarned += wage;
  player.career.partTimeHistory[job.id] = (player.career.partTimeHistory[job.id] ?? 0) + 1;
  addSkill(world, job.skill, 3);
  addSkill(world, 'work', 1);
  player.needs.energy = clamp100(player.needs.energy - 20);
  player.needs.hunger = clamp100(player.needs.hunger - 15);
  player.emotion.stress = clamp100(player.emotion.stress + 5);
  updateMood(world, -1, 2);
  addExperience(world, `parttime_${job.id}`, job.title);
  logTimeline(world, 'money', `${job.title} — ${job.minutes / 60}시간 일하고 ${formatWon(wage)}을 벌었다.`, `시급 ${formatWon(job.hourlyWage)} · ${region.shortName}`);
  return { ok: true, message: `${job.title} 완료 — ${formatWon(wage)} 벌었습니다.` };
}

export function partTimeJobsForAge(world: World): { job: PartTimeJob; eligible: boolean; reasons: string[] }[] {
  return PART_TIME_JOBS.map((job) => {
    const check = partTimeRequirementCheck(world, job);
    return { job, eligible: check.eligible, reasons: check.reasons };
  });
}

/** 자격증 취득 — 호출부에서 minutes 진행 + 비용 차감 */
export function takeCertification(world: World, certId: string): { ok: boolean; message: string } {
  const player = world.player;
  const cert = CERTIFICATIONS.find((item) => item.id === certId);
  if (!cert) return { ok: false, message: '자격증을 찾을 수 없습니다.' };
  if (player.career.certifications.includes(cert.id)) return { ok: false, message: '이미 취득한 자격증입니다.' };
  const age = getAge(player.birthDate, world.time);
  if (age < cert.minAge) return { ok: false, message: `만 ${cert.minAge}세 이상부터 응시할 수 있습니다.` };
  const abilityValue = player.abilities[cert.ability as AbilityKey] ?? 0;
  if (abilityValue < cert.requirement) return { ok: false, message: `필요 능력치가 부족합니다. (${keyLabel(cert.ability as AbilityKey)} ${cert.requirement} 이상, 현재 ${abilityValue})` };
  if (player.money + player.savings < cert.cost) return { ok: false, message: `응시료가 부족합니다. (${formatManWon(cert.cost)})` };
  const fromCash = Math.min(player.money, cert.cost);
  player.money -= fromCash;
  const rest = cert.cost - fromCash;
  if (rest > 0) player.savings -= rest;
  player.totalSpent += cert.cost;
  player.career.certifications.push(cert.id);
  player.abilities[cert.ability as AbilityKey] = clamp100(abilityValue + 2);
  addSkill(world, 'study', 2);
  addExperience(world, `cert_${cert.id}`, `${cert.label} 취득`);
  logTimeline(world, 'career', `${cert.label} 자격증을 취득했다!`, `응시료 ${formatManWon(cert.cost)}`);
  addDiary(world, `${cert.label} 취득`, `${cert.label} 시험에 합격해 자격증을 손에 넣었다.`);
  updateMood(world, 8, -4);
  return { ok: true, message: `${cert.label} 자격증 취득 완료!` };
}

export function careerSummary(world: World): string {
  const c = world.player.career;
  if (c.status === 'employed') return `${c.company ?? ''} ${c.jobTitle ?? ''}`.trim();
  if (c.status === 'retired') return '은퇴';
  if (world.player.education.current) return '학생';
  return '무직';
}

export function workHoursLabel(world: World): string {
  const job = getJob(world.player.career.jobId);
  if (!job) return '';
  return `${job.workStart}:00~${job.workEnd}:00`;
}

export { ensureRelation };
