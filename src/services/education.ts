import { SCHOOL_LEVEL_LABEL, SCHOOL_YEARS, UNIVERSITY_TUITION } from '../constants/education';
import { SCHOOL_NAMES, UNIVERSITY_MAJORS } from '../constants/names';
import type { SchoolLevel, SchoolState, World } from '../types/game';
import type { Rng } from './rng';
import {
  addDiary,
  addExperience,
  addSkill,
  adjustRelation,
  clamp100,
  formatManWon,
  logTimeline,
  nowDateLabel,
  updateMood,
} from './core';
import { currentSemester, getAge, getHolidayName, weekdayIndex } from './time';

export function isSchoolDay(world: World): boolean {
  const day = weekdayIndex(world.time);
  if (day === 0 || day === 6) return false;
  if (getHolidayName(world.time)) return false;
  return true;
}

export function schoolLevelLabel(level: SchoolLevel): string {
  return SCHOOL_LEVEL_LABEL[level];
}

export function currentSchool(world: World): SchoolState | null {
  return world.player.education.current;
}

export function isStudent(world: World): boolean {
  return world.player.education.current !== null;
}

/** 생일(새 학년)마다 진급·졸업·입학을 처리한다 */
export function syncSchoolOnBirthday(world: World, rng: Rng): void {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  const edu = player.education;

  if (edu.current) {
    const cur = edu.current;
    if (cur.level === 'university') {
      cur.grade += 1;
      if (cur.grade > SCHOOL_YEARS.university) {
        edu.history.push({
          level: 'university',
          name: cur.name,
          graduatedDate: nowDateLabel(world),
          finalGrades: cur.grades,
        });
        edu.highest = 'university';
        edu.universityGraduated = true;
        edu.current = null;
        logTimeline(world, 'school', `${cur.name} ${cur.major ?? ''} 학과를 졸업했다!`, `최종 성적 ${cur.grades}점`);
        addDiary(world, '대학 졸업', `${cur.name}을(를) 졸업했다. 캠퍼스를 떠나 사회로 나갈 준비가 되었다.`);
        updateMood(world, 12, -5);
      }
      return;
    }

    cur.grade += 1;
    if (cur.grade > SCHOOL_YEARS[cur.level]) {
      // 졸업
      edu.history.push({
        level: cur.level,
        name: cur.name,
        graduatedDate: nowDateLabel(world),
        finalGrades: cur.grades,
      });
      if (cur.level === 'elementary' || cur.level === 'middle' || cur.level === 'high') {
        edu.highest = cur.level;
      }
      logTimeline(world, 'school', `${cur.name}을(를) 졸업했다!`, `${schoolLevelLabel(cur.level)} 졸업 · 성적 ${cur.grades}점`);
      addDiary(world, `${schoolLevelLabel(cur.level)} 졸업`, `${cur.name}에서의 시간을 마무리했다. 졸업식에서 친구들과 사진을 찍었다.`);
      updateMood(world, 8, -3);
      edu.current = null;

      // 다음 학교 입학
      if (cur.level === 'elementary' && age === 13) {
        enrollSchool(world, rng, 'middle');
      } else if (cur.level === 'middle' && age === 16) {
        enrollSchool(world, rng, 'high');
      }
      return;
    }
    return;
  }

  // 입학 (7세 초등학교)
  if (age === 7 && (edu.highest === 'none' || edu.highest === 'elementary')) {
    enrollSchool(world, rng, 'elementary');
  }
}

export function enrollSchool(world: World, rng: Rng, level: SchoolLevel): void {
  const region = world.player.regionId;
  const name = rng.pick(SCHOOL_NAMES[level]);
  const school: SchoolState = {
    level,
    name,
    grade: 1,
    attendance: 100,
    grades: 60,
    examScore: 0,
    semestersCompleted: 0,
  };
  world.player.education.current = school;
  if (level === 'elementary') world.player.education.highest = 'none';
  logTimeline(world, 'school', `${name}에 입학했다!`, schoolLevelLabel(level));
  addDiary(world, `${name} 입학`, `새 가방을 메고 ${name} 교문을 들어섰다. ${region}의 새 학교에서 앞으로 6년? 아니 ${SCHOOL_YEARS[level]}년을 보내게 된다.`);
  addExperience(world, 'school_entry', `${schoolLevelLabel(level)} 입학`);
  updateMood(world, 6, 2);

  // 입학하면 반 친구 1~2명과 담임 선생님이 생긴다
  const friendCount = level === 'elementary' ? 1 : 2;
  for (let i = 0; i < friendCount; i += 1) {
    createClassmateFriend(world, rng, level);
  }
  createTeacherNpc(world, rng, level, name);
}

/** 담임 선생님(대학은 지도교수) NPC를 만든다 */
function createTeacherNpc(world: World, rng: Rng, level: SchoolLevel, schoolName: string): string {
  world.npcCounter += 1;
  const id = `teacher_${world.npcCounter}`;
  const gender = rng.chance(0.5) ? 'male' : 'female';
  const surname = rng.pick(['김', '이', '박', '최', '정', '강', '조', '윤', '한', '서', '권', '황']);
  const given = gender === 'male' ? rng.pick(['성훈', '지훈', '동현', '재원', '상현']) : rng.pick(['미영', '은주', '지은', '현정', '수진']);
  const age = rng.int(28, 58);
  const isProfessor = level === 'university';
  const abilities = {
    health: rng.int(45, 70),
    stamina: rng.int(40, 65),
    intelligence: rng.int(65, 90),
    social: rng.int(55, 85),
    appearance: rng.int(45, 75),
    confidence: rng.int(55, 80),
    resilience: rng.int(55, 80),
    technical: rng.int(35, 70),
  };
  world.npcs[id] = {
    id,
    kind: 'teacher',
    name: `${surname}${given}`,
    gender,
    birthDate: { year: world.time.year - age, month: rng.int(1, 12), day: rng.int(1, 28) },
    age,
    appearance: { face: rng.pick(['부드러운 인상', '갸름한 얼굴', '둥근 얼굴']), hair: gender === 'male' ? '짧은 머리' : '흑발 단발', style: '단정한 정장', score: abilities.appearance },
    personality: rng.shuffle(['성실한', '다정한', '엄격한', '유머러스한', '차분한']).slice(0, 2),
    traits: ['책임감 강한'],
    abilities,
    familyDescription: `${schoolName} ${isProfessor ? '지도교수' : '담임 선생님'}`,
    jobId: null,
    jobTitle: isProfessor ? '교수' : level === 'elementary' ? '초등학교 교사' : level === 'middle' ? '중학교 교사' : '고등학교 교사',
    company: schoolName,
    wealth: rng.int(15, 60) * 1_000_000,
    goals: ['학생들이 바르게 자라도록 돕기'],
    emotion: { mood: rng.int(60, 85), label: '평온' },
    schedule: [
      { startHour: 8, endHour: 16, activity: '수업·학생 지도' },
      { startHour: 22, endHour: 7, activity: '잠자기' },
    ],
    regionId: world.player.regionId,
    alive: true,
    lifeLog: [{ dateLabel: nowDateLabel(world), text: `${world.player.name}이(가) 다니는 ${schoolName}의 ${isProfessor ? '지도교수' : '담임'}이 되었다.` }],
    phone: `010-${rng.int(2000, 9999)}-${rng.int(1000, 9999)}`,
    met: true,
    since: nowDateLabel(world),
    bio: `${schoolName} ${isProfessor ? '지도교수' : '담임 선생님'}`,
    spouseId: null,
    parentIds: [],
    childIds: [],
    siblingIds: [],
    lifeStatus: isProfessor ? '교수' : '교사',
  };
  world.relations[id] = {
    npcId: id,
    trust: 45,
    intimacy: 35,
    conflict: 0,
    memories: [{ id: `mem_${id}_meet`, dateLabel: nowDateLabel(world), text: `${schoolName}에서 담임 선생님을 처음 만났다.`, weight: 1 }],
    lastInteractionDay: Math.floor(Date.now() / 86_400_000),
    interactionCount: 0,
  };
  world.threads.unshift({
    id: `dm:${id}`,
    type: 'dm',
    title: world.npcs[id].name,
    participantIds: [id],
    messages: [
      {
        id: `msg_${id}_1`,
        senderId: id,
        text: `안녕, ${world.player.givenName}! ${schoolName}에 온 걸 환영해. 궁금한 게 있으면 언제든 물어봐.`,
        timeLabel: nowDateLabel(world),
        kind: 'text',
        mood: 'happy',
      },
    ],
    unread: 1,
    lastActivityDay: Math.floor(Date.now() / 86_400_000),
  });
  return id;
}

/** 같은 반 친구 NPC를 만든다 */
export function createClassmateFriend(world: World, rng: Rng, level: SchoolLevel = 'elementary'): string {
  world.npcCounter += 1;
  const gender = rng.chance(0.5) ? 'male' : 'female';
  const playerAge = getAge(world.player.birthDate, world.time);
  const id = `friend_${world.npcCounter}`;
  const givenPool = gender === 'male' ? ['민준', '서준', '도윤', '지호', '준우', '현우', '시우', '지후'] : ['서연', '지우', '민서', '하은', '지유', '윤서', '수아', '다은'];
  const surnamePool = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권'];
  const name = `${rng.pick(surnamePool)}${rng.pick(givenPool)}`;
  const npc: World['npcs'][string] = {
    id,
    kind: 'friend',
    name,
    gender,
    birthDate: { year: world.time.year - playerAge, month: rng.int(1, 12), day: rng.int(1, 28) },
    age: playerAge,
    appearance: {
      face: rng.pick(['둥근 얼굴', '갸름한 얼굴', '부드러운 인상', '각진 얼굴']),
      hair: rng.pick(['흑발 단발', '짧은 머리', '갈색 머리', '흑발 긴머리']),
      style: rng.pick(['밝은 교복', '깔끔한 캐주얼', '활동적인 차림']),
      score: rng.int(40, 75),
    },
    personality: rng.shuffle(['외향적', '내향적', '유머러스', '성실한', '낙천적', '다정한', '호기심 많은']).slice(0, 2),
    traits: [rng.pick(['웃음 많은', '장난기 많은', '의리 있는', '조용한', '활발한'])],
    abilities: {
      health: rng.int(40, 70),
      stamina: rng.int(35, 75),
      intelligence: rng.int(35, 75),
      social: rng.int(40, 80),
      appearance: rng.int(35, 75),
      confidence: rng.int(30, 70),
      resilience: rng.int(35, 70),
      technical: rng.int(20, 60),
    },
    familyDescription: `${level === 'elementary' ? '같은 반' : '학교'} 친구`,
    jobId: null,
    jobTitle: '학생',
    company: null,
    wealth: rng.int(1, 30) * 1_000_000,
    goals: ['좋은 대학 가기', '친구와 오래오래 지내기'],
    emotion: { mood: rng.int(60, 85), label: '평온' },
    schedule: [
      { startHour: 8, endHour: 15, activity: '학교 수업' },
      { startHour: 16, endHour: 20, activity: '친구와 놀기' },
      { startHour: 22, endHour: 7, activity: '잠자기' },
    ],
    regionId: world.player.regionId,
    alive: true,
    lifeLog: [{ dateLabel: nowDateLabel(world), text: `${world.player.name}과(와) 같은 반 친구가 되었다.` }],
    phone: `010-${rng.int(2000, 9999)}-${rng.int(1000, 9999)}`,
    met: true,
    since: nowDateLabel(world),
    bio: `${level === 'elementary' ? '초등학교' : level === 'middle' ? '중학교' : '고등학교'} 때 같은 반 친구`,
    spouseId: null,
    parentIds: [],
    childIds: [],
    siblingIds: [],
    lifeStatus: '학생',
  };
  world.npcs[id] = npc;
  world.relations[id] = {
    npcId: id,
    trust: rng.int(30, 48),
    intimacy: rng.int(25, 45),
    conflict: rng.int(0, 8),
    memories: [{ id: `mem_${id}_meet`, dateLabel: nowDateLabel(world), text: `같은 반 친구로 처음 만났다.`, weight: 1 }],
    lastInteractionDay: Math.floor(Date.now() / 86_400_000),
    interactionCount: 0,
  };
  return id;
}

/** 수업 듣기 (초·중·고) — 호출부에서 시간 진행 */
export function attendSchoolClass(world: World): { ok: boolean; message: string } {
  const school = world.player.education.current;
  if (!school || school.level === 'university') return { ok: false, message: '지금은 학교 수업을 들을 수 없습니다.' };
  if (!isSchoolDay(world)) return { ok: false, message: '오늘은 학교에 가지 않는 날입니다. (주말·공휴일)' };
  if (world.time.hour < 7 || world.time.hour >= 16) return { ok: false, message: '수업은 평일 오전 8시~오후 3시쯤에 있습니다.' };
  const gain = rngLikeGain(world, 2, 5);
  school.attendance = clamp100(school.attendance + 4);
  school.grades = clamp100(school.grades + gain);
  world.player.semesterStudyMinutes += 120;
  addSkill(world, 'study', 2);
  const intGain = world.player.talents.includes('memory') || world.player.talents.includes('logic') ? 1 : 0;
  world.player.abilities.intelligence = clamp100(world.player.abilities.intelligence + intGain * 0.6);
  world.player.abilities.social = clamp100(world.player.abilities.social + 0.3);
  addExperience(world, 'school_class', '수업 듣기');
  logTimeline(world, 'school', `${school.name} 수업에 열심히 참여했다.`, `성적 ${Math.round(school.grades)} · 출석률 ${Math.round(school.attendance)}%`);
  return { ok: true, message: `수업을 들었습니다. (성적 ${Math.round(school.grades)}점)` };
}

/** 대학교 강의 수강 */
export function attendUniversityLecture(world: World): { ok: boolean; message: string } {
  const school = world.player.education.current;
  if (!school || school.level !== 'university') return { ok: false, message: '대학생만 강의를 들을 수 있습니다.' };
  if (!isSchoolDay(world)) return { ok: false, message: '주말·공휴일에는 강의가 없습니다.' };
  if (world.time.hour < 8 || world.time.hour >= 18) return { ok: false, message: '강의는 평일 낮에 있습니다.' };
  school.attendance = clamp100(school.attendance + 5);
  school.grades = clamp100(school.grades + rngLikeGain(world, 1, 4));
  addSkill(world, 'study', 2);
  world.player.abilities.intelligence = clamp100(world.player.abilities.intelligence + 0.5);
  addExperience(world, 'university_lecture', '대학 강의 수강');
  logTimeline(world, 'school', `${school.name} ${school.major ?? ''} 강의를 들었다.`, `학점 성적 ${Math.round(school.grades)}`);
  return { ok: true, message: `강의를 들었습니다. (성적 ${Math.round(school.grades)}점)` };
}

function rngLikeGain(world: World, min: number, max: number): number {
  const int = world.player.abilities.intelligence;
  const bonus = int >= 80 ? 2 : int >= 60 ? 1 : 0;
  const seed = (world.time.year * 372 + world.time.month * 31 + world.time.day * 7 + world.time.hour) % (max - min + 1);
  return min + seed + bonus;
}

/** 숙제하기 */
export function doHomework(world: World): { ok: boolean; message: string } {
  const school = world.player.education.current;
  if (!school || school.level === 'university') return { ok: false, message: '지금은 숙제가 없습니다.' };
  school.grades = clamp100(school.grades + 1.5);
  world.player.semesterStudyMinutes += 30;
  addSkill(world, 'study', 2);
  addExperience(world, 'homework', '숙제하기');
  logTimeline(world, 'school', '숙제를 끝냈다.', `성적 ${Math.round(school.grades)}`);
  return { ok: true, message: '숙제를 끝냈습니다.' };
}

/** 공부하기 — 호출부에서 60분 진행 */
export function studySession(world: World): { ok: boolean; message: string } {
  const player = world.player;
  player.semesterStudyMinutes += 60;
  player.studySessionsThisSemester += 1;
  const talentBoost = player.talents.some((id) => ['memory', 'logic'].includes(id)) ? 1.35 : 1;
  const studySkillBoost = 1 + player.skills.study / 200;
  const intGrowth = 0.9 * talentBoost * studySkillBoost;
  player.abilities.intelligence = clamp100(player.abilities.intelligence + intGrowth);
  player.abilities.resilience = clamp100(player.abilities.resilience + 0.15);
  addSkill(world, 'study', 3);
  const school = player.education.current;
  if (school) school.grades = clamp100(school.grades + 1);
  logTimeline(world, 'ability', '도서관에서 집중해서 공부했다.', `지능 ${Math.round(player.abilities.intelligence)} · 학습 숙련도 ${player.skills.study}`);
  return { ok: true, message: '집중해서 공부했습니다.' };
}

/** 시험 응시 — 학기당 1회 */
export function takeExam(world: World): { ok: boolean; message: string } {
  const player = world.player;
  const school = player.education.current;
  if (!school) return { ok: false, message: '재학 중인 학교가 없습니다.' };
  const semester = currentSemester(world.time);
  if (player.lastExamSeason === semester) return { ok: false, message: '이번 학기 시험은 이미 봤습니다. 다음 학기에 다시 응시하세요.' };

  const studyFactor = Math.min(100, player.semesterStudyMinutes / (school.level === 'university' ? 12 : 6));
  const rand = (Math.sin(world.time.year * 97 + world.time.month * 13 + world.time.day * 7) * 1000) % 1;
  const noise = Math.round(((rand + 1) % 1) * 20 - 10);
  const attendanceBonus = school.attendance >= 90 ? 4 : school.attendance < 70 ? -6 : 0;
  const score = Math.max(0, Math.min(100, Math.round(school.grades * 0.4 + player.abilities.intelligence * 0.32 + studyFactor * 0.2 + attendanceBonus + noise)));
  school.examScore = score;
  school.grades = clamp100(Math.round(school.grades * 0.55 + score * 0.45));
  school.semestersCompleted += 1;
  player.lastExamSeason = semester;
  player.semesterStudyMinutes = 0;
  player.studySessionsThisSemester = 0;
  addExperience(world, 'exam', '시험 응시');

  const label = school.level === 'university' ? '학기말 시험' : '중간·기말고사';
  let reaction = '평소 실력대로 무난히 봤다.';
  if (score >= 90) reaction = '거의 만점이다! 주변에서 놀라워한다.';
  else if (score >= 80) reaction = '상위권 성적! 뿌듯한 결과다.';
  else if (score >= 60) reaction = '노력한 만큼 나온 성적이다.';
  else if (score < 40) reaction = '생각보다 점수가 낮아 속상하다.';

  logTimeline(world, 'school', `${school.name} ${label} — ${score}점`, `성적 ${school.grades}점 · 출석률 ${Math.round(school.attendance)}%`);
  addDiary(world, `${label} 결과`, `${label}를 봤다. ${score}점. ${reaction}${score >= 80 ? ' 부모님이 기뻐하셨다.' : score < 50 ? ' 다음에는 더 준비해야겠다.' : ''}`);

  // 부모 관계 반응
  for (const parent of Object.values(world.npcs)) {
    if (parent.kind === 'parent' && parent.alive) {
      if (score >= 80) adjustRelation(world, parent.id, { intimacy: 3, trust: 3 }, { text: `${player.name}의 시험 점수 ${score}점을 듣고 기뻐했다.`, weight: 2 });
      else if (score < 45) adjustRelation(world, parent.id, { conflict: 3 }, { text: `${player.name}의 시험 점수(${score}점)를 걱정했다.`, weight: -1 });
    }
  }
  if (score >= 85) {
    updateMood(world, 10, -8);
    player.abilities.confidence = clamp100(player.abilities.confidence + 1);
  } else if (score < 45) {
    updateMood(world, -8, 8);
  }
  return { ok: true, message: `${label} 결과: ${score}점 (성적 ${school.grades}점)` };
}

/** 대학 입시 응시 — 고등학교 졸업(또는 18세 이상) 후 1회 */
export function takeUniversityEntranceExam(world: World): { ok: boolean; message: string } {
  const player = world.player;
  const edu = player.education;
  const age = getAge(player.birthDate, world.time);
  if (edu.current) return { ok: false, message: '이미 학교에 재학 중입니다.' };
  if (edu.universityGraduated || edu.highest === 'university') return { ok: false, message: '이미 대학교를 졸업했습니다.' };
  if (edu.highest !== 'high') return { ok: false, message: '고등학교를 졸업해야 대학 입시를 볼 수 있습니다.' };
  if (age < 18 || age > 26) return { ok: false, message: '대학 입시는 18~26세에 볼 수 있습니다.' };
  if (world.flags.entranceExamYear === world.time.year) return { ok: false, message: '이미 올해 입시를 봤습니다. 내년에 다시 도전할 수 있어요.' };

  const highHistory = [...edu.history].reverse().find((h) => h.level === 'high');
  const baseGrades = highHistory ? highHistory.finalGrades : 60;
  const noise = ((Math.sin(world.time.year * 31 + world.time.day * 17) * 1000) % 1) * 14 - 7;
  let score = Math.round(baseGrades * 0.55 + player.abilities.intelligence * 0.3 + player.abilities.confidence * 0.1 + (player.skills.study / 10) + noise);
  if (player.talents.some((id) => ['memory', 'logic'].includes(id))) score += 4;
  score = Math.max(0, Math.min(100, score));
  world.flags.entranceExamYear = world.time.year;

  let tier = '전문대학';
  let universityName = '푸른대학교';
  if (score >= 88) {
    tier = '최상위권 대학';
    universityName = '한빛대학교';
  } else if (score >= 78) {
    tier = '상위권 대학';
    universityName = '푸른대학교';
  } else if (score >= 66) {
    tier = '중위권 대학';
    universityName = '중앙대학교';
  } else if (score >= 52) {
    tier = '지방 국립대';
    universityName = '새솔대학교';
  } else {
    tier = '전문대학';
    universityName = '별빛대학교';
  }

  // 능력치에 맞는 학과 자동 배정
  const map: [keyof typeof player.abilities | 'default', string][] = [
    ['intelligence', '컴퓨터공학'],
    ['social', '경영학'],
    ['appearance', '디자인학'],
    ['technical', '기계공학'],
    ['stamina', '체육학'],
    ['resilience', '심리학'],
    ['default', '경제학'],
  ];
  let major = '경제학';
  if (player.abilities.intelligence >= 80) major = '의예과';
  else {
    const sorted = [...map].sort((a, b) => (player.abilities[b[0] as keyof typeof player.abilities] ?? 0) - (player.abilities[a[0] as keyof typeof player.abilities] ?? 0));
    major = sorted[0][1];
  }
  if (!UNIVERSITY_MAJORS.includes(major)) major = '경제학';

  const tuition = UNIVERSITY_TUITION[major] ?? 4_000_000;
  edu.current = {
    level: 'university',
    name: universityName,
    grade: 1,
    attendance: 100,
    grades: 62,
    examScore: score,
    major,
    tuitionPerSemester: tuition,
    semestersCompleted: 0,
  };
  edu.universityName = universityName;
  edu.major = major;
  addExperience(world, 'entrance_exam', '대학 입시');
  logTimeline(world, 'school', `대학 입시 결과 ${score}점 — ${tier} ${universityName} ${major} 합격!`, `학기당 등록금 약 ${formatManWon(tuition)}`);
  addDiary(world, '대학 합격', `${universityName} ${major} 학과에 합격했다! ${tier}에 당당히 이름을 올렸다. 새로운 시작이다.`);
  updateMood(world, 18, -10);
  adjustRelation(world, 'parent_mother', { intimacy: 5, trust: 5 }, { text: `${universityName} ${major} 합격 소식에 가족이 기뻐했다.`, weight: 3 });
  adjustRelation(world, 'parent_father', { intimacy: 5, trust: 5 }, { text: `${universityName} ${major} 합격 소식에 가족이 기뻐했다.`, weight: 3 });
  return { ok: true, message: `${universityName} ${major} 합격! (${score}점, ${tier})` };
}

/** 대학 등록금 납부 (3월·9월) — world engine monthly에서 호출 */
export function chargeUniversityTuition(world: World): void {
  const school = world.player.education.current;
  if (!school || school.level !== 'university') return;
  if (world.time.month !== 3 && world.time.month !== 9) return;
  const tuition = school.tuitionPerSemester ?? 4_000_000;
  const player = world.player;
  if (player.money + player.savings >= tuition) {
    const fromCash = Math.min(player.money, tuition);
    player.money -= fromCash;
    const rest = tuition - fromCash;
    if (rest > 0) player.savings -= rest;
    player.totalSpent += tuition;
    logTimeline(world, 'money', `${school.name} 등록금 ${formatManWon(tuition)} 납부`, `${school.grade}학년 ${world.time.month === 3 ? 1 : 2}학기`);
  } else {
    // 부족하면 학자금 대출 (플레이어 부채)
    const loanAmount = Math.round((tuition - Math.max(0, player.money + player.savings)) / 100_000) * 100_000;
    if (player.money + player.savings > 0) {
      const all = Math.max(0, player.money + player.savings);
      player.money = 0;
      player.savings = 0;
      player.totalSpent += all;
    }
    if (loanAmount > 0) {
      player.loans.push({
        id: `loan_tuition_${world.time.year}_${world.time.month}`,
        name: '학자금 대출',
        balance: loanAmount,
        annualRate: 0.022,
        monthlyPayment: Math.max(30_000, Math.round((loanAmount * (0.022 / 12) + loanAmount / 60) / 1000) * 1000),
        startedDate: nowDateLabel(world),
      });
      logTimeline(world, 'money', `등록금이 부족해 학자금 대출 ${formatManWon(loanAmount)}을 받았다.`, '연 2.2%');
    }
  }
}

export function educationSummary(world: World): string {
  const edu = world.player.education;
  if (edu.current) {
    const label = edu.current.level === 'university' ? `${edu.current.name} ${edu.current.major ?? ''}` : edu.current.name;
    return `${label} ${edu.current.grade}학년 재학 중`;
  }
  if (edu.universityGraduated) return `${edu.universityName ?? '대학교'} 졸업`;
  if (edu.highest === 'none') return '학력 없음';
  return `${schoolLevelLabel(edu.highest)} 졸업`;
}
