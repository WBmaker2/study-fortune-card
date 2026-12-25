export const STORAGE_PREFIX = "study-fortune:v1:";

export const STORAGE_KEYS = {
  deck: `${STORAGE_PREFIX}deck`,
  draws: `${STORAGE_PREFIX}draws`,
  collection: `${STORAGE_PREFIX}collection`,
  intentions: `${STORAGE_PREFIX}intentions`,
  classCounts: `${STORAGE_PREFIX}classCounts`,
  settings: `${STORAGE_PREFIX}settings`,
  /** 활성 팩·다른 팩 기록·마지막 뽑기(하루 한 장 잠금) */
  packs: `${STORAGE_PREFIX}packs`,
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    // 사생활 보호 모드 등 localStorage 접근이 막힌 환경
  }
  return null;
}

/** JSON.parse 실패(null·깨진 값)는 undefined로 돌려준다. */
export function readJson(storage: StorageLike | null, key: string): unknown {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(key);
    if (raw === null) return undefined;
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** 저장 성공 여부를 돌려준다. 용량 초과·차단 시 예외를 던지지 않는다. */
export function writeJson(storage: StorageLike | null, key: string, value: unknown): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(storage: StorageLike | null, key: string): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** 단위 테스트용 메모리 저장소 */
export class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  /** true면 setItem이 용량 초과 예외를 던진다. */
  failWrites = false;

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError");
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  keys(): string[] {
    return [...this.map.keys()];
  }
}
