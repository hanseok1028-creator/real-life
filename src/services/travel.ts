import { PLACES, getPlace } from '../constants/places';
import { getRegion, distanceKm } from '../constants/regions';
import type { PlaceDefinition, PlaceType, RegionId, World } from '../types/game';
import { addDiary, addExperience, addSkill, clamp100, formatManWon, logTimeline, updateMood } from './core';
import { payFromAssets } from './economy';
import { getAge } from './time';
import { getJob } from '../constants/jobs';

export type TravelMode = 'bus' | 'train' | 'plane';

export interface TravelOption {
  mode: TravelMode;
  label: string;
  minutes: number;
  cost: number;
  description: string;
  available: boolean;
  reason?: string;
}

const AIRPORT_REGIONS: RegionId[] = ['seoul', 'incheon', 'busan', 'daegu', 'gwangju', 'daejeon', 'ulsan', 'jeju', 'gyeongnam', 'jeju'];

export function getAvailablePlaces(world: World): PlaceDefinition[] {
  const ids: PlaceType[] = ['home', 'hospital', 'market', 'park', 'gym', 'library', 'cafe', 'bank', 'community'];
  if (world.player.education.current) ids.unshift('school');
  if (world.player.career.status === 'employed') {
    const job = getJob(world.player.career.jobId);
    if (job && !ids.includes(job.workplace)) ids.unshift(job.workplace);
    if (!ids.includes('office')) ids.push('office');
  }
  if (world.player.career.status === 'retired' && !ids.includes('park')) ids.push('park');
  return ids.map((id) => getPlace(id)).filter((place) => PLACES.some((p) => p.id === place.id));
}

/** 같은 도시 안에서 장소 이동 (20분 소요는 호출부에서 advanceTime으로 처리) */
export function moveToPlace(world: World, placeId: PlaceType): { ok: boolean; message: string } {
  const available = getAvailablePlaces(world).map((place) => place.id);
  if (!available.includes(placeId)) {
    const label: Record<PlaceType, string> = {
      home: '우리 집',
      school: '학교',
      work: '직장',
      hospital: '병원',
      market: '마트·상가',
      park: '공원',
      gym: '헬스장',
      library: '도서관',
      cafe: '카페',
      bank: '은행',
      office: '사무실',
      studio: '스튜디오',
      community: '주민센터·문화센터',
    };
    return { ok: false, message: `${label[placeId]}은(는) 지금 갈 수 있는 장소가 아닙니다. (재학·재직 중일 때 이용 가능)` };
  }
  if (world.player.placeId === placeId) return { ok: false, message: '이미 이 장소에 있습니다.' };
  world.player.placeId = placeId;
  const place = getPlace(placeId);
  world.player.needs.energy = clamp100(world.player.needs.energy - 3);
  return { ok: true, message: `${place.name}(으)로 이동했습니다.` };
}

export function getTravelOptions(world: World, toRegionId: RegionId): TravelOption[] {
  const from = world.player.regionId;
  if (from === toRegionId) return [];
  const region = getRegion(from);
  const target = getRegion(toRegionId);
  const dist = distanceKm(from, toRegionId);
  const age = getAge(world.player.birthDate, world.time);
  const familyFactor = age < 19 ? 0.6 : 1;
  const timeFactor = age < 19 ? 1.15 : 1;

  const bus: TravelOption = {
    mode: 'bus',
    label: '고속버스',
    minutes: Math.round(Math.max(40, (dist / 60) * 60 + 25) * timeFactor),
    cost: Math.round(((dist * 130 + 2500) * familyFactor) / 100) * 100,
    description: '경제적이고 전국 어디든 갈 수 있어요',
    available: true,
  };
  const trainMinutes = Math.round(Math.max(45, (dist / 120) * 60 + 35) * timeFactor);
  const train: TravelOption = {
    mode: 'train',
    label: '기차·KTX',
    minutes: trainMinutes,
    cost: Math.round(((dist * 200 + 3500) * familyFactor) / 100) * 100,
    description: '빠르고 편안한 철도 여행',
    available: true,
  };
  const hasAirport = AIRPORT_REGIONS.includes(from) && AIRPORT_REGIONS.includes(toRegionId);
  const plane: TravelOption = {
    mode: 'plane',
    label: '비행기',
    minutes: Math.round(Math.max(90, 50 + dist / 6) * timeFactor),
    cost: Math.round(((dist * 90 + 65_000) * familyFactor) / 100) * 100,
    description: `${region.shortName}·${target.shortName} 공항 기준, 기다리는 시간 포함`,
    available: hasAirport && dist >= 200,
    reason: hasAirport ? '비행기는 200km 이상 먼 거리만 운항합니다' : '출발 또는 도착 지역에 공항이 없습니다',
  };
  return [bus, train, plane];
}

export function travelTo(world: World, toRegionId: RegionId, mode: TravelMode): { ok: boolean; message: string } {
  const player = world.player;
  if (world.ending) return { ok: false, message: '인생이 마무리되어 여행할 수 없습니다.' };
  if (player.regionId === toRegionId) return { ok: false, message: '이미 이 지역에 있습니다.' };
  const option = getTravelOptions(world, toRegionId).find((item) => item.mode === mode);
  if (!option) return { ok: false, message: '이동 수단을 찾을 수 없습니다.' };
  if (!option.available) return { ok: false, message: option.reason ?? '이용할 수 없습니다.' };
  const target = getRegion(toRegionId);
  const tripCost = Math.round((30_000 * target.costIndex) / 1000) * 1000;
  if (player.money + player.savings < option.cost + tripCost) {
    return { ok: false, message: `여행 경비가 부족합니다. (교통 ${formatManWon(option.cost)} + 식비·숙박 ${formatManWon(tripCost)} = ${formatManWon(option.cost + tripCost)} 필요)` };
  }
  payFromAssets(world, option.cost + tripCost);
  player.totalSpent += option.cost + tripCost;

  const firstVisit = !world.unlockedRegionIds.includes(toRegionId);
  player.regionId = toRegionId;
  player.placeId = 'home';
  // 독립해서 살고 있는 곳이 아니라면 부모님 집은 출생지 기준 — 임시 여행 숙소는 home으로 표현
  if (firstVisit) {
    world.unlockedRegionIds.push(toRegionId);
    logTimeline(world, 'travel', `${target.name} 해금 — 처음 발을 디뎠다!`, `${target.environment}`);
    addExperience(world, 'travel_region', '새 지역 여행');
    updateMood(world, 10, -6);
    addDiary(world, `${target.shortName}에 가다`, `${option.label}을(를) 타고 ${target.name}에 도착했다. ${target.description}`);
  } else {
    logTimeline(world, 'travel', `${target.name}(으)로 ${option.label}을(를) 타고 다녀왔다.`, `${formatManWon(option.cost)}`);
  }
  addSkill(world, 'social', 1);
  logTimeline(world, 'money', `${target.shortName} 여행 중 식비·숙박비 지출`, `${formatManWon(tripCost)}`);

  return { ok: true, message: `${option.label}을(를) 타고 ${target.name}에 도착했습니다! (교통 ${formatManWon(option.cost)} + 식비·숙박 ${formatManWon(tripCost)})` };
}

export function travelSummary(world: World): string {
  return `방문 지역 ${world.unlockedRegionIds.length}/17 · 현재 ${getRegion(world.player.regionId).name}`;
}
