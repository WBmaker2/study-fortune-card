import { isValidDateString, daysBetween } from "./date";
import type { DeckState, DrawMap, FortuneCard } from "./types";

export type Rng = (max: number) => number;

export const MAX_DRAW_DAYS = 365;
export const MAX_INTENTION_DAYS = 60;

/**
 * 0 이상 max 미만의 정수를 암호학적 난수로 뽑는다.
 * 거부 샘플링으로 나머지 연산 편향을 줄인다.
 */
export function secureRandomInt(max: number, cryptoObj: Crypto = globalThis.crypto): number {
  if (!Number.isInteger(max) || max <= 0 || max > 0x1_0000_0000) {
    throw new RangeError(`secureRandomInt: max는 1~2^32 사이의 정수여야 합니다 (받은 값: ${max})`);
  }
  if (max === 1) return 0;
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    cryptoObj.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % max;
  }
}

/** 원본 배열을 바꾸지 않고 피셔-예이츠 방식으로 섞은 새 배열을 돌려준다. */
export function shuffleIds(ids: readonly string[], rng: Rng): string[] {
  const shuffled = [...ids];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng(i + 1));
    const safeJ = Math.min(i, Math.max(0, Number.isFinite(j) ? j : 0));
    [shuffled[i], shuffled[safeJ]] = [shuffled[safeJ], shuffled[i]];
  }
  return shuffled;
}

/** 48장을 새로 섞은 1바퀴째 덱을 만든다. */
export function newDeck(cards: readonly FortuneCard[], rng: Rng = secureRandomInt): DeckState {
  return {
    cycle: 1,
    order: shuffleIds(cards.map((card) => card.id), rng),
    nextIndex: 0,
  };
}

/** 저장된 덱 상태가 현재 카드팩과 맞는지 검사한다. 잘못되었으면 null. */
export function sanitizeDeck(raw: unknown, cards: readonly FortuneCard[]): DeckState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;
  const { cycle, order, nextIndex } = candidate;
  if (typeof cycle !== "number" || !Number.isInteger(cycle) || cycle < 1) return null;
  if (!Array.isArray(order) || order.length !== cards.length) return null;
  const known = new Set(cards.map((card) => card.id));
  const seen = new Set<string>();
  for (const id of order) {
    if (typeof id !== "string" || !known.has(id) || seen.has(id)) return null;
    seen.add(id);
  }
  if (
    typeof nextIndex !== "number" ||
    !Number.isInteger(nextIndex) ||
    nextIndex < 0 ||
    nextIndex > order.length
  ) {
    return null;
  }
  return { cycle, order: [...order], nextIndex };
}

/** 오늘을 기준으로 365일이 지난 뽑기 기록을 정리한다. */
export function pruneDraws(draws: DrawMap, today: string, maxAgeDays: number = MAX_DRAW_DAYS): DrawMap {
  const next: DrawMap = {};
  for (const [date, cardId] of Object.entries(draws)) {
    if (!isValidDateString(date)) continue;
    if (daysBetween(date, today) >= maxAgeDays) continue;
    next[date] = cardId;
  }
  return next;
}

/** 저장된 뽑기 기록에서 형식이 잘못되었거나 카드팩에 없는 ID를 걸러 낸다. */
export function sanitizeDraws(
  raw: unknown,
  validIds: ReadonlySet<string>,
  today: string,
): DrawMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const cleaned: DrawMap = {};
  for (const [date, cardId] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidDateString(date)) continue;
    if (typeof cardId !== "string" || !validIds.has(cardId)) continue;
    cleaned[date] = cardId;
  }
  return pruneDraws(cleaned, today);
}

export interface DrawState {
  deck: DeckState | null;
  draws: DrawMap;
  collection: readonly string[];
}

export interface DrawResult {
  deck: DeckState;
  draws: DrawMap;
  collection: string[];
  card: FortuneCard;
  /** 같은 날 이미 뽑은 카드를 그대로 돌려주었는지 */
  alreadyDrawn: boolean;
}

/**
 * 날짜에 해당하는 오늘의 카드를 뽑는다.
 * - 같은 날짜 기록이 있고 카드가 존재하면 덱을 소비하지 않고 그 카드를 돌려준다.
 * - 기록이 없거나 카드가 사라졌으면 덱의 nextIndex 카드를 뽑고 다음 날을 준비한다.
 * - 48장을 다 쓰면 새로 섞어 cycle을 1 올린다.
 */
export function drawForDate(
  state: DrawState,
  cards: readonly FortuneCard[],
  date: string,
  rng: Rng = secureRandomInt,
): DrawResult {
  const cardMap = new Map(cards.map((card) => [card.id, card] as const));
  const draws = pruneDraws(state.draws, date, MAX_DRAW_DAYS);
  const collection = [...new Set(state.collection.filter((id) => cardMap.has(id)))];

  const storedId = draws[date];
  const storedCard = storedId ? cardMap.get(storedId) : undefined;
  if (storedCard) {
    if (!collection.includes(storedCard.id)) collection.push(storedCard.id);
    const deck = state.deck ?? newDeck(cards, rng);
    return { deck, draws, collection, card: storedCard, alreadyDrawn: true };
  }
  if (storedId) delete draws[date];

  let deck = state.deck;
  const orderIsValid =
    deck !== null &&
    deck.order.length === cards.length &&
    new Set(deck.order).size === cards.length &&
    deck.order.every((id) => cardMap.has(id));

  if (!orderIsValid) {
    const cycle = deck && Number.isInteger(deck.cycle) && deck.cycle >= 1 ? deck.cycle : 1;
    deck = { ...newDeck(cards, rng), cycle };
  }
  if (!deck) deck = newDeck(cards, rng);

  if (deck.nextIndex >= deck.order.length) {
    const nextCycle = Math.max(1, deck.cycle) + 1;
    deck = { ...newDeck(cards, rng), cycle: nextCycle };
  }

  const pickedId = deck.order[deck.nextIndex];
  const pickedCard = cardMap.get(pickedId);
  if (!pickedCard) {
    // orderIsValid 검사를 통과했다면 도달하지 않는 방어 분기
    throw new Error(`카드팩에서 카드 "${pickedId}"를 찾지 못했습니다.`);
  }

  draws[date] = pickedId;
  if (!collection.includes(pickedId)) collection.push(pickedId);

  return {
    deck: { ...deck, nextIndex: deck.nextIndex + 1 },
    draws,
    collection,
    card: pickedCard,
    alreadyDrawn: false,
  };
}
