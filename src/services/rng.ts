import type { World } from '../types/game';

/** 시드 기반 난수 (mulberry32) — 같은 세이브는 같은 결과를 낸다 */
export interface Rng {
  state: number;
  next(): number;
  float(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  chance(probability: number): boolean;
  shuffle<T>(items: readonly T[]): T[];
}

export function createRng(seed: number): Rng {
  const state = { value: (seed >>> 0) || 1 };
  const api: Rng = {
    get state() {
      return state.value;
    },
    set state(v: number) {
      state.value = (v >>> 0) || 1;
    },
    next() {
      state.value = (state.value + 0x6d2b79f5) >>> 0;
      let t = state.value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    float() {
      return api.next();
    },
    int(min: number, max: number) {
      return Math.floor(api.next() * (max - min + 1)) + min;
    },
    pick<T>(items: readonly T[]): T {
      return items[Math.floor(api.next() * items.length)];
    },
    chance(probability: number) {
      return api.next() < probability;
    },
    shuffle<T>(items: readonly T[]): T[] {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(api.next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
  return api;
}

export function rngFromWorld(world: World): Rng {
  return createRng(world.rngState || world.seed);
}

export function saveRng(world: World, rng: Rng): void {
  world.rngState = rng.state;
}

export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
