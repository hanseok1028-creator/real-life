import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../constants/preview';
import { storage } from '../services/storage';
import type {
  FontSizeMode,
  GameDate,
  Gender,
  NavTab,
  PlaceType,
  PromiseContactAction,
  RegionId,
  SaveSlotMeta,
  Settings,
  ThemeMode,
  World,
} from '../types/game';
import type { StorageInspection } from '../types/storage';
import { createNewWorld, localToday } from '../services/character';
import { advanceTime, skipTime as engineSkipTime } from '../services/world';
import { executeAction } from '../services/actions';
import { moveToPlace as engineMoveToPlace, travelTo, getTravelOptions, type TravelMode } from '../services/travel';
import {
  callNpc,
  chooseHangoutTopic,
  contactPromise,
  createGroupThread,
  doHangoutActivity,
  ensureDmThread,
  finishHangout,
  keepPromise,
  meetNpc,
  planChild,
  proposeMarriage,
  proposeMeetup,
  confessToNpc,
  reconcileNpc,
  respondToPromise,
  sendChatMessage,
  sendGift,
  sendHangoutInvite,
  sendHangoutText,
  startHangout,
  type HangoutInviteOptions,
} from '../services/relations';
import { resolveLifeEvent } from '../services/events';
import { applyForJob, resignJob, takeCertification } from '../services/career';
import { buyCar, buyHome, depositToSavings, moveBackHome, rentHome, repayLoan, takeLoan, withdrawFromSavings } from '../services/economy';
import { CERTIFICATIONS } from '../constants/education';
import { createGoal } from '../constants/goals';
import { checkGoals } from '../services/events';
import {
  deleteSlot as deleteSaveSlot,
  listSlotMetas,
  makeMeta,
  readSlot,
  writeSlot,
  hasAnySave,
  type SaveSlotId,
} from '../services/save';

export interface ToastState {
  id: number;
  text: string;
  tone: 'ok' | 'warn';
}

/** 자동 시간 진행 배속 — 0이면 일시정지, 1·3·10이면 1초마다 각각 5·15·50분씩 흐른다 */
export type TimeSpeed = 0 | 1 | 3 | 10;
export const AUTO_TICK_MS = 1000;
export function autoTickMinutes(speed: TimeSpeed): number {
  if (speed === 1) return 5;
  if (speed === 3) return 15;
  if (speed === 10) return 50;
  return 0;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
}

export interface GameState {
  ready: boolean;
  activeTab: NavTab | null;
  settings: Settings;
  world: World | null;
  /** 월드가 없거나 '새 인생 시작'을 눌렀을 때 캐릭터 생성 화면 표시 */
  showNewLife: boolean;
  storageInfo: StorageInspection | null;
  lastSavedAt: string | null;
  slotMetas: Record<SaveSlotId, SaveSlotMeta | null>;
  toast: ToastState | null;
  /** 현재 장소에서 진행 중인 만남(약속 id) — 전체 화면 만남 오버레이 표시용 */
  hangoutPromiseId: string | null;
  /** 자동 시간 진행 배속 (0=정지) */
  autoSpeed: TimeSpeed;
}

type Action =
  | {
      type: 'HYDRATE';
      settings: Settings;
      world: World | null;
      showNewLife: boolean;
      storageInfo: StorageInspection;
      slotMetas: Record<SaveSlotId, SaveSlotMeta | null>;
    }
  | { type: 'SET_WORLD'; world: World | null }
  | { type: 'SET_SHOW_NEW_LIFE'; show: boolean }
  | { type: 'SET_SETTINGS'; settings: Settings }
  | { type: 'SELECT_TAB'; tab: NavTab }
  | { type: 'SET_TAB'; tab: NavTab | null }
  | { type: 'GO_HOME' }
  | { type: 'SET_STORAGE_INFO'; info: StorageInspection }
  | { type: 'SET_SLOT_METAS'; metas: Record<SaveSlotId, SaveSlotMeta | null> }
  | { type: 'SET_LAST_SAVED'; at: string }
  | { type: 'SET_TOAST'; toast: ToastState | null }
  | { type: 'SET_HANGOUT'; promiseId: string | null }
  | { type: 'SET_AUTO_SPEED'; speed: TimeSpeed };

const EMPTY_METAS: Record<SaveSlotId, SaveSlotMeta | null> = { auto: null, '1': null, '2': null, '3': null };

function initialState(): GameState {
  return {
    ready: false,
    activeTab: null,
    settings: DEFAULT_SETTINGS,
    world: null,
    showNewLife: false,
    storageInfo: null,
    lastSavedAt: null,
    slotMetas: EMPTY_METAS,
    toast: null,
    hangoutPromiseId: null,
    autoSpeed: 1,
  };
}

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'HYDRATE':
      return {
        ...state,
        ready: true,
        settings: action.settings,
        world: action.world,
        showNewLife: action.showNewLife,
        storageInfo: action.storageInfo,
        slotMetas: action.slotMetas,
      };
    case 'SET_WORLD':
      return { ...state, world: action.world };
    case 'SET_SHOW_NEW_LIFE':
      return { ...state, showNewLife: action.show };
    case 'SET_SETTINGS':
      return { ...state, settings: action.settings };
    case 'SELECT_TAB':
      return { ...state, activeTab: state.activeTab === action.tab ? null : action.tab };
    case 'SET_TAB':
      return { ...state, activeTab: action.tab };
    case 'GO_HOME':
      return { ...state, activeTab: null };
    case 'SET_STORAGE_INFO':
      return { ...state, storageInfo: action.info };
    case 'SET_SLOT_METAS':
      return { ...state, slotMetas: action.metas };
    case 'SET_LAST_SAVED':
      return { ...state, lastSavedAt: action.at };
    case 'SET_TOAST':
      return { ...state, toast: action.toast };
    case 'SET_HANGOUT':
      return { ...state, hangoutPromiseId: action.promiseId };
    case 'SET_AUTO_SPEED':
      return { ...state, autoSpeed: action.speed };
    default:
      return state;
  }
}

function normalizeSettings(value: unknown): Settings | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<Settings>;
  const theme = candidate.theme === 'dark' || candidate.theme === 'light' ? candidate.theme : null;
  const fontSize = candidate.fontSize === 'normal' || candidate.fontSize === 'large' ? candidate.fontSize : null;
  if (!theme || !fontSize) return null;
  return { theme, fontSize };
}

export interface StartNewLifeOptions {
  givenName: string;
  surname?: string;
  gender: Gender;
}

export interface GameStateActions {
  selectTab(tab: NavTab): void;
  goHome(): void;
  /** 현재 탭에서 뒤로가기: 이전 탭(없으면 홈)으로 */
  backFromTab(): void;
  /** 자동 시간 진행 배속 변경 (0=정지) */
  setAutoSpeed(speed: TimeSpeed): void;
  /** 시간을 N시간 건너뛴다 (사건이 생기면 멈춤) */
  skipHours(hours: number): void;
  setTheme(theme: ThemeMode): Promise<void>;
  setFontSize(fontSize: FontSizeMode): Promise<void>;
  refreshStorageInfo(): Promise<void>;
  refreshSlotMetas(): Promise<void>;
  enterNewLifeScreen(): Promise<void>;
  cancelNewLife(): void;
  startNewLife(options: StartNewLifeOptions): Promise<void>;
  performAction(actionId: string): void;
  moveToPlace(placeId: PlaceType): void;
  moveAndAct(placeId: PlaceType, actionId: string): void;
  skipDays(days: number): void;
  sendMessage(threadId: string, text: string): void;
  ensureChat(npcId: string): Promise<string | null>;
  markThreadRead(threadId: string): void;
  callNpc(npcId: string): void;
  sendGift(npcId: string, tierId: string): void;
  meetNpc(npcId: string): void;
  reconcileNpc(npcId: string): void;
  confessNpc(npcId: string): void;
  proposeNpc(npcId: string): void;
  planChild(): void;
  respondPromise(promiseId: string, accept: boolean): void;
  keepPromise(promiseId: string): void;
  proposeMeetup(npcId: string): void;
  /** 친구에게 놀자고 연락 / 연인·배우자에게 데이트 신청 */
  inviteHangout(npcId: string, options: HangoutInviteOptions): void;
  /** 약속 당일 내가 먼저 연락: 출발·도착·늦음(+30분)·취소 */
  contactPromise(promiseId: string, action: PromiseContactAction): void;
  /** 약속 장소로 이동해 만남 씬 열기 */
  openHangout(promiseId: string): void;
  chooseHangoutTopic(promiseId: string, topicId: string): void;
  sendHangoutText(promiseId: string, text: string): void;
  doHangoutActivity(promiseId: string, activityId: string): void;
  finishHangout(promiseId: string): void;
  closeHangout(): void;
  createGroup(participantIds: string[], name?: string): void;
  resolveEvent(optionId: string): void;
  applyForJob(jobId: string): void;
  resignJob(): void;
  takeCertification(certId: string): void;
  deposit(amount: number): void;
  withdraw(amount: number): void;
  takeLoan(amount: number): void;
  repayLoan(loanId: string, amount: number): void;
  buyCar(modelId: string): void;
  buyHome(): void;
  rentHome(regionId: RegionId): void;
  moveBackHome(): void;
  travel(toRegionId: RegionId, mode: TravelMode): void;
  addGoal(goalId: string): void;
  saveToSlot(slot: SaveSlotId): Promise<void>;
  loadFromSlot(slot: SaveSlotId): Promise<void>;
  deleteSaveSlot(slot: SaveSlotId): Promise<void>;
  showToast(text: string, tone?: 'ok' | 'warn'): void;
  clearToast(): void;
  confirm(request: ConfirmRequest): Promise<boolean>;
  resolveConfirm(ok: boolean): void;
}

export interface GameStateContextValue {
  state: GameState;
  actions: GameStateActions;
  confirmRequest: ConfirmRequest | null;
}

export const GameStateContext = createContext<GameStateContextValue | null>(null);

export function GameStateProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const worldRef = useRef<World | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const confirmResolver = useRef<((ok: boolean) => void) | null>(null);
  /** 탭 방문 기록 — 뒤로가기로 이전 탭(또는 홈)에 돌아가기 위해 */
  const activeTabRef = useRef<NavTab | null>(null);
  activeTabRef.current = state.activeTab;
  const tabHistoryRef = useRef<(NavTab | null)[]>([]);

  // 테마·글자 크기 DOM 반영
  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
    document.documentElement.dataset.fontSize = state.settings.fontSize;
  }, [state.settings]);

  // 초기 로드: 설정 + 자동 저장(또는 가장 최근 수동 슬롯) 불러오기
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const [storedSettings, metas] = await Promise.all([storage.get<unknown>(STORAGE_KEYS.settings), listSlotMetas()]);
      const settings = normalizeSettings(storedSettings) ?? DEFAULT_SETTINGS;
      if (!normalizeSettings(storedSettings)) {
        await storage.set(STORAGE_KEYS.settings, settings).catch(() => undefined);
      }
      let world: World | null = null;
      const auto = await readSlot('auto');
      if (auto) {
        world = auto.world;
      } else {
        for (const slot of ['1', '2', '3'] as SaveSlotId[]) {
          const data = await readSlot(slot);
          if (data) {
            world = data.world;
            break;
          }
        }
      }
      const storageInfo = await storage.inspect();
      if (!cancelled) {
        worldRef.current = world;
        dispatch({
          type: 'HYDRATE',
          settings,
          world,
          showNewLife: world === null,
          storageInfo,
          slotMetas: metas,
        });
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = useCallback((text: string, tone: 'ok' | 'warn' = 'ok') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    const toast: ToastState = { id: Date.now(), text, tone };
    dispatch({ type: 'SET_TOAST', toast });
    toastTimer.current = window.setTimeout(() => {
      dispatch({ type: 'SET_TOAST', toast: null });
    }, 3200);
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    dispatch({ type: 'SET_TOAST', toast: null });
  }, []);

  const refreshSlotMetas = useCallback(async () => {
    const metas = await listSlotMetas();
    dispatch({ type: 'SET_SLOT_METAS', metas });
  }, []);

  const autoSave = useCallback(async (world: World) => {
    try {
      await writeSlot('auto', world);
      const metas = await listSlotMetas();
      dispatch({ type: 'SET_SLOT_METAS', metas });
      dispatch({ type: 'SET_LAST_SAVED', at: new Date().toISOString() });
    } catch {
      // 저장 공간 부족 등은 조용히 무시하지 않고 토스트로 알린다
      showToast('자동 저장에 실패했습니다. 저장 공간을 확인해 주세요.', 'warn');
    }
  }, [showToast]);

  /** 월드 복제 → 변경 → 필요 시 시간 진행 → 커밋 + 자동 저장 */
  const mutate = useCallback(
    (fn: (draft: World) => string | null | undefined | void, minutes = 0) => {
      const current = worldRef.current;
      if (!current) return;
      const draft: World = structuredClone(current);
      const message = fn(draft);
      if (minutes > 0) advanceTime(draft, minutes);
      draft.updatedAt = new Date().toISOString();
      worldRef.current = draft;
      dispatch({ type: 'SET_WORLD', world: draft });
      if (message) showToast(message);
      void autoSave(draft);
    },
    [autoSave, showToast],
  );

  const applyWorld = useCallback(
    (world: World) => {
      worldRef.current = world;
      dispatch({ type: 'SET_WORLD', world });
      void autoSave(world);
    },
    [autoSave],
  );

  const confirm = useCallback((request: ConfirmRequest) => {
    return new Promise<boolean>((resolve) => {
      confirmResolver.current = resolve;
      setConfirmRequest(request);
    });
  }, []);

  const resolveConfirm = useCallback((ok: boolean) => {
    setConfirmRequest(null);
    if (confirmResolver.current) {
      confirmResolver.current(ok);
      confirmResolver.current = null;
    }
  }, []);

  const actions: GameStateActions = useMemo(() => {
    return {
      selectTab: (tab) => {
        const current = activeTabRef.current;
        if (current !== tab) tabHistoryRef.current.push(current);
        dispatch({ type: 'SELECT_TAB', tab });
      },
      goHome: () => {
        tabHistoryRef.current = [];
        dispatch({ type: 'GO_HOME' });
      },
      backFromTab: () => {
        const current = activeTabRef.current;
        const stack = tabHistoryRef.current;
        let next: NavTab | null = null;
        while (stack.length > 0) {
          const candidate = stack.pop() ?? null;
          if (candidate !== current) {
            next = candidate;
            break;
          }
        }
        dispatch({ type: 'SET_TAB', tab: next });
      },
      setAutoSpeed: (speed) => dispatch({ type: 'SET_AUTO_SPEED', speed }),
      skipHours: (hours) => {
        mutate((draft) => {
          if (draft.ending) return '인생이 마무리되었습니다.';
          if (draft.pendingEvent) return '중요한 사건을 먼저 해결해 주세요.';
          advanceTime(draft, hours * 60, { stopOnEvent: true });
          if (draft.pendingEvent) return `${hours}시간 뒤, 중요한 사건이 생겨 시간이 멈췄습니다.`;
          return `${hours}시간이 지났습니다. (${String(draft.time.hour).padStart(2, '0')}:${String(draft.time.minute).padStart(2, '0')})`;
        });
      },
      setTheme: async (theme) => {
        const next = { ...state.settings, theme };
        dispatch({ type: 'SET_SETTINGS', settings: next });
        await storage.set(STORAGE_KEYS.settings, next).catch(() => showToast('설정 저장에 실패했습니다.', 'warn'));
      },
      setFontSize: async (fontSize) => {
        const next = { ...state.settings, fontSize };
        dispatch({ type: 'SET_SETTINGS', settings: next });
        await storage.set(STORAGE_KEYS.settings, next).catch(() => showToast('설정 저장에 실패했습니다.', 'warn'));
      },
      refreshStorageInfo: async () => {
        const info = await storage.inspect();
        dispatch({ type: 'SET_STORAGE_INFO', info });
      },
      refreshSlotMetas,
      enterNewLifeScreen: async () => {
        if (worldRef.current) {
          const ok = await confirm({
            title: '새 인생을 시작할까요?',
            message:
              '지금 진행 중인 인생은 자동 저장 슬롯에서 새 인생으로 덮어쓰여집니다. 수동 슬롯(1~3)에 저장해 둔 기록은 그대로 남습니다. 새 인생을 시작하기 전에 설정에서 수동 슬롯에 저장해 두세요.',
            confirmLabel: '새 인생 시작',
            cancelLabel: '취소',
            danger: true,
          });
          if (!ok) return;
        } else {
          const anySave = await hasAnySave();
          if (anySave) {
            const ok = await confirm({
              title: '기존 저장 데이터가 있습니다',
              message: '새 인생을 시작하면 자동 저장 슬롯이 새 인생으로 덮어쓰여집니다. 수동 슬롯의 기록은 유지됩니다. 계속할까요?',
              confirmLabel: '계속',
              cancelLabel: '취소',
            });
            if (!ok) return;
          }
        }
        dispatch({ type: 'SET_SHOW_NEW_LIFE', show: true });
        dispatch({ type: 'GO_HOME' });
      },
      cancelNewLife: () => {
        if (worldRef.current) dispatch({ type: 'SET_SHOW_NEW_LIFE', show: false });
      },
      startNewLife: async (options) => {
        const today: GameDate = localToday();
        const world = createNewWorld({
          givenName: options.givenName.trim(),
          surname: options.surname?.trim() || undefined,
          gender: options.gender,
          currentDate: today,
        });
        world.flags.lastStage = 'newborn';
        worldRef.current = world;
        dispatch({ type: 'SET_WORLD', world });
        dispatch({ type: 'SET_SHOW_NEW_LIFE', show: false });
        dispatch({ type: 'SET_HANGOUT', promiseId: null });
        dispatch({ type: 'GO_HOME' });
        showToast(`${world.player.name}이(가) ${world.player.regionId ? '대한민국' : ''}에서 태어났습니다!`, 'ok');
        await autoSave(world);
      },
      performAction: (actionId) => {
        mutate((draft) => {
          const res = executeAction(draft, actionId);
          if (!res.ok) return res.message;
          if (res.minutes > 0) advanceTime(draft, res.minutes);
          return res.message;
        });
      },
      moveToPlace: (placeId) => {
        mutate((draft) => {
          const res = engineMoveToPlace(draft, placeId);
          if (!res.ok) return res.message;
          advanceTime(draft, 20);
          return res.message;
        });
      },
      moveAndAct: (placeId, actionId) => {
        mutate((draft) => {
          if (draft.player.placeId !== placeId) {
            const moved = engineMoveToPlace(draft, placeId);
            if (!moved.ok) return moved.message;
            advanceTime(draft, 20);
          }
          const res = executeAction(draft, actionId);
          if (!res.ok) return res.message;
          if (res.minutes > 0) advanceTime(draft, res.minutes);
          return res.message;
        });
      },
      skipDays: (days) => {
        mutate((draft) => {
          const res = engineSkipTime(draft, days);
          return res.message;
        });
      },
      sendMessage: (threadId, text) => {
        let hangoutToOpen: string | null = null;
        mutate((draft) => {
          const res = sendChatMessage(draft, threadId, text);
          if (res.ok) advanceTime(draft, 5);
          if (res.startHangoutPromiseId) hangoutToOpen = res.startHangoutPromiseId;
          return res.message;
        });
        if (hangoutToOpen) dispatch({ type: 'SET_HANGOUT', promiseId: hangoutToOpen });
      },
      ensureChat: async (npcId) => {
        const current = worldRef.current;
        if (!current) return null;
        const threadId = `dm:${npcId}`;
        if (!current.threads.find((t) => t.id === threadId)) {
          const draft = structuredClone(current);
          ensureDmThread(draft, npcId);
          worldRef.current = draft;
          dispatch({ type: 'SET_WORLD', world: draft });
          void autoSave(draft);
        }
        return threadId;
      },
      markThreadRead: (threadId) => {
        const current = worldRef.current;
        if (!current) return;
        const thread = current.threads.find((t) => t.id === threadId);
        if (!thread || thread.unread === 0) return;
        const draft = structuredClone(current);
        const target = draft.threads.find((t) => t.id === threadId);
        if (target) target.unread = 0;
        worldRef.current = draft;
        dispatch({ type: 'SET_WORLD', world: draft });
        void autoSave(draft);
      },
      callNpc: (npcId) => {
        mutate((draft) => {
          const res = callNpc(draft, npcId);
          if (res.ok) advanceTime(draft, 15);
          return res.message;
        });
      },
      sendGift: (npcId, tierId) => {
        mutate((draft) => {
          const res = sendGift(draft, npcId, tierId);
          if (res.ok) advanceTime(draft, 15);
          return res.message;
        });
      },
      meetNpc: (npcId) => {
        mutate((draft) => {
          const res = meetNpc(draft, npcId);
          if (res.ok) advanceTime(draft, 120);
          return res.message;
        });
      },
      reconcileNpc: (npcId) => {
        mutate((draft) => {
          const res = reconcileNpc(draft, npcId);
          if (res.ok) advanceTime(draft, 30);
          return res.message;
        });
      },
      confessNpc: (npcId) => {
        mutate((draft) => {
          const res = confessToNpc(draft, npcId);
          if (res.ok) advanceTime(draft, 30);
          return res.message;
        });
      },
      proposeNpc: (npcId) => {
        mutate((draft) => {
          const res = proposeMarriage(draft, npcId);
          if (res.ok) advanceTime(draft, 60);
          return res.message;
        });
      },
      planChild: () => {
        mutate((draft) => {
          const res = planChild(draft);
          if (res.ok) advanceTime(draft, 30);
          return res.message;
        });
      },
      respondPromise: (promiseId, accept) => {
        mutate((draft) => {
          const res = respondToPromise(draft, promiseId, accept);
          if (res.ok) advanceTime(draft, 5);
          return res.message;
        });
      },
      keepPromise: (promiseId) => {
        mutate((draft) => {
          const res = keepPromise(draft, promiseId);
          if (res.ok) advanceTime(draft, 120);
          return res.message;
        });
      },
      proposeMeetup: (npcId) => {
        mutate((draft) => {
          const res = proposeMeetup(draft, npcId);
          if (res.ok) advanceTime(draft, 5);
          return res.message;
        });
      },
      inviteHangout: (npcId, options) => {
        mutate((draft) => {
          const res = sendHangoutInvite(draft, npcId, options);
          if (res.ok) advanceTime(draft, 5);
          return res.message;
        });
      },
      contactPromise: (promiseId, contactAction) => {
        const current = worldRef.current;
        if (!current) return;
        const draft: World = structuredClone(current);
        const res = contactPromise(draft, promiseId, contactAction);
        if (!res.ok) {
          showToast(res.message, 'warn');
          return;
        }
        advanceTime(draft, 5);
        let opened = false;
        if (contactAction === 'arrived' && res.startHangout) {
          const hang = startHangout(draft, promiseId);
          if (hang.ok) opened = true;
        }
        draft.updatedAt = new Date().toISOString();
        worldRef.current = draft;
        dispatch({ type: 'SET_WORLD', world: draft });
        if (opened) dispatch({ type: 'SET_HANGOUT', promiseId });
        showToast(res.message);
        void autoSave(draft);
      },
      openHangout: (promiseId) => {
        const current = worldRef.current;
        if (!current) return;
        const draft: World = structuredClone(current);
        const res = startHangout(draft, promiseId);
        if (!res.ok) {
          showToast(res.message, 'warn');
          return;
        }
        advanceTime(draft, 20);
        draft.updatedAt = new Date().toISOString();
        worldRef.current = draft;
        dispatch({ type: 'SET_WORLD', world: draft });
        dispatch({ type: 'SET_HANGOUT', promiseId });
        showToast(res.message);
        void autoSave(draft);
      },
      chooseHangoutTopic: (promiseId, topicId) => {
        mutate((draft) => {
          const res = chooseHangoutTopic(draft, promiseId, topicId);
          if (res.ok) advanceTime(draft, 10);
          return res.message;
        });
      },
      sendHangoutText: (promiseId, text) => {
        mutate((draft) => {
          const res = sendHangoutText(draft, promiseId, text);
          if (res.ok) advanceTime(draft, 5);
          return res.message;
        });
      },
      doHangoutActivity: (promiseId, activityId) => {
        mutate((draft) => {
          const res = doHangoutActivity(draft, promiseId, activityId);
          if (res.ok) advanceTime(draft, res.minutes);
          return res.message;
        });
      },
      finishHangout: (promiseId) => {
        mutate((draft) => {
          const res = finishHangout(draft, promiseId);
          if (res.ok) advanceTime(draft, 15);
          return res.message;
        });
      },
      closeHangout: () => {
        dispatch({ type: 'SET_HANGOUT', promiseId: null });
        dispatch({ type: 'GO_HOME' });
      },
      createGroup: (participantIds, name) => {
        mutate((draft) => {
          const res = createGroupThread(draft, participantIds, name);
          return res.message;
        });
      },
      resolveEvent: (optionId) => {
        mutate((draft) => {
          const res = resolveLifeEvent(draft, optionId);
          if (res.ok) checkGoals(draft);
          return res.message;
        });
      },
      applyForJob: (jobId) => {
        mutate((draft) => {
          const res = applyForJob(draft, jobId);
          if (res.ok) advanceTime(draft, 60);
          return res.message;
        });
      },
      resignJob: () => {
        mutate((draft) => {
          const res = resignJob(draft);
          return res.message;
        });
      },
      takeCertification: (certId) => {
        mutate((draft) => {
          const res = takeCertification(draft, certId);
          if (res.ok) {
            const cert = CERTIFICATIONS.find((c) => c.id === certId);
            advanceTime(draft, cert ? cert.minutes : 60);
          }
          return res.message;
        });
      },
      deposit: (amount) => {
        mutate((draft) => {
          const res = depositToSavings(draft, amount);
          if (res.ok) advanceTime(draft, 20);
          return res.message;
        });
      },
      withdraw: (amount) => {
        mutate((draft) => {
          const res = withdrawFromSavings(draft, amount);
          if (res.ok) advanceTime(draft, 20);
          return res.message;
        });
      },
      takeLoan: (amount) => {
        mutate((draft) => {
          const res = takeLoan(draft, amount);
          if (res.ok) advanceTime(draft, 60);
          return res.message;
        });
      },
      repayLoan: (loanId, amount) => {
        mutate((draft) => {
          const res = repayLoan(draft, loanId, amount);
          if (res.ok) advanceTime(draft, 20);
          return res.message;
        });
      },
      buyCar: (modelId) => {
        mutate((draft) => {
          const res = buyCar(draft, modelId);
          if (res.ok) advanceTime(draft, 120);
          return res.message;
        });
      },
      buyHome: () => {
        mutate((draft) => {
          const res = buyHome(draft);
          if (res.ok) advanceTime(draft, 180);
          return res.message;
        });
      },
      rentHome: (regionId) => {
        mutate((draft) => {
          const res = rentHome(draft, regionId);
          if (res.ok) advanceTime(draft, 180);
          return res.message;
        });
      },
      moveBackHome: () => {
        mutate((draft) => {
          const res = moveBackHome(draft);
          if (res.ok) advanceTime(draft, 120);
          return res.message;
        });
      },
      travel: (toRegionId, mode) => {
        mutate((draft) => {
          const option = getTravelOptions(draft, toRegionId).find((item) => item.mode === mode);
          const res = travelTo(draft, toRegionId, mode);
          if (res.ok) advanceTime(draft, option ? option.minutes : 120);
          return res.message;
        });
      },
      addGoal: (goalId) => {
        mutate((draft) => {
          if (draft.player.goals.some((goal) => goal.id === goalId)) return '이미 목표로 정했습니다.';
          const goal = createGoal(goalId);
          if (!goal) return '목표를 찾을 수 없습니다.';
          draft.player.goals.push(goal);
          checkGoals(draft);
          return `꿈으로 정했습니다: ${goal.title}`;
        });
      },
      saveToSlot: async (slot) => {
        const current = worldRef.current;
        if (!current) return;
        try {
          await writeSlot(slot, current);
          const metas = await listSlotMetas();
          dispatch({ type: 'SET_SLOT_METAS', metas });
          dispatch({ type: 'SET_LAST_SAVED', at: new Date().toISOString() });
          const meta = makeMeta(slot, current);
          showToast(`${slot === 'auto' ? '자동 저장' : `수동 슬롯 ${slot}`}에 저장했습니다. (${meta.age}세 ${meta.playerName})`);
        } catch {
          showToast('저장에 실패했습니다.', 'warn');
        }
      },
      loadFromSlot: async (slot) => {
        const data = await readSlot(slot);
        if (!data) {
          showToast('불러올 데이터가 없습니다.', 'warn');
          return;
        }
        const ok = await confirm({
          title: '이 기록을 불러올까요?',
          message: `현재 진행 중인 인생은 자동 저장 슬롯의 내용으로 대체됩니다. 불러올 기록: ${data.world.player.name} · ${makeMeta(slot, data.world).age}세 · ${data.savedAt.slice(0, 10)} 저장`,
          confirmLabel: '불러오기',
          cancelLabel: '취소',
        });
        if (!ok) return;
        worldRef.current = data.world;
        dispatch({ type: 'SET_WORLD', world: data.world });
        dispatch({ type: 'SET_SHOW_NEW_LIFE', show: false });
        dispatch({ type: 'SET_HANGOUT', promiseId: null });
        dispatch({ type: 'GO_HOME' });
        showToast(`불러왔습니다: ${data.world.player.name} (${makeMeta(slot, data.world).age}세)`);
        await autoSave(data.world);
      },
      deleteSaveSlot: async (slot) => {
        if (slot === 'auto') return;
        const ok = await confirm({
          title: '이 슬롯을 삭제할까요?',
          message: `수동 슬롯 ${slot}의 저장 기록을 되돌릴 수 없이 삭제합니다.`,
          confirmLabel: '삭제',
          cancelLabel: '취소',
          danger: true,
        });
        if (!ok) return;
        await deleteSaveSlot(slot);
        const metas = await listSlotMetas();
        dispatch({ type: 'SET_SLOT_METAS', metas });
        showToast(`수동 슬롯 ${slot}을(를) 삭제했습니다.`);
      },
      showToast,
      clearToast,
      confirm,
      resolveConfirm,
    };
  }, [state.settings, mutate, applyWorld, autoSave, confirm, resolveConfirm, showToast, clearToast, refreshSlotMetas]);

  // 자동 시간 진행 — 1·3·10배속. 사건 대기·만남·새 인생 화면·엔딩·일시정지에서는 멈춘다.
  const autoPaused =
    !state.ready ||
    !state.world ||
    Boolean(state.world.ending) ||
    Boolean(state.world.pendingEvent) ||
    state.showNewLife ||
    Boolean(state.hangoutPromiseId) ||
    state.autoSpeed === 0;
  useEffect(() => {
    if (autoPaused) return;
    const minutes = autoTickMinutes(state.autoSpeed);
    if (minutes <= 0) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const current = worldRef.current;
      if (!current || current.ending || current.pendingEvent) return;
      let reminderTriggered = false;
      mutate((draft) => {
        const beforeReminders = draft.promises.filter((promise) => promise.preContactSent).length;
        advanceTime(draft, minutes);
        const afterReminders = draft.promises.filter((promise) => promise.preContactSent).length;
        if (afterReminders > beforeReminders) {
          reminderTriggered = true;
          return '📅 약속 시간이 다가와 시간이 잠시 멈췄어요! 약속을 확인해 보세요.';
        }
        return undefined;
      });
      if (reminderTriggered) dispatch({ type: 'SET_AUTO_SPEED', speed: 0 });
    }, AUTO_TICK_MS);
    return () => window.clearInterval(timer);
  }, [autoPaused, state.autoSpeed, mutate]);

  const value = useMemo<GameStateContextValue>(() => ({ state, actions, confirmRequest }), [state, actions, confirmRequest]);

  return <GameStateContext.Provider value={value}>{children}</GameStateContext.Provider>;
}
