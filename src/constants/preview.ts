import type { Settings } from '../types/game';

/** LocalStorage 저장 키 (어댑터 내부에서 real-life. 네임스페이스가 붙는다) */
export const STORAGE_KEYS = {
  settings: 'settings',
  saveAuto: 'save.auto',
  saveSlot1: 'save.slot.1',
  saveSlot2: 'save.slot.2',
  saveSlot3: 'save.slot.3',
} as const;

/** 기본 UI 설정 */
export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  fontSize: 'normal',
};
