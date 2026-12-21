import { STORAGE_KEYS } from '../constants/preview';
import { getLifeStage } from '../constants/lifeStages';
import { getRegion } from '../constants/regions';
import type { SaveData, SaveSlotMeta, World } from '../types/game';
import { storage } from './storage';
import { getAge } from './time';

export type SaveSlotId = 'auto' | '1' | '2' | '3';
export const SAVE_SLOTS: SaveSlotId[] = ['auto', '1', '2', '3'];
export const MANUAL_SLOT_IDS: SaveSlotId[] = ['1', '2', '3'];

const SLOT_KEYS: Record<SaveSlotId, string> = {
  auto: STORAGE_KEYS.saveAuto,
  '1': STORAGE_KEYS.saveSlot1,
  '2': STORAGE_KEYS.saveSlot2,
  '3': STORAGE_KEYS.saveSlot3,
};

export function slotLabel(slot: SaveSlotId): string {
  if (slot === 'auto') return '자동 저장';
  return `수동 슬롯 ${slot}`;
}

export function makeMeta(slot: SaveSlotId, world: World): SaveSlotMeta {
  return {
    slot,
    savedAt: new Date().toISOString(),
    playerName: world.player.name,
    age: getAge(world.player.birthDate, world.time),
    stageLabel: getLifeStage(world.player.stage).label,
    regionName: getRegion(world.player.regionId).name,
    money: world.player.money + world.player.savings,
    ended: world.ending !== null,
  };
}

function isValidWorld(value: unknown): value is World {
  if (!value || typeof value !== 'object') return false;
  const w = value as Partial<World>;
  return (
    typeof w.version === 'number' &&
    !!w.player &&
    typeof w.player.name === 'string' &&
    typeof w.player.money === 'number' &&
    !!w.npcs &&
    typeof w.npcs === 'object' &&
    !!w.relations &&
    typeof w.relations === 'object' &&
    !!w.time &&
    typeof w.time.year === 'number' &&
    Array.isArray(w.timeline) &&
    Array.isArray(w.threads)
  );
}

export function makeSaveData(world: World): SaveData {
  return {
    version: world.version,
    savedAt: new Date().toISOString(),
    world,
  };
}

export function normalizeSave(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<SaveData>;
  if (!isValidWorld(candidate.world)) return null;
  return { version: candidate.version ?? candidate.world!.version, savedAt: candidate.savedAt ?? new Date().toISOString(), world: candidate.world };
}

export async function writeSlot(slot: SaveSlotId, world: World): Promise<void> {
  await storage.set(SLOT_KEYS[slot], makeSaveData(world));
}

export async function readSlot(slot: SaveSlotId): Promise<SaveData | null> {
  const raw = await storage.get<unknown>(SLOT_KEYS[slot]);
  return normalizeSave(raw);
}

export async function deleteSlot(slot: SaveSlotId): Promise<void> {
  await storage.remove(SLOT_KEYS[slot]);
}

export async function listSlotMetas(): Promise<Record<SaveSlotId, SaveSlotMeta | null>> {
  const result = {} as Record<SaveSlotId, SaveSlotMeta | null>;
  for (const slot of SAVE_SLOTS) {
    const data = await readSlot(slot);
    result[slot] = data ? makeMeta(slot, data.world) : null;
  }
  return result;
}

export async function hasAnySave(): Promise<boolean> {
  for (const slot of SAVE_SLOTS) {
    const data = await readSlot(slot);
    if (data) return true;
  }
  return false;
}
