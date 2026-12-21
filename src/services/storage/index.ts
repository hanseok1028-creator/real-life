import type { StorageAdapter } from '../../types/storage';
import { LocalStorageAdapter } from './LocalStorageAdapter';

export { LocalStorageAdapter } from './LocalStorageAdapter';

/**
 * 현재 앱이 사용하는 저장 어댑터.
 *
 * 추후 확장 방향:
 *   1) 9단계: `SupabaseAdapter implements StorageAdapter`를 추가하고
 *      아래 한 줄만 교체하면 된다. (화면·상태 코드는 StorageAdapter 인터페이스에만 의존)
 *   2) Capacitor 앱 전환: `@capacitor/preferences` 기반 어댑터를 같은 인터페이스로 구현해
 *      WebView 네이티브 저장소로 교체할 수 있다.
 */
export const storage: StorageAdapter = new LocalStorageAdapter();
