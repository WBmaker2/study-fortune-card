import type { CardPack, Category, FortuneCard } from "./types";

/** 만난 카드 ID를 중복 없이, 처음 만난 순서로 추가한다. */
export function addToCollection(collection: readonly string[], cardId: string): string[] {
  return collection.includes(cardId) ? [...collection] : [...collection, cardId];
}

/** 카드팩에 없는 ID·중복을 정리한다. */
export function sanitizeCollection(raw: unknown, validIds: ReadonlySet<string>): string[] {
  if (!Array.isArray(raw)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const id of raw) {
    if (typeof id !== "string" || !validIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

/** 도감에 실제로 담긴(카드팩에 존재하는) 카드 수 */
export function collectionCount(collection: readonly string[], cards: readonly FortuneCard[]): number {
  const valid = new Set(cards.map((card) => card.id));
  let count = 0;
  for (const id of new Set(collection)) {
    if (valid.has(id)) count += 1;
  }
  return count;
}

export type CollectionFilter = Category | "all";

/** 분류별로 만난 카드 수 (도감 그리드/필터 표시용) */
export function countByCategory(
  collection: readonly string[],
  pack: CardPack,
): Record<Category, number> {
  const owned = new Set(collection);
  const counts: Record<Category, number> = { start: 0, focus: 0, rest: 0, connect: 0 };
  for (const card of pack.cards) {
    if (owned.has(card.id)) counts[card.category] += 1;
  }
  return counts;
}

/** 필터에 맞는 카드를 카드팩 순서대로 돌려준다. */
export function filterCards(
  cards: readonly FortuneCard[],
  filter: CollectionFilter,
): FortuneCard[] {
  if (filter === "all") return [...cards];
  return cards.filter((card) => card.category === filter);
}

export function categoryTotals(pack: CardPack): Record<Category, number> {
  const totals: Record<Category, number> = { start: 0, focus: 0, rest: 0, connect: 0 };
  for (const card of pack.cards) totals[card.category] += 1;
  return totals;
}
