import { addDays } from "./date";
import type { FortuneCard } from "./types";

/** FNV-1a 32비트 해시 (UTF-16 코드 단위) */
export function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** 날짜만으로 정해지는 기본 인덱스 (0 ~ count-1) */
export function classCardHashIndex(count: number, date: string): number {
  if (!Number.isInteger(count) || count <= 0) throw new RangeError("카드가 한 장 이상 필요합니다.");
  return fnv1a32(date) % count;
}

/**
 * 날짜 문자열로 결정되는 우리 반 카드.
 * 모든 기기에서 같은 날 같은 카드가 나오며, 어제와 같은 카드가 연속되지 않도록 한 칸 옮긴다.
 * 네트워크·저장 상태를 보지 않는 순수 함수다.
 */
export function classCardForDate(cards: readonly FortuneCard[], date: string): FortuneCard {
  if (cards.length === 0) throw new RangeError("카드가 한 장 이상 필요합니다.");
  const count = cards.length;
  const todayIndex = fnv1a32(date) % count;
  const yesterdayIndex = fnv1a32(addDays(date, -1)) % count;
  const index = todayIndex === yesterdayIndex ? (todayIndex + 1) % count : todayIndex;
  return cards[index];
}
