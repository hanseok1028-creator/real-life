import { LIFE_EVENTS, getLifeEventDef } from '../constants/events';
import { getLifeStage } from '../constants/lifeStages';
import { getRegion } from '../constants/regions';
import type { Gender, Npc, World } from '../types/game';
import {
  addDiary,
  addExperience,
  addSkill,
  adjustRelation,
  clamp100,
  ensureRelation,
  formatManWon,
  logTimeline,
  nowDateLabel,
  updateMood,
  updateReputation,
} from './core';
import { payFromAssets } from './economy';
import { createClassmateFriend, takeUniversityEntranceExam } from './education';
import { resignJob } from './career';
import { pickGivenName, randomAppearance, randomAbilities, reputationLabel } from './character';
import { rngFromWorld, saveRng } from './rng';
import { addDays, formatDateLabel, getAge } from './time';

/* ------------------------------------------------------------------ */
/* 인생 사건 (선택과 결과)                                             */
/* ------------------------------------------------------------------ */

export function checkLifeEventTrigger(world: World): void {
  if (world.pendingEvent || world.ending || !world.player.alive) return;
  const age = getAge(world.player.birthDate, world.time);
  for (const def of LIFE_EVENTS) {
    if (world.eventHistory.includes(def.id)) continue;
    if (def.minAge !== undefined && age < def.minAge) continue;
    if (def.maxAge !== undefined && age > def.maxAge) continue;
    if (def.when && !def.when(world)) continue;
    world.pendingEvent = {
      eventId: def.id,
      title: def.title,
      text: def.text,
      options: def.options,
    };
    return;
  }
}

export function resolveLifeEvent(world: World, optionId: string): { ok: boolean; message: string } {
  const pending = world.pendingEvent;
  if (!pending) return { ok: false, message: '진행 중인 사건이 없습니다.' };
  const def = getLifeEventDef(pending.eventId);
  const option = pending.options.find((item) => item.id === optionId);
  if (!def || !option) return { ok: false, message: '선택지를 찾을 수 없습니다.' };
  const player = world.player;
  let resultText = '';

  switch (pending.eventId) {
    case 'first_birthday': {
      if (optionId === 'save') {
        player.savings += 500_000;
        addSkill(world, 'finance', 2);
        resultText = '축의금 50만 원을 내 이름의 통장에 넣었다.';
        logTimeline(world, 'money', '첫 돌잔치 — 축의금을 모아 내 통장에 저축했다.', '+500,000원');
      } else {
        for (const npc of Object.values(world.npcs)) {
          if (npc.kind === 'parent' || npc.kind === 'sibling') adjustRelation(world, npc.id, { intimacy: 5, trust: 2 }, { text: '돌잔치에서 가족사진을 찍었다.', weight: 2 });
        }
        updateMood(world, 8, -3);
        resultText = '가족 모두가 환하게 웃는 돌사진을 남겼다.';
        logTimeline(world, 'family', '첫 돌잔치 — 가족사진을 남겼다.');
      }
      break;
    }
    case 'kindergarten': {
      if (optionId === 'play') {
        player.abilities.social = clamp100(player.abilities.social + 4);
        player.abilities.confidence = clamp100(player.abilities.confidence + 3);
        resultText = '먼저 다가가 인사하니 금세 친구가 생겼다.';
      } else {
        player.abilities.technical = clamp100(player.abilities.technical + 3);
        player.abilities.appearance = clamp100(player.abilities.appearance + 2);
        addSkill(world, 'art', 6);
        resultText = '그림 그리기에 푹 빠졌다. 선생님이 칭찬해 주셨다.';
      }
      updateMood(world, 6, 0);
      logTimeline(world, 'event', `유치원 첫날 — ${resultText}`);
      break;
    }
    case 'school_entry': {
      if (optionId === 'excited') {
        player.abilities.confidence = clamp100(player.abilities.confidence + 3);
        player.abilities.social = clamp100(player.abilities.social + 3);
        resultText = '밝게 인사한 덕분에 첫날부터 인기인이 되었다.';
      } else {
        player.abilities.resilience = clamp100(player.abilities.resilience + 4);
        resultText = '긴장했지만 차분히 마음을 가다듬었다.';
      }
      updateMood(world, 5, 1);
      logTimeline(world, 'school', `초등학교 입학식 — ${resultText}`);
      break;
    }
    case 'middle_entry': {
      if (optionId === 'study') {
        player.abilities.intelligence = clamp100(player.abilities.intelligence + 3);
        addSkill(world, 'study', 6);
        resultText = '첫 시험부터 좋은 성적을 내기로 마음먹었다.';
      } else {
        player.abilities.social = clamp100(player.abilities.social + 4);
        const rng = rngFromWorld(world);
        const id = createClassmateFriend(world, rng, 'middle');
        saveRng(world, rng);
        const friend = world.npcs[id];
        ensureRelation(world, id);
        adjustRelation(world, id, { intimacy: 8, trust: 5 }, { text: `${friend.name}와(과) 금세 친해졌다.`, weight: 2 });
        resultText = `새 친구 ${friend.name}와(과) 금세 가까워졌다.`;
      }
      updateMood(world, 5, 0);
      logTimeline(world, 'school', `중학교 입학 — ${resultText}`);
      break;
    }
    case 'high_entry': {
      if (optionId === 'humanities') {
        player.abilities.intelligence = clamp100(player.abilities.intelligence + 3);
        player.abilities.social = clamp100(player.abilities.social + 2);
        resultText = '인문계에 진학해 국어·영어·사회를 파기 시작했다.';
      } else if (optionId === 'science') {
        player.abilities.intelligence = clamp100(player.abilities.intelligence + 3);
        player.abilities.technical = clamp100(player.abilities.technical + 4);
        resultText = '이공계에 진학해 수학·과학에 집중했다.';
      } else {
        player.abilities.appearance = clamp100(player.abilities.appearance + 4);
        player.abilities.confidence = clamp100(player.abilities.confidence + 3);
        addSkill(world, 'art', 6);
        resultText = '예체능 계열에 진학해 재능을 키웠다.';
      }
      world.flags.highStream = optionId;
      logTimeline(world, 'school', `고등학교 진학 — ${resultText}`);
      updateMood(world, 5, 1);
      break;
    }
    case 'university_choice': {
      if (optionId === 'go_university') {
        const exam = takeUniversityEntranceExam(world);
        resultText = exam.ok ? exam.message : '입시를 준비하다 보니 마음이 바뀌었다.';
      } else {
        player.abilities.confidence = clamp100(player.abilities.confidence + 3);
        addSkill(world, 'work', 5);
        resultText = '대학 대신 바로 사회에 나가기로 했다.';
      }
      logTimeline(world, 'event', `고등학교 졸업 — ${resultText}`);
      break;
    }
    case 'adult_day': {
      if (optionId === 'independent') {
        player.abilities.confidence = clamp100(player.abilities.confidence + 4);
        resultText = '경제적으로 독립하기로 마음먹었다.';
      } else if (optionId === 'save') {
        player.savings += 200_000;
        addSkill(world, 'finance', 5);
        resultText = '첫 통장에 20만 원을 넣으며 저축을 시작했다.';
      } else {
        player.abilities.social = clamp100(player.abilities.social + 3);
        updateMood(world, 8, -3);
        addExperience(world, 'travel_dream', '여행 다짐');
        resultText = '세상을 보러 다니기로 결심했다.';
      }
      logTimeline(world, 'milestone', `성인의 날 — ${resultText}`);
      break;
    }
    case 'first_love': {
      world.flags.first_love_done = true;
      if (optionId === 'confess') {
        const rng = rngFromWorld(world);
        const gender: Gender = player.gender === 'male' ? 'female' : 'male';
        world.npcCounter += 1;
        const id = `love_${world.npcCounter}`;
        const age = Math.max(19, getAge(player.birthDate, world.time) + rng.int(-2, 3));
        const surname = rng.pick(['김', '이', '박', '최', '정', '강', '조', '윤', '한', '서']);
        const name = `${surname}${pickGivenName(rng, gender)}`;
        const lover: Npc = {
          id,
          kind: 'lover',
          name,
          gender,
          birthDate: addDays({ year: world.time.year - age, month: rng.int(1, 12), day: rng.int(1, 28) }, 0),
          age,
          appearance: randomAppearance(rng, 68),
          personality: rng.shuffle(['다정한', '유머러스', '성실한', '낙천적', '감수성 풍부']).slice(0, 2),
          traits: ['설레게 하는'],
          abilities: randomAbilities(rng, 50, 15),
          familyDescription: '평범한 가정의 성인',
          jobId: null,
          jobTitle: rng.pick(['회사원', '디자이너', '교사', '간호사', '개발자', '카페 매니저']),
          company: `${getRegion(player.regionId).shortName} 지역`,
          wealth: rng.int(5, 40) * 1_000_000,
          goals: ['좋은 사람과 오래 행복하게 지내기'],
          emotion: { mood: 82, label: '설렘' },
          schedule: [
            { startHour: 9, endHour: 18, activity: '일하기' },
            { startHour: 23, endHour: 7, activity: '잠자기' },
          ],
          regionId: player.regionId,
          alive: true,
          lifeLog: [{ dateLabel: nowDateLabel(world), text: `${player.name}과(와) 인연이 시작되었다.` }],
          phone: `010-${rng.int(2000, 9999)}-${rng.int(1000, 9999)}`,
          met: true,
          since: nowDateLabel(world),
          bio: `${player.name}의 첫 연인`,
          spouseId: null,
          parentIds: [],
          childIds: [],
          siblingIds: [],
          lifeStatus: '직장인',
        };
        world.npcs[id] = lover;
        world.relations[id] = {
          npcId: id,
          trust: 58,
          intimacy: 68,
          conflict: 0,
          memories: [{ id: `mem_${id}_first`, dateLabel: nowDateLabel(world), text: `${name}에게 용기 내어 고백해 연인이 되었다.`, weight: 3 }],
          lastInteractionDay: Math.floor(Date.now() / 86_400_000),
          interactionCount: 1,
        };
        world.threads.unshift({
          id: `dm:${id}`,
          type: 'dm',
          title: name,
          participantIds: [id],
          messages: [
            {
              id: `msg_${id}_1`,
              senderId: id,
              text: `오늘 정말 설렜어! 우리 자주 만나요 ♥`,
              timeLabel: nowDateLabel(world),
              kind: 'text',
              mood: 'happy',
            },
          ],
          unread: 1,
          lastActivityDay: Math.floor(Date.now() / 86_400_000),
        });
        saveRng(world, rng);
        updateMood(world, 16, -8);
        player.abilities.confidence = clamp100(player.abilities.confidence + 2);
        resultText = `${name}에게 고백해 연인이 되었다!`;
        addDiary(world, '첫 연인', `${name}에게 마음을 전했고, 흔쾌히 받아들여 주었다. 오늘부터 우리는 연인이다.`);
        logTimeline(world, 'relation', `첫사랑 — ${name}에게 고백해 연인이 되었다!`);
      } else {
        player.abilities.confidence = clamp100(player.abilities.confidence + 4);
        player.abilities.appearance = clamp100(player.abilities.appearance + 3);
        resultText = '지금은 나를 가꾸는 데 집중하기로 했다.';
        logTimeline(world, 'event', `첫사랑 — ${resultText}`);
      }
      break;
    }
    case 'career_crisis': {
      if (optionId === 'change') {
        player.career.performance = clamp100(player.career.performance + 10);
        addSkill(world, 'work', 6);
        player.abilities.resilience = clamp100(player.abilities.resilience + 2);
        updateMood(world, -4, 10);
        resultText = '힘들지만 새로운 업무에 도전해 성과를 냈다.';
      } else {
        player.abilities.resilience = clamp100(player.abilities.resilience + 3);
        player.career.performance = clamp100(player.career.performance + 5);
        updateMood(world, 2, -3);
        resultText = '묵묵히 자리를 지키며 신뢰를 쌓았다.';
      }
      logTimeline(world, 'career', `커리어의 고비 — ${resultText}`);
      break;
    }
    case 'health_check': {
      if (optionId === 'checkup') {
        if (player.money + player.savings >= 100_000) {
          payFromAssets(world, 100_000);
          player.totalSpent += 100_000;
        }
        player.abilities.health = clamp100(player.abilities.health + 4);
        if (player.abilities.health < 60) player.abilities.health = clamp100(player.abilities.health + 4);
        resultText = '건강검진을 받고 식습관과 운동 계획을 세웠다.';
      } else {
        player.abilities.health = clamp100(player.abilities.health - 3);
        resultText = '바쁘다는 핑계로 검진을 미뤘다.';
      }
      logTimeline(world, 'health', `40대 건강검진 — ${resultText}`);
      break;
    }
    case 'midlife_reflection': {
      if (optionId === 'family') {
        for (const npc of Object.values(world.npcs)) {
          if (npc.alive && ['parent', 'sibling', 'spouse', 'child'].includes(npc.kind)) {
            adjustRelation(world, npc.id, { intimacy: 6, trust: 3 }, { text: '쉰 살의 문턱에서 가족과 많은 시간을 보냈다.', weight: 2 });
          }
        }
        updateMood(world, 10, -8);
        resultText = '가족과 함께하는 시간이 가장 소중하다는 걸 다시 느꼈다.';
      } else if (optionId === 'hobby') {
        player.abilities.technical = clamp100(player.abilities.technical + 3);
        addSkill(world, 'art', 8);
        addSkill(world, 'music', 5);
        updateMood(world, 8, -4);
        resultText = '새로운 취미를 시작해 삶의 즐거움이 생겼다.';
      } else {
        player.career.performance = clamp100(player.career.performance + 12);
        addSkill(world, 'work', 6);
        resultText = '마지막 커리어 도약을 노려 성과를 올렸다.';
      }
      logTimeline(world, 'milestone', `쉰 살의 문턱 — ${resultText}`);
      break;
    }
    case 'retirement': {
      if (optionId === 'retire') {
        const res = resignJob(world, '정년 은퇴');
        resultText = res.message;
        player.abilities.health = clamp100(player.abilities.health + 3);
        updateMood(world, 10, -10);
      } else {
        player.abilities.health = clamp100(player.abilities.health - 3);
        player.career.performance = clamp100(player.career.performance + 5);
        resultText = '건강을 돌보며 조금 더 일하기로 했다.';
      }
      logTimeline(world, 'career', `환갑 — ${resultText}`);
      break;
    }
    case 'parents_care': {
      const parents = Object.values(world.npcs).filter((npc) => npc.kind === 'parent' && npc.alive);
      if (optionId === 'care') {
        if (player.money + player.savings >= 1_000_000) {
          payFromAssets(world, 1_000_000);
          player.totalSpent += 1_000_000;
        }
        for (const p of parents) adjustRelation(world, p.id, { intimacy: 10, trust: 10, conflict: -5 }, { text: '부모님을 정성껏 돌봤다.', weight: 3 });
        resultText = '시간과 돈을 들여 부모님 곁을 지켰다.';
      } else if (optionId === 'call') {
        for (const p of parents) adjustRelation(world, p.id, { intimacy: 6, trust: 4 }, { text: '매일 전화로 부모님께 안부를 물었다.', weight: 2 });
        resultText = '매일 전화로 안부를 물었다.';
      } else {
        for (const p of parents) adjustRelation(world, p.id, { conflict: 10, intimacy: -5 }, { text: '부모님께 연락을 소홀히 했다.', weight: -2 });
        updateMood(world, -5, 5);
        resultText = '바쁘다는 핑계로 부모님과 멀어졌다.';
      }
      logTimeline(world, 'family', `부모님의 나이 — ${resultText}`);
      break;
    }
    case 'friend_loan': {
      const friend = Object.values(world.npcs).find((npc) => npc.kind === 'friend' && npc.alive);
      if (friend) {
        if (optionId === 'lend' && player.money + player.savings >= 500_000) {
          payFromAssets(world, 500_000);
          player.totalSpent += 500_000;
          adjustRelation(world, friend.id, { trust: 15, intimacy: 6 }, { text: `${friend.name}에게 50만 원을 빌려주었다.`, weight: 3 });
          resultText = `${friend.name}에게 50만 원을 빌려주었다. 고마워하며 나중에 꼭 갚겠다고 했다.`;
        } else if (optionId === 'lend') {
          adjustRelation(world, friend.id, { conflict: 4, trust: -2 }, { text: `${friend.name}에게 돈을 빌려주고 싶었지만 형편이 어려워 사정을 설명했다.`, weight: -1 });
          resultText = `돈을 빌려주고 싶었지만 가진 돈이 부족해 사정을 설명했다. ${friend.name}은(는) 조금 서운해했다.`;
        } else {
          adjustRelation(world, friend.id, { conflict: 10, trust: -6, intimacy: -3 }, { text: `${friend.name}의 돈 부탁을 거절했다.`, weight: -2 });
          resultText = `${friend.name}의 부탁을 정중히 거절했다.`;
        }
        logTimeline(world, 'relation', `친구의 부탁 — ${resultText}`);
      }
      break;
    }
    case 'found_wallet': {
      if (optionId === 'return') {
        updateReputation(world, 4);
        updateMood(world, 5, -2);
        resultText = '지갑을 경찰서에 맡겼다. 주인이 고마워했다는 소식을 들었다.';
      } else {
        player.money += 50_000;
        player.totalEarned += 50_000;
        updateReputation(world, -4);
        updateMood(world, 2, 3);
        resultText = '지갑 속 5만 원을 챙겼다. 마음 한켠이 찜찜하다.';
      }
      logTimeline(world, 'event', `길에서 주운 지갑 — ${resultText}`);
      break;
    }
    case 'sudden_cold': {
      if (optionId === 'hospital') {
        if (player.money + player.savings >= 10_000) {
          payFromAssets(world, 10_000);
          player.totalSpent += 10_000;
        }
        player.abilities.health = clamp100(player.abilities.health + 1);
        resultText = '병원에서 진료를 받고 약을 먹어 금세 나았다.';
      } else {
        player.abilities.health = clamp100(player.abilities.health - 2);
        updateMood(world, -3, 2);
        resultText = '이불 속에서 푹 쉬었다. 좀처럼 낫지 않는다.';
      }
      logTimeline(world, 'health', `감기 — ${resultText}`);
      break;
    }
    default: {
      resultText = option.description;
    }
  }

  world.eventHistory.push(pending.eventId);
  world.pendingEvent = null;
  addDiary(world, pending.title, resultText);
  return { ok: true, message: resultText };
}

/* ------------------------------------------------------------------ */
/* 목표/꿈                                                              */
/* ------------------------------------------------------------------ */

export function checkGoals(world: World): void {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  const childCount = Object.values(world.npcs).filter((npc) => npc.kind === 'child' && npc.alive).length;
  for (const goal of player.goals) {
    if (goal.done) continue;
    let achieved = false;
    switch (goal.id) {
      case 'graduate_university':
        achieved = player.education.universityGraduated;
        break;
      case 'first_job':
        achieved = player.career.status === 'employed' || player.career.history.length > 0;
        break;
      case 'independent':
        achieved = player.housing.type === 'rent' || player.housing.type === 'own';
        break;
      case 'own_home':
        achieved = player.housing.type === 'own';
        break;
      case 'own_car':
        achieved = player.assets.car !== null;
        break;
      case 'savings_1000':
        achieved = player.savings >= 10_000_000;
        break;
      case 'travel_3_regions':
        achieved = world.unlockedRegionIds.length >= 4;
        break;
      case 'travel_abroad':
        achieved = world.unlockedRegionIds.includes('jeju') && player.birthRegionId !== 'jeju';
        break;
      case 'marriage':
        achieved = player.marriedDate !== null;
        break;
      case 'child':
        achieved = childCount > 0;
        break;
      case 'expert':
        achieved = Object.values(player.abilities).some((value) => value >= 80);
        break;
      case 'long_life':
        achieved = age >= 65 && player.abilities.health >= 50;
        break;
      case 'fame':
        achieved = player.reputation.score >= 70;
        break;
      case 'debt_free':
        achieved = player.loans.length === 0 && player.savings + player.assets.homeValue + (player.assets.car?.value ?? 0) >= 10_000_000;
        break;
      default:
        achieved = false;
    }
    if (achieved) {
      goal.done = true;
      goal.completedDate = nowDateLabel(world);
      updateMood(world, 10, -5);
      logTimeline(world, 'milestone', `꿈을 이루었다: ${goal.title}`, goal.description);
      addDiary(world, `꿈을 이루다 — ${goal.title}`, `${goal.description}. 오래 바라던 목표를 마침내 이뤘다. 스스로가 자랑스럽다.`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* 자연스러운 노년 · 생애 마무리                                        */
/* ------------------------------------------------------------------ */

export function checkNaturalEnding(world: World, rng: import('./rng').Rng): void {
  const player = world.player;
  if (!player.alive || world.ending) return;
  const age = getAge(player.birthDate, world.time);
  const health = player.abilities.health;

  if (health <= 0) {
    createEnding(world, '오랜 병환 끝에 세상을 떠났다');
    return;
  }

  let dailyChance = 0;
  if (age >= 60) dailyChance += 0.000015;
  if (age >= 70) dailyChance += 0.00008;
  if (age >= 80) dailyChance += 0.0005;
  if (age >= 90) dailyChance += 0.0025;
  if (age >= 100) dailyChance += 0.01;
  // 건강 상태에 따른 보정
  const healthFactor = 1 + Math.max(0, (70 - health) / 35);
  dailyChance *= healthFactor;
  if (health < 15) dailyChance += 0.008;

  if (dailyChance > 0 && rng.chance(dailyChance)) {
    const cause = age >= 75 ? '오랜 세월을 살고 편안히 눈을 감았다' : health < 40 ? '병환으로 세상을 떠났다' : '갑작스러운 지병으로 세상을 떠났다';
    createEnding(world, cause);
  }
}

export function createEnding(world: World, cause: string): void {
  const player = world.player;
  player.alive = false;
  const age = getAge(player.birthDate, world.time);
  const stage = getLifeStage(player.stage);
  const debt = player.loans.reduce((sum, loan) => sum + loan.balance, 0);
  const spouse = Object.values(world.npcs).find((npc) => npc.kind === 'spouse' && npc.alive);
  const children = Object.values(world.npcs).filter((npc) => npc.kind === 'child' && npc.alive);
  const parentsAlive = Object.values(world.npcs).filter((npc) => npc.kind === 'parent' && npc.alive);
  const siblings = Object.values(world.npcs).filter((npc) => npc.kind === 'sibling' && npc.alive);
  const friends = Object.values(world.npcs).filter((npc) => npc.kind === 'friend' && npc.alive);

  const familyParts: string[] = [];
  if (spouse) familyParts.push(`배우자 ${spouse.name}`);
  if (children.length > 0) familyParts.push(`자녀 ${children.map((c) => c.name).join(', ')}`);
  if (!spouse && children.length === 0) familyParts.push('평생 혼자였지만');
  if (parentsAlive.length > 0) familyParts.push(`부모 ${parentsAlive.map((p) => p.name).join(', ')}`);
  if (siblings.length > 0) familyParts.push(`형제자매 ${siblings.length}명`);
  if (friends.length > 0) familyParts.push(`친구 ${friends.length}명`);

  const achievements: string[] = [];
  achievements.push(`최종 학력: ${player.education.universityGraduated ? `${player.education.universityName} ${player.education.major ?? ''} 졸업` : player.education.highest === 'none' ? '없음' : `${player.education.highest === 'high' ? '고등학교' : player.education.highest === 'middle' ? '중학교' : '초등학교'} 졸업`}`);
  achievements.push(`마지막 직업: ${player.career.jobTitle ?? '무직'}${player.career.company ? ` (${player.career.company})` : ''}`);
  achievements.push(`꿈 달성: ${player.goals.filter((goal) => goal.done).length}/${player.goals.length}`);
  for (const goal of player.goals.filter((g) => g.done)) achievements.push(`• ${goal.title}`);
  achievements.push(`평판: ${player.reputation.label} (${player.reputation.score})`);
  achievements.push(`최종 자산: ${formatManWon(Math.max(0, player.money + player.savings + player.assets.homeValue + (player.assets.car?.value ?? 0) - debt))}`);

  const highlights = world.timeline
    .filter((item) => ['milestone', 'family', 'career', 'school', 'travel'].includes(item.category))
    .slice(-12)
    .map((item) => `${item.dateLabel} — ${item.text}`);

  world.ending = {
    dateLabel: formatDateLabel(world.time, true),
    age,
    stageLabel: stage.label,
    cause,
    jobTitle: player.career.jobTitle ?? '무직',
    finalMoney: player.money + player.savings - debt,
    achievements,
    familySummary: familyParts.join(' · ') || '곁을 지킨 사람들은 없었다',
    timelineHighlights: highlights,
  };
  world.pendingEvent = null;
  logTimeline(world, 'ending', `${player.name}, ${age}세로 ${cause}.`, `${getRegion(player.regionId).name}에서의 인생을 마무리했다`);
  addDiary(world, '마지막 페이지', `${age}세. ${cause}. 돌아보면 짧고도 긴 인생이었다.`);
  if (player.reputation.score >= 55) updateReputation(world, 0);
  if (player.reputation.label !== reputationLabel(player.reputation.score)) player.reputation.label = reputationLabel(player.reputation.score);
}
