import { useContext, type CSSProperties } from 'react';
import { GameStateContext } from '../state/GameStateContext';
import type { GameDate, Gender, LifeStageId, NpcKind } from '../types/game';

/* 플레이어 아바타 세트 — 신생아·유아·아동 NPC 풀의 기본 얼굴로도 쓰인다 */
import newbornMale from '../assets/avatars/newborn-male.webp';
import newbornFemale from '../assets/avatars/newborn-female.webp';
import infantMale from '../assets/avatars/infant-male.webp';
import infantFemale from '../assets/avatars/infant-female.webp';
import childMale from '../assets/avatars/child-male.webp';
import childFemale from '../assets/avatars/child-female.webp';

/* NPC 전용 한국 웹툰 얼굴 — 유아 4+4, 아동 4+4, 청소년·성인 8+8, 중년 4+4, 노년 4+4 */
import infantMale2 from '../assets/npcs/infant-male-2.webp';
import infantMale3 from '../assets/npcs/infant-male-3.webp';
import infantMale4 from '../assets/npcs/infant-male-4.webp';
import infantMale5 from '../assets/npcs/infant-male-5.webp';
import infantFemale2 from '../assets/npcs/infant-female-2.webp';
import infantFemale3 from '../assets/npcs/infant-female-3.webp';
import infantFemale4 from '../assets/npcs/infant-female-4.webp';
import infantFemale5 from '../assets/npcs/infant-female-5.webp';
import childMale2 from '../assets/npcs/child-male-2.webp';
import childMale3 from '../assets/npcs/child-male-3.webp';
import childMale4 from '../assets/npcs/child-male-4.webp';
import childMale5 from '../assets/npcs/child-male-5.webp';
import childFemale2 from '../assets/npcs/child-female-2.webp';
import childFemale3 from '../assets/npcs/child-female-3.webp';
import childFemale4 from '../assets/npcs/child-female-4.webp';
import childFemale5 from '../assets/npcs/child-female-5.webp';
import youngMale1 from '../assets/npcs/young-male-1.webp';
import youngMale2 from '../assets/npcs/young-male-2.webp';
import youngMale3 from '../assets/npcs/young-male-3.webp';
import youngMale4 from '../assets/npcs/young-male-4.webp';
import youngMale5 from '../assets/npcs/young-male-5.webp';
import youngMale6 from '../assets/npcs/young-male-6.webp';
import youngMale7 from '../assets/npcs/young-male-7.webp';
import youngMale8 from '../assets/npcs/young-male-8.webp';
import youngFemale1 from '../assets/npcs/young-female-1.webp';
import youngFemale2 from '../assets/npcs/young-female-2.webp';
import youngFemale3 from '../assets/npcs/young-female-3.webp';
import youngFemale4 from '../assets/npcs/young-female-4.webp';
import youngFemale5 from '../assets/npcs/young-female-5.webp';
import youngFemale6 from '../assets/npcs/young-female-6.webp';
import youngFemale7 from '../assets/npcs/young-female-7.webp';
import youngFemale8 from '../assets/npcs/young-female-8.webp';
import middleMale1 from '../assets/npcs/middle-male-1.webp';
import middleMale2 from '../assets/npcs/middle-male-2.webp';
import middleMale3 from '../assets/npcs/middle-male-3.webp';
import middleMale4 from '../assets/npcs/middle-male-4.webp';
import middleFemale1 from '../assets/npcs/middle-female-1.webp';
import middleFemale2 from '../assets/npcs/middle-female-2.webp';
import middleFemale3 from '../assets/npcs/middle-female-3.webp';
import middleFemale4 from '../assets/npcs/middle-female-4.webp';
import seniorMale1 from '../assets/npcs/senior-male-1.webp';
import seniorMale2 from '../assets/npcs/senior-male-2.webp';
import seniorMale3 from '../assets/npcs/senior-male-3.webp';
import seniorMale4 from '../assets/npcs/senior-male-4.webp';
import seniorFemale1 from '../assets/npcs/senior-female-1.webp';
import seniorFemale2 from '../assets/npcs/senior-female-2.webp';
import seniorFemale3 from '../assets/npcs/senior-female-3.webp';
import seniorFemale4 from '../assets/npcs/senior-female-4.webp';

/** NPC 나이대 구분 */
export type NpcAgeBand = 'newborn' | 'infant' | 'child' | 'young' | 'middle' | 'senior';

const BAND_LABELS: Record<NpcAgeBand, string> = {
  newborn: '신생아',
  infant: '유아',
  child: '아동',
  young: '청소년·성인',
  middle: '중년',
  senior: '노년',
};

/**
 * 나이대 × 성별 얼굴 풀 — 어떤 나이대에서도 형제자매 최대 4명이 서로 겹치지 않도록 구성했다.
 * - 신생아: 플레이어 신생아 아바타 1종 (아직 태어난 아기)
 * - 유아/아동: 플레이어 유아·아동 아바타 + NPC 전용 변형 4종 = 5종 (플레이어 본인 얼굴 제외해도 4종 남음)
 * - 청소년·성인: NPC 전용 8종 (형제자매 4명 + 친구·연인·동료·선생님이 겹치지 않도록 8종)
 * - 중년/노년: 부모님 세대 전용 변형 각 4종 (나이 든 형제자매 4명까지 구분)
 */
const FACE_POOLS: Record<NpcAgeBand, Record<Gender, string[]>> = {
  newborn: { male: [newbornMale], female: [newbornFemale] },
  infant: {
    male: [infantMale, infantMale2, infantMale3, infantMale4, infantMale5],
    female: [infantFemale, infantFemale2, infantFemale3, infantFemale4, infantFemale5],
  },
  child: {
    male: [childMale, childMale2, childMale3, childMale4, childMale5],
    female: [childFemale, childFemale2, childFemale3, childFemale4, childFemale5],
  },
  young: {
    male: [youngMale1, youngMale2, youngMale3, youngMale4, youngMale5, youngMale6, youngMale7, youngMale8],
    female: [youngFemale1, youngFemale2, youngFemale3, youngFemale4, youngFemale5, youngFemale6, youngFemale7, youngFemale8],
  },
  middle: {
    male: [middleMale1, middleMale2, middleMale3, middleMale4],
    female: [middleFemale1, middleFemale2, middleFemale3, middleFemale4],
  },
  senior: {
    male: [seniorMale1, seniorMale2, seniorMale3, seniorMale4],
    female: [seniorFemale1, seniorFemale2, seniorFemale3, seniorFemale4],
  },
};

/** 플레이어 본인이 쓰는 아바타 — NPC에게 같은 얼굴이 배정되지 않도록 제외 키로 쓴다 */
const PLAYER_STAGE_SOURCES: Partial<Record<LifeStageId, Record<Gender, string>>> = {
  newborn: { male: newbornMale, female: newbornFemale },
  infant: { male: infantMale, female: infantFemale },
  child: { male: childMale, female: childFemale },
};

/** 아바타 뒤 파스텔 원에 쓰는 은은한 색조 모음 */
const FACE_HUES = [212, 340, 28, 158, 266, 190, 46, 300];

export interface NpcAvatarSubject {
  id: string;
  name: string;
  gender: Gender;
  age: number;
  birthDate: GameDate;
  /** 가족(부모·형제자매·배우자·연인·자녀)을 먼저 배정해 형제자매끼리 절대 겹치지 않게 한다 */
  kind?: NpcKind;
}

export interface NpcFace {
  src: string;
  band: NpcAgeBand;
  /** 풀 안에서의 순서(디버그·검증용) */
  index: number;
  poolSize: number;
  hue: number;
}

/** 나이로 NPC 얼굴 나이대 결정 — 1세 이상은 유아 풀로 묶어 갓난 형제자매가 플레이어 신생아 얼굴과 겹치지 않게 한다 */
export function npcAgeBand(age: number): NpcAgeBand {
  if (age <= 0) return 'newborn';
  if (age <= 6) return 'infant';
  if (age <= 12) return 'child';
  if (age <= 39) return 'young';
  if (age <= 59) return 'middle';
  return 'senior';
}

/** 문자열 → 32비트 해시 (FNV-1a) */
function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * NPC 고유 시드 — id 뿐 아니라 이름·생년월일까지 섞어
 * 새 게임마다 부모님(항상 같은 id)과 형제자매에게도 다른 얼굴 조합이 배정되게 한다.
 */
export function npcSeed(npc: NpcAvatarSubject): string {
  const birth = npc.birthDate ? `${npc.birthDate.year}-${npc.birthDate.month}-${npc.birthDate.day}` : '';
  return `${npc.id}|${npc.name}|${birth}`;
}

const FAMILY_KINDS: NpcKind[] = ['parent', 'sibling', 'spouse', 'lover', 'child'];

function familyPriority(npc: NpcAvatarSubject): number {
  return npc.kind && FAMILY_KINDS.includes(npc.kind) ? 0 : 1;
}

/**
 * NPC 목록 전체에 겹치지 않는 얼굴을 결정적으로 배정한다.
 * - 같은 (나이대 × 성별) 풀 안에서 가족(부모·형제자매·배우자·연인·자녀)을 먼저, 그다음 id 순으로
 *   고유 시드 해시 위치에서 시작해 아직 쓰지 않은 얼굴을 찾아 배정한다(결정적 순열).
 * - `excludeSrcs`(플레이어 본인 아바타)는 가족 배정이 우선이므로 풀이 비지 않는 한 건너뛴다.
 * - 목록이 풀보다 크면 남는 인원은 해시 위치부터 순환한다.
 * - 정렬 기준이 id·우선순위로 고정돼 있어 어느 화면에서 어떤 부분집합을 넘겨도 같은 NPC는 같은 얼굴이다.
 */
export function assignNpcFaces(roster: NpcAvatarSubject[], excludeSrcs: string[] = []): Record<string, NpcFace> {
  const result: Record<string, NpcFace> = {};
  const sorted = [...roster].sort((a, b) => {
    const pa = familyPriority(a);
    const pb = familyPriority(b);
    if (pa !== pb) return pa - pb;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const taken = new Map<string, Set<number>>();
  const excluded = new Set(excludeSrcs);

  for (const npc of sorted) {
    if (result[npc.id]) continue;
    const band = npcAgeBand(npc.age);
    const fullPool = FACE_POOLS[band][npc.gender];
    // 플레이어 본인 얼굴은 제외 — 단, 풀이 완전히 비면 어쩔 수 없이 원래 풀을 쓴다
    const available = fullPool.filter((src) => !excluded.has(src));
    const pool = available.length > 0 ? available : fullPool;
    const key = `${band}:${npc.gender}`;
    const used = taken.get(key) ?? new Set<number>();
    const seed = npcSeed(npc);
    let index = hashSeed(seed) % pool.length;

    if (used.size < pool.length) {
      let probe = 0;
      while (used.has(index) && probe < pool.length) {
        index = (index + 1) % pool.length;
        probe += 1;
      }
      used.add(index);
      taken.set(key, used);
    }

    result[npc.id] = {
      src: pool[index],
      band,
      index,
      poolSize: pool.length,
      hue: FACE_HUES[hashSeed(`${seed}|hue`) % FACE_HUES.length],
    };
  }

  return result;
}

interface NpcAvatarProps {
  npc: NpcAvatarSubject;
  /** 같은 게임의 전체 NPC 목록 — 넘기면 나이대·성별 안에서 얼굴이 겹치지 않는다 */
  roster?: NpcAvatarSubject[];
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  /** 옆에 이름이 있어 장식용(aria-hidden)으로만 표시할 때 */
  decorative?: boolean;
  /** 별세 등으로 흐리게 표시 */
  muted?: boolean;
  /** 플레이어 본인 얼굴 제외를 직접 지정할 때(기본은 현재 플레이어 단계·성별 아바타 자동 제외) */
  excludeSrcs?: string[];
}

/** NPC 고유 웹툰 얼굴 원형 아바타 */
export function NpcAvatar({ npc, roster, size = 'sm', className, decorative = false, muted = false, excludeSrcs }: NpcAvatarProps) {
  const ctx = useContext(GameStateContext);
  const player = ctx?.state.world?.player;
  const playerSrc = player ? PLAYER_STAGE_SOURCES[player.stage]?.[player.gender] : undefined;
  const excluded = excludeSrcs ?? (playerSrc ? [playerSrc] : []);
  const faces = assignNpcFaces(roster && roster.length > 0 ? roster : [npc], excluded);
  const face = faces[npc.id] ?? assignNpcFaces([npc], excluded)[npc.id];
  const style = { '--npc-hue': face.hue } as CSSProperties;

  return (
    <span
      className={`npc-avatar npc-avatar--${size}${muted ? ' is-muted' : ''}${className ? ` ${className}` : ''}`}
      style={style}
      data-npc-avatar={npc.id}
      data-band={face.band}
      data-face-index={face.index}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : `${npc.name} ${BAND_LABELS[face.band]} 얼굴`}
      aria-hidden={decorative ? true : undefined}
    >
      <img className="npc-avatar__img" src={face.src} alt="" draggable={false} />
    </span>
  );
}

interface NpcAvatarStackProps {
  npcs: NpcAvatarSubject[];
  roster?: NpcAvatarSubject[];
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

/** 단체 대화용 — 참여자 얼굴 두 개를 겹쳐 보여 주는 스택 아바타 */
export function NpcAvatarStack({ npcs, roster, size = 'sm', className }: NpcAvatarStackProps) {
  const visible = npcs.filter(Boolean).slice(0, 2);
  return (
    <span className={`npc-avatar-stack npc-avatar-stack--${size}${className ? ` ${className}` : ''}`} aria-hidden="true">
      {visible.map((npc) => (
        <NpcAvatar key={npc.id} npc={npc} roster={roster} size={size} decorative />
      ))}
    </span>
  );
}
