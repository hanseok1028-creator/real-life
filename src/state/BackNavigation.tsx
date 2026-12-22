import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useGameState } from './useGameState';

/**
 * 휴대폰 뒤로가기 버튼 처리.
 * - 열려 있는 모달·시트·오버레이·서브뷰(가장 최근에 연 것 하나) → 닫기
 * - 서브 탭에 있으면 → 이전 탭(또는 홈)으로
 * - 홈에서 한 번 더 → "뒤로가기를 한 번 더 누르면 종료됩니다" 토스트, 2초 안에 또 누르면 종료
 *
 * Android Capacitor APK: MainActivity의 OnBackPressedCallback이 window.__REAL_LIFE_HANDLE_BACK__()를 호출하고,
 * 종료할 때는 window.RealLifeNative.exitApp()을 부른다.
 * PWA/브라우저: history 센티널(pushState/popstate)로 하드웨어/브라우저 뒤로가기를 가로챈다.
 */

const EXIT_WINDOW_MS = 2000;
export const EXIT_TOAST_TEXT = '뒤로가기를 한 번 더 누르면 종료됩니다';

interface BackLayer {
  id: number;
  close: () => void;
}

interface BackLayerContextValue {
  pushLayer: (close: () => void) => () => void;
}

const BackLayerContext = createContext<BackLayerContextValue | null>(null);
const ExitToastContext = createContext<{ key: number } | null>(null);

/** 화면에 열려 있는 모달·시트·서브뷰를 뒤로가기 스택에 등록한다 (열린 순서대로 가장 위) */
export function useBackLayer(active: boolean, onClose: () => void): void {
  const ctx = useContext(BackLayerContext);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!active || !ctx) return;
    return ctx.pushLayer(() => closeRef.current());
  }, [active, ctx]);
}

interface RealLifeNativeBridge {
  exitApp?: () => void;
}

function getNativeBridge(): RealLifeNativeBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { RealLifeNative?: RealLifeNativeBridge }).RealLifeNative;
}

export function BackNavigationProvider({ children }: { children: ReactNode }) {
  const { state, actions } = useGameState();
  const stateRef = useRef(state);
  stateRef.current = state;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const layersRef = useRef<BackLayer[]>([]);
  const layerSeqRef = useRef(0);
  const exitingRef = useRef(false);
  const exitArmedAtRef = useRef(0);
  const exitToastTimer = useRef<number | null>(null);
  const [exitToastKey, setExitToastKey] = useState(0);

  const pushLayer = useCallback((close: () => void) => {
    layerSeqRef.current += 1;
    const layer: BackLayer = { id: layerSeqRef.current, close };
    layersRef.current = [...layersRef.current, layer];
    return () => {
      layersRef.current = layersRef.current.filter((item) => item.id !== layer.id);
    };
  }, []);

  const disarmExit = useCallback(() => {
    exitArmedAtRef.current = 0;
    if (exitToastTimer.current !== null) {
      window.clearTimeout(exitToastTimer.current);
      exitToastTimer.current = null;
    }
    setExitToastKey(0);
  }, []);

  const showExitToast = useCallback(() => {
    if (exitToastTimer.current !== null) window.clearTimeout(exitToastTimer.current);
    setExitToastKey(Date.now());
    exitToastTimer.current = window.setTimeout(() => {
      exitToastTimer.current = null;
      exitArmedAtRef.current = 0;
      setExitToastKey(0);
    }, EXIT_WINDOW_MS);
  }, []);

  const triggerExit = useCallback(() => {
    exitingRef.current = true;
    const native = getNativeBridge();
    if (native?.exitApp) {
      native.exitApp();
      return;
    }
    // 일반 브라우저·PWA: 창 닫기를 시도하고, 막히면 이전 페이지로 돌아가 앱을 벗어난다
    try {
      window.close();
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      try {
        window.history.back();
      } catch {
        // ignore
      }
    }, 60);
  }, []);

  const handleBack = useCallback(() => {
    const layers = layersRef.current;
    if (layers.length > 0) {
      const top = layers[layers.length - 1];
      disarmExit();
      top.close();
      return;
    }
    const s = stateRef.current;
    if (s.showNewLife && s.world) {
      disarmExit();
      actionsRef.current.cancelNewLife();
      return;
    }
    if (s.activeTab !== null) {
      disarmExit();
      actionsRef.current.backFromTab();
      return;
    }
    // 홈(또는 첫 화면)에서 열린 창도 없을 때: 한 번 더 누르면 종료
    const now = Date.now();
    if (exitArmedAtRef.current > 0 && now - exitArmedAtRef.current <= EXIT_WINDOW_MS) {
      disarmExit();
      triggerExit();
      return;
    }
    exitArmedAtRef.current = now;
    showExitToast();
  }, [disarmExit, showExitToast, triggerExit]);

  const handleBackRef = useRef(handleBack);
  handleBackRef.current = handleBack;

  useEffect(() => {
    const w = window as unknown as { __REAL_LIFE_HANDLE_BACK__?: () => boolean };
    w.__REAL_LIFE_HANDLE_BACK__ = () => {
      handleBackRef.current();
      return true;
    };

    // PWA·브라우저: 뒤로가기가 앱 밖으로 나가지 않도록 기록 센티널을 하나 끼워 둔다
    const SENTINEL_KEY = '__realLifeBackTrap';
    const armTrap = () => {
      try {
        const current = window.history.state as Record<string, unknown> | null;
        if (!current || current[SENTINEL_KEY] !== true) {
          window.history.pushState({ ...(current ?? {}), [SENTINEL_KEY]: true }, '');
        }
      } catch {
        // ignore
      }
    };
    armTrap();
    const onPopState = () => {
      handleBackRef.current();
      if (!exitingRef.current) armTrap();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      delete w.__REAL_LIFE_HANDLE_BACK__;
    };
  }, []);

  const layerValue = useMemo<BackLayerContextValue>(() => ({ pushLayer }), [pushLayer]);
  const toastValue = useMemo(() => (exitToastKey > 0 ? { key: exitToastKey } : null), [exitToastKey]);

  return (
    <BackLayerContext.Provider value={layerValue}>
      <ExitToastContext.Provider value={toastValue}>{children}</ExitToastContext.Provider>
    </BackLayerContext.Provider>
  );
}

/** 홈에서 뒤로가기를 처음 눌렀을 때 뜨는 종료 안내 토스트 (2초 뒤 사라짐) */
export function ExitToast() {
  const toast = useContext(ExitToastContext);
  if (!toast) return null;
  return (
    <div className="exit-toast" role="status" aria-live="assertive" data-exit-toast key={toast.key}>
      <span className="exit-toast__badge" aria-hidden="true">
        👋
      </span>
      <span className="exit-toast__text">{EXIT_TOAST_TEXT}</span>
    </div>
  );
}
