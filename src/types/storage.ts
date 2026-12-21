/**
 * 저장소 추상화 타입
 *
 * 현재는 LocalStorageAdapter만 구현되어 있다.
 * 추후 서버 연동 단계에서 이 인터페이스를 그대로 구현한
 * SupabaseAdapter / CapacitorPreferencesAdapter를 끼워 넣으면
 * 화면·상태 코드는 바꾸지 않고 저장소만 교체할 수 있다.
 */

/** 저장소 어댑터 인터페이스 */
export interface StorageAdapter {
  /** 어댑터 식별자 (예: 'local-storage', 'supabase') */
  readonly id: string;
  /** 화면에 보여 줄 어댑터 이름 */
  readonly label: string;
  /** 현재 환경에서 이 저장소를 쓸 수 있는지 */
  isAvailable(): boolean;
  /** 키에 저장된 값을 읽는다. 없으면 null */
  get<T>(key: string): Promise<T | null>;
  /** 키에 값을 저장한다 */
  set<T>(key: string, value: T): Promise<void>;
  /** 키를 삭제한다 */
  remove(key: string): Promise<void>;
  /** 저장 상태 점검 결과 (설정 화면의 '저장 상태 확인'에 사용) */
  inspect(): Promise<StorageInspection>;
}

/** 저장 상태 점검 결과 */
export interface StorageInspection {
  available: boolean;
  adapterId: string;
  adapterLabel: string;
  /** 이 앱이 사용 중인 저장 키 목록 */
  keys: string[];
  /** 대략적인 저장 용량 (바이트) */
  totalBytes: number;
  /** 마지막 점검 시각 (ISO 문자열) */
  checkedAt: string;
  /** 문제가 있을 때의 사유 */
  error?: string;
}
