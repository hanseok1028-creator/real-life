import { useCallback, useEffect, useState } from 'react';

/** Chrome/Android의 beforeinstallprompt 이벤트 타입 (DOM lib에 아직 표준 포함되지 않음) */
export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export interface PwaInstallState {
  /** 이미 standalone(홈 화면 앱) 모드로 실행 중인지 */
  installed: boolean;
  /** 브라우저가 설치 프롬프트를 제공할 수 있는지 */
  canInstall: boolean;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const iosStandalone = nav.standalone === true;
  const displayModeStandalone =
    typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return iosStandalone || displayModeStandalone;
}

// 앱 시작 시점에 바로 리스너를 걸어 두어야 설정 화면을 열기 전에 도착한 이벤트도 놓치지 않는다.
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedFlag = false;
let listenersAttached = false;
const subscribers = new Set<() => void>();

function notify(): void {
  for (const listener of subscribers) listener();
}

function attachGlobalListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  installedFlag = detectStandalone();

  window.addEventListener('beforeinstallprompt', (event) => {
    // 브라우저 기본 미니배너 대신 설정 화면의 설치 버튼으로 직접 띄운다.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    installedFlag = true;
    deferredPrompt = null;
    notify();
  });

  if (typeof window.matchMedia === 'function') {
    const media = window.matchMedia('(display-mode: standalone)');
    const onChange = () => {
      installedFlag = detectStandalone();
      notify();
    };
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
    } else if (typeof media.addListener === 'function') {
      media.addListener(onChange);
    }
  }
}

attachGlobalListeners();

function getSnapshot(): PwaInstallState {
  return { installed: installedFlag, canInstall: deferredPrompt !== null };
}

/** 설정 화면의 "📲 홈 화면에 앱으로 설치" 카드에서 사용하는 훅 */
export function usePwaInstall() {
  const [state, setState] = useState<PwaInstallState>(getSnapshot);

  useEffect(() => {
    const sync = () => setState(getSnapshot());
    subscribers.add(sync);
    sync();
    return () => {
      subscribers.delete(sync);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    const promptEvent = deferredPrompt;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    deferredPrompt = null;
    notify();
    return choice.outcome;
  }, []);

  return { ...state, promptInstall };
}

/** 빌드된 서비스 워커 등록 (프로덕션 빌드에서만 호출) */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const register = () => {
    const swUrl = new URL('sw.js', document.baseURI).href;
    navigator.serviceWorker.register(swUrl).catch((error: unknown) => {
      console.warn('[REAL LIFE] Service Worker 등록 실패:', error);
    });
  };
  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
