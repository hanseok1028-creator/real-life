import type {
  AbilityKey,
  RelationMemory,
  RelationState,
  SkillId,
  TimelineCategory,
  World,
} from '../types/game';
import { clampAbility, moodLabel, reputationLabel } from './character';
import { formatDateLabel, formatGameDateTime, formatTimeShort } from './time';

export function clamp100(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function nowDateLabel(world: World): string {
  return formatDateLabel(world.time, true);
}

export function nowTimeLabel(world: World): string {
  return formatGameDateTime(world.time);
}

export function shortNow(world: World): string {
  return `${world.time.month}월 ${world.time.day}일 ${formatTimeShort(world.time)}`;
}

export function logTimeline(world: World, category: TimelineCategory, text: string, detail?: string): void {
  world.timeline.push({
    id: `tl_${world.time.year}_${world.time.month}_${world.time.day}_${world.timeline.length}_${Math.floor(world.rngState % 9999)}`,
    dateLabel: nowDateLabel(world),
    category,
    text,
    detail,
  });
  if (world.timeline.length > 700) {
    // 오래된 일상 기록(경제·학교·능력치)부터 정리하고, 마일스톤·가족·직업·사건 기록은 최대한 보존한다
    const important: TimelineCategory[] = ['birth', 'family', 'career', 'relation', 'event', 'travel', 'health', 'milestone', 'ending'];
    let excess = world.timeline.length - 600;
    world.timeline = world.timeline.filter((item, index) => {
      if (excess <= 0) return true;
      if (!important.includes(item.category) && index < world.timeline.length - 200) {
        excess -= 1;
        return false;
      }
      return true;
    });
    if (world.timeline.length > 800) {
      world.timeline = world.timeline.slice(world.timeline.length - 800);
    }
  }
}

export function addDiary(world: World, title: string, text: string, mood?: string): void {
  world.diary.push({
    id: `diary_${world.diary.length}_${world.time.year}_${world.time.month}_${world.time.day}`,
    dateLabel: nowDateLabel(world),
    title,
    text,
    mood: mood ?? world.player.emotion.label,
  });
  if (world.diary.length > 250) {
    world.diary = world.diary.slice(world.diary.length - 250);
  }
}

export function addNews(world: World, category: string, title: string, body: string): void {
  world.news.unshift({
    id: `news_${world.news.length}_${world.time.year}_${world.time.month}_${world.time.day}`,
    dateLabel: formatDateLabel(world.time, false),
    category,
    title,
    body,
  });
  if (world.news.length > 40) {
    world.news = world.news.slice(0, 40);
  }
}

/** 능력치 변화 (0~100 범위 유지) + 경험 기록 */
export function adjustAbility(
  world: World,
  key: AbilityKey,
  delta: number,
  _options: { silent?: boolean; reason?: string } = {},
): number {
  const before = world.player.abilities[key];
  const after = clampAbility(before + delta);
  world.player.abilities[key] = after;
  return after - before;
}

export function addSkill(world: World, skill: SkillId, delta: number): void {
  const before = world.player.skills[skill] ?? 0;
  world.player.skills[skill] = clamp100(before + delta);
}

export function addExperience(world: World, id: string, label: string): void {
  const existing = world.player.experiences.find((exp) => exp.id === id);
  if (existing) {
    existing.count += 1;
    existing.lastDate = nowDateLabel(world);
  } else {
    world.player.experiences.push({ id, label, count: 1, lastDate: nowDateLabel(world) });
  }
}

export function updateMood(world: World, moodDelta: number, stressDelta: number): void {
  const emotion = world.player.emotion;
  emotion.mood = clamp100(emotion.mood + moodDelta);
  emotion.stress = clamp100(emotion.stress + stressDelta);
  emotion.label = moodLabel(emotion.mood, emotion.stress);
}

export function updateReputation(world: World, delta: number): void {
  const rep = world.player.reputation;
  rep.score = clamp100(rep.score + delta);
  rep.label = reputationLabel(rep.score);
}

/** 관계 수치 보정 + 기억 추가 */
export function ensureRelation(world: World, npcId: string): RelationState | null {
  if (!world.npcs[npcId]) return null;
  if (!world.relations[npcId]) {
    world.relations[npcId] = {
      npcId,
      trust: 30,
      intimacy: 30,
      conflict: 0,
      memories: [],
      lastInteractionDay: Math.floor(Date.now() / 86_400_000),
      interactionCount: 0,
    };
  }
  return world.relations[npcId];
}

export function adjustRelation(
  world: World,
  npcId: string,
  delta: { trust?: number; intimacy?: number; conflict?: number },
  memory?: { text: string; weight: number },
): void {
  const relation = ensureRelation(world, npcId);
  if (!relation) return;
  if (delta.trust) relation.trust = clamp100(relation.trust + delta.trust);
  if (delta.intimacy) relation.intimacy = clamp100(relation.intimacy + delta.intimacy);
  if (delta.conflict) relation.conflict = clamp100(relation.conflict + delta.conflict);
  if (memory) addMemory(world, npcId, memory.text, memory.weight);
}

export function addMemory(world: World, npcId: string, text: string, weight: number): void {
  const relation = ensureRelation(world, npcId);
  if (!relation) return;
  const mem: RelationMemory = {
    id: `mem_${npcId}_${relation.memories.length}_${world.time.year}_${world.time.month}_${world.time.day}`,
    dateLabel: nowDateLabel(world),
    text,
    weight,
  };
  relation.memories.unshift(mem);
  if (relation.memories.length > 40) {
    relation.memories = relation.memories.slice(0, 40);
  }
}

export function giveMoney(world: World, amount: number, reason: string, category: TimelineCategory = 'money'): void {
  world.player.money += amount;
  if (amount > 0) world.player.totalEarned += amount;
  if (amount < 0) world.player.totalSpent += -amount;
  logTimeline(world, category, reason, amount > 0 ? `+${amount.toLocaleString('ko-KR')}원` : `${amount.toLocaleString('ko-KR')}원`);
}

/** 돈이 부족하면 마이너스(단기 부채)로 처리하고 알린다 */
export function spendMoney(world: World, amount: number, reason: string, category: TimelineCategory = 'money'): void {
  world.player.money -= amount;
  world.player.totalSpent += Math.max(0, amount);
  const sign = amount >= 0 ? '-' : '+';
  logTimeline(world, category, reason, `${sign}${Math.abs(amount).toLocaleString('ko-KR')}원`);
}

export function clampValue(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function formatWon(amount: number): string {
  return `${Math.round(amount).toLocaleString('ko-KR')}원`;
}

export function formatManWon(amount: number): string {
  if (Math.abs(amount) >= 100_000_000) {
    const eok = amount / 100_000_000;
    return `${Number.isInteger(eok) ? eok : eok.toFixed(1)}억 원`;
  }
  if (Math.abs(amount) >= 10_000) {
    const man = amount / 10_000;
    return `${Number.isInteger(man) ? man : man.toFixed(1)}만 원`;
  }
  return formatWon(amount);
}
