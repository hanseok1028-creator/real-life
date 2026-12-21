import type { StorageAdapter, StorageInspection } from '../../types/storage';

const NAMESPACE = 'real-life';

/**
 * 브라우저 LocalStorage 기반 저장 어댑터.
 *
 * - 모든 키는 `real-life.` 네임스페이스가 붙는다 (다른 앱 데이터와 충돌 방지).
 * - 값은 JSON으로 직렬화해 저장한다.
 * - 인터페이스는 비동기(Promise)다. 나중에 SupabaseAdapter로 바꿔도 화면 코드는 그대로.
 */
export class LocalStorageAdapter implements StorageAdapter {
  readonly id = 'local-storage';
  readonly label = 'LocalStorage';

  private readonly namespace: string;

  constructor(namespace: string = NAMESPACE) {
    this.namespace = namespace;
  }

  private fullKey(key: string): string {
    return `${this.namespace}.${key}`;
  }

  private getStorage(): Storage | null {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return null;
      }
      // 사설 모드 등에서 접근 자체가 막힌 경우를 대비한 확인용 접근
      const storage = window.localStorage;
      const probe = `${this.namespace}.__probe__`;
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      return storage;
    } catch {
      return null;
    }
  }

  isAvailable(): boolean {
    return this.getStorage() !== null;
  }

  async get<T>(key: string): Promise<T | null> {
    const storage = this.getStorage();
    if (!storage) return null;
    const raw = storage.getItem(this.fullKey(key));
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      // 손상된 값은 없는 것으로 취급한다
      return null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    const storage = this.getStorage();
    if (!storage) {
      throw new Error('LocalStorage를 사용할 수 없습니다.');
    }
    storage.setItem(this.fullKey(key), JSON.stringify(value));
  }

  async remove(key: string): Promise<void> {
    const storage = this.getStorage();
    if (!storage) return;
    storage.removeItem(this.fullKey(key));
  }

  async inspect(): Promise<StorageInspection> {
    const checkedAt = new Date().toISOString();
    const storage = this.getStorage();
    if (!storage) {
      return {
        available: false,
        adapterId: this.id,
        adapterLabel: this.label,
        keys: [],
        totalBytes: 0,
        checkedAt,
        error: '이 브라우저 환경에서는 LocalStorage에 접근할 수 없습니다.',
      };
    }

    const prefix = `${this.namespace}.`;
    const keys: string[] = [];
    let totalBytes = 0;

    try {
      for (let i = 0; i < storage.length; i += 1) {
        const full = storage.key(i);
        if (!full || !full.startsWith(prefix)) continue;
        const shortKey = full.slice(prefix.length);
        if (shortKey === '__probe__') continue;
        const value = storage.getItem(full) ?? '';
        keys.push(shortKey);
        // UTF-16 기준 바이트 수 계산 (키 + 값)
        totalBytes += (full.length + value.length) * 2;
      }
      keys.sort();
      return {
        available: true,
        adapterId: this.id,
        adapterLabel: this.label,
        keys,
        totalBytes,
        checkedAt,
      };
    } catch (error) {
      return {
        available: false,
        adapterId: this.id,
        adapterLabel: this.label,
        keys: [],
        totalBytes: 0,
        checkedAt,
        error: error instanceof Error ? error.message : '저장소를 읽는 중 알 수 없는 오류가 발생했습니다.',
      };
    }
  }
}
