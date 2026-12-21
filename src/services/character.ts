import {
  FEMALE_GIVEN_NAMES,
  MALE_GIVEN_NAMES,
  SCHOOL_NAMES,
  SURNAMES,
} from '../constants/names';
import {
  GENETIC_TRAITS,
  NPC_GOALS,
  NPC_JOBS,
  NPC_TRAITS,
  PERSONALITY_TRAITS,
  TALENTS,
  getGeneticTrait,
  getPersonalityTrait,
  getTalent,
} from '../constants/traits';
import { REGION_IDS, getRegion } from '../constants/regions';
import { emptyAbilities, emptySkills, ABILITY_KEYS } from '../constants/abilities';
import { getLifeStage, stageFromAge } from '../constants/lifeStages';
import type {
  AbilityKey,
  AbilityScores,
  Gender,
  GameDate,
  GeneticTrait,
  Npc,
  NpcKind,
  Player,
  RegionId,
  RelationState,
  World,
} from '../types/game';
import { createRng, hashString, type Rng } from './rng';
import { addDays, computeWeather, dateToGameTime, formatDateLabel, getAge } from './time';

export function pickGivenName(rng: Rng, gender: Gender): string {
  return rng.pick(gender === 'male' ? MALE_GIVEN_NAMES : FEMALE_GIVEN_NAMES);
}

export function randomAbilities(rng: Rng, base: number, spread: number): AbilityScores {
  const scores = emptyAbilities();
  for (const key of ABILITY_KEYS) {
    scores[key] = clampAbility(base + rng.int(-spread, spread));
  }
  return scores;
}

export function clampAbility(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function reputationLabel(score: number): string {
  if (score >= 85) return '존경받는 사람';
  if (score >= 70) return '소문난 인재';
  if (score >= 55) return '인정받는 사람';
  if (score >= 40) return '평범한 사람';
  if (score >= 25) return '조용한 사람';
  return '무명';
}

export function moodLabel(mood: number, stress: number): string {
  if (stress >= 75) return '극도로 지침';
  if (mood >= 80) return '기쁨';
  if (mood >= 65) return '평온';
  if (mood >= 45) return '무난함';
  if (mood >= 30) return '가라앉음';
  return '우울함';
}

export function randomAppearance(rng: Rng, base = 50): Npc['appearance'] {
  const faces = ['둥근 얼굴', '갈래머리', '갸름한 얼굴', '각진 얼굴', '부드러운 인상'];
  const hairs = ['흑발 단발', '흑발 긴머리', '짧은 머리', '갈색 머리', '웨이브 머리'];
  const styles = ['깔끔한 캐주얼', '밝은 스타일', '차분한 무채색', '활동적인 차림', '단정한 정장'];
  return {
    face: rng.pick(faces),
    hair: rng.pick(hairs),
    style: rng.pick(styles),
    score: clampAbility(base + rng.int(-15, 20)),
  };
}

export function randomPhone(rng: Rng): string {
  return `010-${rng.int(2000, 9999)}-${rng.int(1000, 9999)}`;
}

export interface CreateNpcOptions {
  kind: NpcKind;
  gender?: Gender;
  age?: number;
  surname?: string;
  givenName?: string;
  regionId?: RegionId;
  birthDate?: GameDate;
  wealth?: number;
  jobTitle?: string;
  met?: boolean;
  parentIds?: string[];
  siblingIds?: string[];
  lifeStatus?: string;
  abilityBase?: number;
  traitPool?: string[];
  bio?: string;
  since?: string;
}

export function createNpc(rng: Rng, id: string, opts: CreateNpcOptions, today: GameDate): Npc {
  const gender = opts.gender ?? (rng.chance(0.5) ? 'male' : 'female');
  const surname = opts.surname ?? rng.pick(SURNAMES);
  const givenName = opts.givenName ?? pickGivenName(rng, gender);
  const age = opts.age ?? rng.int(20, 40);
  const birthDate = opts.birthDate ?? addDays({ year: today.year - age, month: today.month, day: today.day }, -rng.int(0, 300));
  const actualAge = opts.age ?? getAge(birthDate, today);

  let jobTitle = opts.jobTitle ?? '';
  if (!jobTitle) {
    if (actualAge < 7) jobTitle = '미취학';
    else if (actualAge < 13) jobTitle = '초등학생';
    else if (actualAge < 16) jobTitle = '중학생';
    else if (actualAge < 19) jobTitle = '고등학생';
    else {
      const candidates = NPC_JOBS.filter((job) => actualAge >= job.minAge && actualAge <= job.maxAge);
      jobTitle = candidates.length > 0 ? rng.pick(candidates).title : '무직';
    }
  }

  const personalityPool = (opts.traitPool ?? NPC_TRAITS).length > 0 ? opts.traitPool ?? NPC_TRAITS : NPC_TRAITS;
  const personality: string[] = [];
  while (personality.length < 3) {
    const t = rng.pick(personalityPool);
    if (!personality.includes(t)) personality.push(t);
  }

  const abilities = randomAbilities(rng, opts.abilityBase ?? 45, 18);
  if (actualAge < 19) {
    abilities.technical = clampAbility(abilities.technical - 15);
    abilities.confidence = clampAbility(abilities.confidence - 10);
  }

  const lifeStatus = opts.lifeStatus ?? deriveLifeStatus(actualAge);
  const jobId = null;

  return {
    id,
    kind: opts.kind,
    name: `${surname}${givenName}`,
    gender,
    birthDate,
    age: actualAge,
    appearance: randomAppearance(rng, abilities.appearance),
    personality,
    traits: [rng.pick(NPC_TRAITS), rng.pick(NPC_TRAITS)].filter((v, i, a) => a.indexOf(v) === i),
    abilities,
    familyDescription: '',
    jobId,
    jobTitle,
    company: actualAge >= 19 && !['미취학', '학생', '무직'].includes(jobTitle) ? `${getRegion(opts.regionId ?? 'seoul').shortName} 지역` : null,
    wealth: opts.wealth ?? rng.int(0, 30) * 1_000_000,
    goals: [rng.pick(NPC_GOALS), rng.pick(NPC_GOALS)].filter((v, i, a) => a.indexOf(v) === i),
    emotion: { mood: rng.int(55, 85), label: '평온' },
    schedule: buildNpcSchedule(jobTitle, actualAge),
    regionId: opts.regionId ?? 'seoul',
    alive: true,
    lifeLog: [],
    phone: randomPhone(rng),
    met: opts.met ?? true,
    since: opts.since ?? formatDateLabel(today, true),
    bio: opts.bio ?? '',
    spouseId: null,
    parentIds: opts.parentIds ?? [],
    childIds: [],
    siblingIds: opts.siblingIds ?? [],
    lifeStatus,
  };
}

export function deriveLifeStatus(age: number): string {
  if (age < 7) return '미취학 아동';
  if (age < 13) return '초등학생';
  if (age < 16) return '중학생';
  if (age < 19) return '고등학생';
  if (age < 23) return '대학생·사회초년생';
  if (age < 60) return '직장인';
  return '은퇴';
}

export function buildNpcSchedule(jobTitle: string, age: number): Npc['schedule'] {
  if (age < 7) {
    return [
      { startHour: 7, endHour: 9, activity: '아침 준비' },
      { startHour: 9, endHour: 18, activity: '집에서 놀기' },
      { startHour: 21, endHour: 7, activity: '잠자기' },
    ];
  }
  if (age < 19) {
    return [
      { startHour: 7, endHour: 8, activity: '등교 준비' },
      { startHour: 8, endHour: 15, activity: '학교 수업' },
      { startHour: 16, endHour: 18, activity: '숙제·친구와 놀기' },
      { startHour: 22, endHour: 7, activity: '잠자기' },
    ];
  }
  if (jobTitle === '전업주부') {
    return [
      { startHour: 7, endHour: 9, activity: '집안일' },
      { startHour: 9, endHour: 17, activity: '가사·장보기' },
      { startHour: 19, endHour: 22, activity: '가족 시간' },
      { startHour: 23, endHour: 7, activity: '잠자기' },
    ];
  }
  if (jobTitle === '무직' || age >= 65) {
    return [
      { startHour: 8, endHour: 10, activity: '아침 산책' },
      { startHour: 10, endHour: 17, activity: '여유로운 낮' },
      { startHour: 23, endHour: 7, activity: '잠자기' },
    ];
  }
  return [
    { startHour: 7, endHour: 9, activity: '출근 준비' },
    { startHour: 9, endHour: 18, activity: '일하기' },
    { startHour: 19, endHour: 22, activity: '저녁·휴식' },
    { startHour: 23, endHour: 7, activity: '잠자기' },
  ];
}

/** 부모의 외모·능력치에서 플레이어의 유전 능력치를 계산한다 */
function inheritAbilities(rng: Rng, father: AbilityScores, mother: AbilityScores, traits: GeneticTrait[]): AbilityScores {
  const scores = emptyAbilities();
  const base: Record<AbilityKey, [number, number]> = {
    health: [42, 62],
    stamina: [36, 56],
    intelligence: [24, 44],
    social: [26, 44],
    appearance: [38, 62],
    confidence: [24, 44],
    resilience: [30, 50],
    technical: [4, 18],
  };
  for (const key of ABILITY_KEYS) {
    const parentAvg = (father[key] + mother[key]) / 2;
    const [lo, hi] = base[key];
    const inherited = lo + ((hi - lo) * parentAvg) / 100;
    scores[key] = clampAbility(inherited + rng.int(-5, 5));
  }
  for (const trait of traits) {
    if (trait.abilityBonus) {
      for (const [key, bonus] of Object.entries(trait.abilityBonus)) {
        scores[key as AbilityKey] = clampAbility(scores[key as AbilityKey] + (bonus ?? 0));
      }
    }
  }
  return scores;
}

export interface NewLifeOptions {
  givenName?: string;
  surname?: string;
  gender?: Gender;
  seed?: number;
  currentDate?: GameDate;
}

export function createNewWorld(options: NewLifeOptions = {}): World {
  const seed = options.seed ?? Math.floor(Math.random() * 0xffffffff);
  const rng = createRng(seed);
  const today = options.currentDate ?? localToday();
  const birthRegionId = rng.pick(REGION_IDS);
  const region = getRegion(birthRegionId);
  const gender: Gender = options.gender ?? (rng.chance(0.5) ? 'male' : 'female');
  const surname = options.surname?.trim() || rng.pick(SURNAMES);
  const givenName = options.givenName?.trim() || pickGivenName(rng, gender);
  const fullName = `${surname}${givenName}`;

  const birthDate: GameDate = { ...today };
  const startTime = dateToGameTime(birthDate, 8, 0);

  /* ---------- 가정환경 5단계 ---------- */
  const tierRoll = rng.next();
  type Tier = { id: string; label: string; min: number; max: number; prob: number };
  const tiers: Tier[] = [
    { id: 'very_poor', label: '매우 어려움', min: 0, max: 3_000_000, prob: 0.15 },
    { id: 'poor', label: '어려움', min: 3_000_000, max: 30_000_000, prob: 0.25 },
    { id: 'normal', label: '보통', min: 30_000_000, max: 150_000_000, prob: 0.35 },
    { id: 'comfortable', label: '여유로움', min: 150_000_000, max: 500_000_000, prob: 0.15 },
    { id: 'rich', label: '매우 여유로움', min: 500_000_000, max: 3_000_000_000, prob: 0.1 },
  ];
  let acc = 0;
  let tier = tiers[2];
  for (const t of tiers) {
    acc += t.prob;
    if (tierRoll <= acc) {
      tier = t;
      break;
    }
  }
  let householdWealth = Math.round((tier.min + (tier.max - tier.min) * rng.next()) / 100_000) * 100_000;

  /* ---------- 부모 2명 ---------- */
  const fatherAge = rng.int(27, 46);
  const motherAge = rng.int(25, 43);
  const fatherBirth = addDays({ year: birthDate.year - fatherAge, month: rng.int(1, 12), day: rng.int(1, 28) }, 0);
  const motherBirth = addDays({ year: birthDate.year - motherAge, month: rng.int(1, 12), day: rng.int(1, 28) }, 0);
  const pickJob = (age: number): string => {
    const list = NPC_JOBS.filter((job) => age >= job.minAge && age <= job.maxAge);
    return list.length > 0 ? rng.pick(list).title : '회사원';
  };
  const fatherJob = pickJob(fatherAge);
  const motherJob = rng.chance(0.28) ? '전업주부' : pickJob(motherAge);

  // 부모의 유전 특성
  const parentTraitPool = rng.shuffle(GENETIC_TRAITS);
  const fatherTraits = [parentTraitPool[0], parentTraitPool[1]];
  const motherTraits = [parentTraitPool[2], parentTraitPool[3]];
  const fatherAbilities = randomAbilities(rng, 48, 18);
  const motherAbilities = randomAbilities(rng, 48, 18);
  // 부모 외모 능력치 반영
  fatherAbilities.appearance = clampAbility(rng.int(35, 75));
  motherAbilities.appearance = clampAbility(rng.int(40, 80));

  const father = createNpc(
    rng,
    'parent_father',
    {
      kind: 'parent',
      gender: 'male',
      age: fatherAge,
      surname,
      givenName: pickGivenName(rng, 'male'),
      regionId: birthRegionId,
      birthDate: fatherBirth,
      wealth: Math.round(householdWealth * 0.6),
      jobTitle: fatherJob,
      met: true,
      abilityBase: 48,
      bio: `${fullName}의 아버지`,
    },
    birthDate,
  );
  father.abilities = fatherAbilities;
  father.appearance = randomAppearance(rng, fatherAbilities.appearance);
  father.personality = rng.shuffle(PERSONALITY_TRAITS).slice(0, 3).map((t) => t.label);

  const mother = createNpc(
    rng,
    'parent_mother',
    {
      kind: 'parent',
      gender: 'female',
      age: motherAge,
      surname: rng.pick(SURNAMES),
      givenName: pickGivenName(rng, 'female'),
      regionId: birthRegionId,
      birthDate: motherBirth,
      wealth: householdWealth - father.wealth,
      jobTitle: motherJob,
      met: true,
      abilityBase: 48,
      bio: `${fullName}의 어머니`,
    },
    birthDate,
  );
  mother.abilities = motherAbilities;
  mother.appearance = randomAppearance(rng, motherAbilities.appearance);
  mother.personality = rng.shuffle(PERSONALITY_TRAITS).slice(0, 3).map((t) => t.label);

  father.spouseId = 'parent_mother';
  mother.spouseId = 'parent_father';

  const npcs: Record<string, Npc> = {
    [father.id]: father,
    [mother.id]: mother,
  };

  /* ---------- 형제자매 0~4명 ---------- */
  const siblingRoll = rng.next();
  const siblingCount = siblingRoll < 0.2 ? 0 : siblingRoll < 0.55 ? 1 : siblingRoll < 0.8 ? 2 : siblingRoll < 0.95 ? 3 : 4;
  const siblingIds: string[] = [];
  const siblingAges: number[] = [];
  for (let i = 0; i < siblingCount; i += 1) {
    const id = `sibling_${i + 1}`;
    const sibGender: Gender = rng.chance(0.5) ? 'male' : 'female';
    // 형제자매는 모두 플레이어보다 먼저 태어난 위 형제로 생성한다 (0~14살 차이)
    const gap = rng.int(1, 12);
    let sibBirth = addDays({ year: birthDate.year - gap, month: rng.int(1, 12), day: rng.int(1, 28) }, 0);
    if (getAge(sibBirth, birthDate) < gap) {
      // 아직 생일이 지나지 않은 경우 한 살 더 앞선 해에 태어난 것으로 맞춘다
      sibBirth = { ...sibBirth, year: sibBirth.year - 1 };
    }
    const sibAgeAtBirth = Math.max(1, getAge(sibBirth, birthDate));
    const relationWord = sibGender === 'male' ? (gender === 'male' ? '형' : '오빠') : gender === 'male' ? '누나' : '언니';
    const sibling = createNpc(
      rng,
      id,
      {
        kind: 'sibling',
        gender: sibGender,
        birthDate: sibBirth,
        age: sibAgeAtBirth,
        surname,
        givenName: pickGivenName(rng, sibGender),
        regionId: birthRegionId,
        met: true,
        parentIds: [father.id, mother.id],
        abilityBase: 42,
        traitPool: NPC_TRAITS,
        bio: `${fullName}의 ${sibAgeAtBirth}살 위 ${relationWord}`,
      },
      birthDate,
    );
    // 나이에 맞는 학년
    sibling.jobTitle = sibling.age < 7 ? '미취학' : sibling.age < 13 ? '초등학생' : sibling.age < 16 ? '중학생' : '고등학생';
    sibling.jobId = null;
    sibling.company = null;
    sibling.wealth = 0;
    sibling.schedule = buildNpcSchedule(sibling.jobTitle, sibling.age);
    siblingIds.push(id);
    siblingAges.push(sibling.age);
    npcs[id] = sibling;
  }

  /* ---------- 유전 특성 상속 ---------- */
  const allParentTraits = [...fatherTraits, ...motherTraits];
  const inherited: GeneticTrait[] = [];
  if (allParentTraits.length > 0) {
    inherited.push(allParentTraits[0]);
    if (rng.chance(0.55) && allParentTraits[1]) inherited.push(allParentTraits[1]);
    if (rng.chance(0.2)) {
      const extra = rng.pick(GENETIC_TRAITS);
      if (!inherited.find((t) => t.id === extra.id)) inherited.push(extra);
    }
  }
  // 가계 재산 보정
  for (const trait of inherited) {
    if (trait.wealthMod) {
      householdWealth = Math.round(householdWealth * trait.wealthMod);
    }
  }
  const appliedWealth = father.wealth + mother.wealth;
  if (appliedWealth > 0) {
    const diff = householdWealth - appliedWealth;
    father.wealth += Math.round(diff * 0.6);
    mother.wealth += diff - Math.round(diff * 0.6);
  }

  const playerAbilities = inheritAbilities(rng, father.abilities, mother.abilities, inherited);

  /* ---------- 성격 · 재능 ---------- */
  const personalityDefs = rng.shuffle(PERSONALITY_TRAITS).slice(0, rng.int(2, 3));
  const personality = personalityDefs.map((t) => t.id);
  for (const trait of personalityDefs) {
    if (trait.abilityHint) {
      for (const [key, value] of Object.entries(trait.abilityHint)) {
        playerAbilities[key as AbilityKey] = clampAbility(playerAbilities[key as AbilityKey] + (value ?? 0));
      }
    }
  }
  const talentDefs = rng.shuffle(TALENTS).slice(0, rng.int(1, 2));
  const talents = talentDefs.map((t) => t.id);

  /* ---------- 플레이어 ---------- */
  const player: Player = {
    id: 'player',
    name: fullName,
    surname,
    givenName,
    gender,
    birthDate,
    birthRegionId,
    regionId: birthRegionId,
    placeId: 'home',
    abilities: playerAbilities,
    stage: 'newborn',
    personality,
    talents,
    geneticTraits: inherited,
    emotion: { mood: 72, stress: 12, label: '평온' },
    experiences: [
      { id: 'birth', label: '세상에 태어남', count: 1, lastDate: formatDateLabel(birthDate, true) },
    ],
    skills: emptySkills(),
    reputation: { score: 20, label: reputationLabel(20) },
    money: 0, // 출생 시 개인 재산 0원
    savings: 0,
    loans: [],
    assets: { car: null, homeValue: 0 },
    housing: {
      type: 'with_parents',
      deposit: 0,
      monthlyRent: 0,
      regionId: birthRegionId,
      name: '부모님 집',
      contractEndDate: null,
    },
    education: { current: null, history: [], highest: 'none', universityName: null, major: null, universityGraduated: false },
    career: {
      jobId: null,
      jobTitle: null,
      company: null,
      level: 0,
      salaryMonthly: 0,
      experienceMonths: 0,
      performance: 0,
      status: 'none',
      history: [],
      certifications: [],
      lastPromotionDate: null,
      partTimeHistory: {},
    },
    healthConditions: [],
    alive: true,
    goals: [],
    needs: { hunger: 82, energy: 78, cleanliness: 92 },
    lastExamSeason: null,
    examTakenThisSeason: false,
    semesterStudyMinutes: 0,
    studySessionsThisSemester: 0,
    workDaysThisMonth: 0,
    workDaysRequired: 20,
    lastJobApplyDay: null,
    lastGiftDay: null,
    totalEarned: 0,
    totalSpent: 0,
    pregnancy: null,
    marriedDate: null,
    lastBirthdayYear: birthDate.year,
  };

  /* ---------- 관계 초기값 ---------- */
  const relations: Record<string, RelationState> = {};
  const birthMemoryText = `${fullName}이(가) ${region.name}에서 태어났다.`;

  relations[father.id] = {
    npcId: father.id,
    trust: rng.int(78, 92),
    intimacy: rng.int(80, 94),
    conflict: rng.int(3, 12),
    memories: [{ id: 'mem_birth', dateLabel: formatDateLabel(birthDate, true), text: birthMemoryText, weight: 3 }],
    lastInteractionDay: Math.floor(Date.now() / 86_400_000),
    interactionCount: 1,
  };
  relations[mother.id] = {
    npcId: mother.id,
    trust: rng.int(80, 94),
    intimacy: rng.int(84, 96),
    conflict: rng.int(2, 10),
    memories: [{ id: 'mem_birth', dateLabel: formatDateLabel(birthDate, true), text: birthMemoryText, weight: 3 }],
    lastInteractionDay: Math.floor(Date.now() / 86_400_000),
    interactionCount: 1,
  };
  for (const id of siblingIds) {
    const sibling = npcs[id];
    const label = sibling.age > 0 ? '동생이 세상에 온 것을 처음 보았다.' : '함께 태어난 형제자매다.';
    relations[id] = {
      npcId: id,
      trust: rng.int(55, 82),
      intimacy: rng.int(55, 85),
      conflict: rng.int(5, 22),
      memories: [{ id: `mem_${id}`, dateLabel: formatDateLabel(birthDate, true), text: label, weight: 2 }],
      lastInteractionDay: Math.floor(Date.now() / 86_400_000),
      interactionCount: 1,
    };
  }
  // 형제자매끼리 siblingIds 연결
  for (const id of siblingIds) {
    npcs[id].siblingIds = siblingIds.filter((other) => other !== id);
  }

  /* ---------- 대화 스레드 ---------- */
  const threads: World['threads'] = [];
  const dayNum = Math.floor(Date.now() / 86_400_000);
  const parentGreetings: Record<string, string> = {
    parent_mother: `우리 ${givenName}아, 태어나줘서 정말 고마워. 건강하게 자라자!`,
    parent_father: `${givenName}야, 드디어 만났구나. 아빠가 든든하게 지켜줄게.`,
  };
  for (const parent of [mother, father]) {
    threads.push({
      id: `dm:${parent.id}`,
      type: 'dm',
      title: parent.name,
      participantIds: [parent.id],
      messages: [
        {
          id: `msg_${parent.id}_1`,
          senderId: parent.id,
          text: parent.id === 'parent_mother' ? parentGreetings.parent_mother : parentGreetings.parent_father,
          timeLabel: `${birthDate.month}월 ${birthDate.day}일 08:30`,
          kind: 'text',
          mood: 'happy',
        },
      ],
      unread: parent.id === 'parent_mother' ? 1 : 0,
      lastActivityDay: dayNum,
    });
  }

  /* ---------- 타임라인 · 일기 ---------- */
  const dateLabel = formatDateLabel(birthDate, true);
  const familyLabel = `아버지 ${father.name}(${fatherAge}세, ${fatherJob}), 어머니 ${mother.name}(${motherAge}세, ${motherJob})`;
  const siblingSummary =
    siblingCount === 0
      ? '외동으로 태어났다.'
      : `${siblingCount}명의 형제자매가 있다: ${siblingIds.map((id) => npcs[id].name).join(', ')}.`;
  const tierParents = tier.label;

  const timeline: World['timeline'] = [
    { id: 'tl_birth', dateLabel, category: 'birth', text: `${region.name}에서 ${fullName}이(가) 태어났다.`, detail: `성별: ${gender === 'male' ? '남아' : '여아'} · 가정환경: ${tierParents}` },
    { id: 'tl_family', dateLabel, category: 'family', text: `가족이 생겼다. ${familyLabel}.`, detail: siblingSummary },
    { id: 'tl_traits', dateLabel, category: 'ability', text: `타고난 특성: ${inherited.map((t) => t.label).join(', ') || '특별한 유전 특성 없음'} · 성격: ${personality.map((id) => getPersonalityTrait(id)?.label ?? id).join(', ')} · 재능: ${talents.map((id) => getTalent(id)?.label ?? id).join(', ')}` },
    { id: 'tl_place', dateLabel, category: 'family', text: `${region.name}의 ${region.environment}에서 첫날을 보냈다.`, detail: `가구 재산 ${new Intl.NumberFormat('ko-KR').format(householdWealth)}원 (플레이어 개인 재산 0원과 분리)` },
  ];

  const diary: World['diary'] = [
    {
      id: 'diary_birth',
      dateLabel,
      title: '세상에 태어난 날',
      text: `${familyLabel}. ${siblingSummary} 부모님 품에 안겨 첫 잠을 잤다. 앞으로 어떤 인생이 펼쳐질까?`,
      mood: '설렘',
    },
  ];

  const firstNews = {
    id: 'news_1',
    dateLabel,
    category: region.type === 'metropolis' ? '사회' : '지역',
    title: `${region.name} 오늘의 소식`,
    body: `${region.shortName} 지역은 ${region.industries.join(', ')} 분야가 발달해 있다. 오늘 날씨는 ${computeWeather(birthDate, seed).condition}, 기온은 ${computeWeather(birthDate, seed).temperatureC}도다.`,
  };

  const world: World = {
    version: 2,
    seed,
    rngState: rng.state,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    time: startTime,
    weather: computeWeather(birthDate, seed),
    player,
    npcs,
    relations,
    threads,
    timeline,
    diary,
    news: [firstNews],
    promises: [],
    unlockedRegionIds: [birthRegionId],
    flags: {
      familyTier: tier.id,
      familyTierLabel: tier.label,
      householdWealth,
      siblingCount,
    },
    pendingEvent: null,
    eventHistory: [],
    groupCounter: 0,
    npcCounter: siblingCount,
    ending: null,
    lastMonthlySettlement: `${birthDate.year}-${String(birthDate.month).padStart(2, '0')}`,
    lastWeeklyAllowanceDay: Math.floor(Date.now() / 86_400_000),
    lastNewsDay: Math.floor(Date.now() / 86_400_000),
    nextEventCheckDay: Math.floor(Date.now() / 86_400_000),
  };

  // 출생 사건 자동 기록 + 초기 일정
  world.weather = computeWeather(world.time, seed);
  return world;
}

export function localToday(): GameDate {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

/** 나이에 맞는 인생 단계 갱신 */
export function refreshPlayerStage(world: World): void {
  const age = getAge(world.player.birthDate, world.time);
  world.player.stage = stageFromAge(age);
}

/** 부모(가구) 총 재산 — 플레이어 개인 재산과 별개 */
export function householdWealth(world: World): number {
  let total = 0;
  for (const npc of Object.values(world.npcs)) {
    if (npc.kind === 'parent') {
      total += npc.wealth;
      if (npc.alive && npc.spouseId && world.npcs[npc.spouseId] && npc.id < npc.spouseId) {
        total += 0; // 배우자 재산은 각자 필드에 있으므로 중복 합산하지 않는다
      }
    }
  }
  return total;
}

/** 부모 재산 변동 (플레이어 돈과 분리) */
export function adjustParentWealth(world: World, delta: number): void {
  const parents = Object.values(world.npcs).filter((npc) => npc.kind === 'parent' && npc.alive);
  if (parents.length === 0) return;
  const per = Math.round(delta / parents.length);
  for (const parent of parents) {
    parent.wealth = Math.max(0, parent.wealth + per);
  }
}

/** 플레이어 아바타/가족 정보용 유틸: 나이 */
export function playerAge(world: World): number {
  return getAge(world.player.birthDate, world.time);
}

export function playerStageLabel(world: World): string {
  return getLifeStage(world.player.stage).label;
}

/** 테스트/디버그용이 아닌 실제 게임 함수: 이름 변경 등은 제공하지 않는다 */
export function summarizePlayer(world: World): string {
  return `${world.player.name} · ${getLifeStage(world.player.stage).label} · ${getRegion(world.player.regionId).name}`;
}

/** 새 가족 구성원의 외형·성격 초기값 (자녀·입양 등 확장용) */
export function createChildSpec(rng: Rng, parentSurname: string, gender: Gender, today: GameDate) {
  return {
    kind: 'child' as NpcKind,
    gender,
    age: 0,
    surname: parentSurname,
    givenName: pickGivenName(rng, gender),
    birthDate: today,
    abilityBase: 40,
    bio: '새로 태어난 아이',
  };
}

/** 학교 이름 추출 (연출용) */
export function schoolNameFor(level: keyof typeof SCHOOL_NAMES, rng: Rng): string {
  return rng.pick(SCHOOL_NAMES[level]);
}

/** 유전 특성 라벨 조회 (화면용) */
export function describeGeneticTrait(id: string): string {
  return getGeneticTrait(id)?.label ?? id;
}

export { hashString };
