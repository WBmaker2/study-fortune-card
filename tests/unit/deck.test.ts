import { describe, expect, it } from "vitest";
import cardsJson from "../../src/data/cards.json";
import {
  addDays,
  daysBetween,
  formatFolioDate,
  formatKoreanDate,
  formatLocalDate,
  isValidDateString,
} from "../../src/domain/date";
import {
  drawForDate,
  newDeck,
  pruneDraws,
  sanitizeDeck,
  sanitizeDraws,
  secureRandomInt,
  shuffleIds,
} from "../../src/domain/deck";
import type { Rng } from "../../src/domain/deck";
import type { CardPack } from "../../src/domain/types";

const pack = cardsJson as unknown as CardPack;
const cards = pack.cards;
const ids = cards.map((card) => card.id);

function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return (max: number) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state % max;
  };
}

describe("날짜 도우미", () => {
  it("월·연 경계를 넘어 날짜를 더한다", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDays("2026-12-25", 0)).toBe("2026-12-25");
    expect(daysBetween("2026-12-25", "2027-01-01")).toBe(7);
    expect(daysBetween("2027-01-01", "2026-12-25")).toBe(-7);
  });

  it("날짜 문자열의 유효성을 검사한다", () => {
    expect(isValidDateString("2026-12-25")).toBe(true);
    expect(isValidDateString("2026-02-30")).toBe(false);
    expect(isValidDateString("2026-13-01")).toBe(false);
    expect(isValidDateString("20261225")).toBe(false);
    expect(isValidDateString(20261225)).toBe(false);
  });

  it("로컬 날짜와 한국어 표시를 만든다", () => {
    expect(formatLocalDate(new Date(2026, 11, 25, 9, 30))).toBe("2026-12-25");
    expect(formatLocalDate(new Date(2026, 0, 1, 0, 5))).toBe("2026-01-01");
    expect(formatKoreanDate("2026-12-25")).toBe("2026년 12월 25일 금요일");
    expect(formatFolioDate("2026-12-25")).toBe("2026.12.25 FRI");
  });
});

describe("secureRandomInt", () => {
  it("항상 0 이상 max 미만을 돌려준다", () => {
    for (const max of [1, 2, 7, 48, 365]) {
      for (let i = 0; i < 200; i += 1) {
        const value = secureRandomInt(max);
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(max);
      }
    }
    expect(secureRandomInt(1)).toBe(0);
  });

  it("잘못된 max를 거부한다", () => {
    expect(() => secureRandomInt(0)).toThrow(RangeError);
    expect(() => secureRandomInt(-3)).toThrow(RangeError);
    expect(() => secureRandomInt(1.5)).toThrow(RangeError);
  });

  it("거부 샘플링으로 편향 없이 뽑는다 (결정적 가짜 난수)", () => {
    const values = [0xffffffff, 47, 96];
    let index = 0;
    const fakeCrypto = {
      getRandomValues(buffer: Uint32Array) {
        buffer[0] = values[index++ % values.length];
        return buffer;
      },
    } as unknown as Crypto;
    // 48*floor(2^32/48) = 48*89478485 = 4294967280. 0xffffffff(4294967295)은 거부되고
    // 47, 96은 채택된다.
    expect(secureRandomInt(48, fakeCrypto)).toBe(47);
    expect(secureRandomInt(48, fakeCrypto)).toBe(0);
    expect(index).toBe(3);
  });
});

describe("shuffleIds", () => {
  it("48개 ID를 중복 없이 모두 한 번씩 담는다", () => {
    const shuffled = shuffleIds(ids, seededRng(42));
    expect(shuffled).toHaveLength(48);
    expect(new Set(shuffled).size).toBe(48);
    expect([...shuffled].sort()).toEqual([...ids].sort());
  });

  it("같은 rng면 같은 순서, 다른 rng면 다른 순서를 만든다", () => {
    const first = shuffleIds(ids, seededRng(7));
    const second = shuffleIds(ids, seededRng(7));
    const third = shuffleIds(ids, seededRng(8));
    expect(first).toEqual(second);
    expect(first).not.toEqual(third);
  });

  it("원본 배열을 바꾸지 않는다", () => {
    const original = [...ids];
    const shuffled = shuffleIds(original, seededRng(1));
    expect(original).toEqual(ids);
    expect(shuffled).not.toBe(original);
  });
});

describe("newDeck / sanitizeDeck", () => {
  it("1바퀴째, 48장 순서, nextIndex 0으로 시작한다", () => {
    const deck = newDeck(cards, seededRng(3));
    expect(deck.cycle).toBe(1);
    expect(deck.nextIndex).toBe(0);
    expect(deck.order).toHaveLength(48);
    expect(new Set(deck.order).size).toBe(48);
  });

  it("저장된 덱 상태를 검증한다", () => {
    const deck = newDeck(cards, seededRng(3));
    expect(sanitizeDeck(deck, cards)).toEqual(deck);
    expect(sanitizeDeck({ ...deck, nextIndex: 49 }, cards)).toBeNull();
    expect(sanitizeDeck({ ...deck, cycle: 0 }, cards)).toBeNull();
    expect(sanitizeDeck({ ...deck, order: deck.order.slice(1) }, cards)).toBeNull();
    expect(sanitizeDeck({ ...deck, order: [...deck.order.slice(0, 47), "start-99"] }, cards)).toBeNull();
    expect(sanitizeDeck({ ...deck, order: [...deck.order.slice(0, 47), deck.order[0]] }, cards)).toBeNull();
    expect(sanitizeDeck("broken", cards)).toBeNull();
    expect(sanitizeDeck(null, cards)).toBeNull();
  });
});

describe("drawForDate — 하루 한 장과 48장 순환", () => {
  it("첫 뽑기는 섞인 순서의 첫 카드이고 덱을 한 칸 소비한다", () => {
    const deck = newDeck(cards, seededRng(11));
    const before = structuredClone({ deck, draws: {}, collection: [] });
    const result = drawForDate({ deck, draws: {}, collection: [] }, cards, "2026-12-25", seededRng(99));
    expect(result.card.id).toBe(deck.order[0]);
    expect(result.deck.nextIndex).toBe(1);
    expect(result.deck.cycle).toBe(1);
    expect(result.draws).toEqual({ "2026-12-25": deck.order[0] });
    expect(result.collection).toEqual([deck.order[0]]);
    expect(result.alreadyDrawn).toBe(false);
    // 입력 상태 불변
    expect({ deck, draws: {}, collection: [] }).toEqual(before);
  });

  it("같은 날 다시 부르면 같은 카드를 덱 소비 없이 돌려준다", () => {
    const deck = newDeck(cards, seededRng(11));
    const first = drawForDate({ deck, draws: {}, collection: [] }, cards, "2026-12-25", seededRng(1));
    const second = drawForDate(
      { deck: first.deck, draws: first.draws, collection: first.collection },
      cards,
      "2026-12-25",
      seededRng(2),
    );
    expect(second.card.id).toBe(first.card.id);
    expect(second.alreadyDrawn).toBe(true);
    expect(second.deck).toEqual(first.deck);
    expect(second.draws).toEqual(first.draws);
    expect(second.collection).toEqual(first.collection);
  });

  it("날짜가 바뀌면 다음 카드를 뽑고, 48일 동안 중복이 없다", () => {
    let deck = newDeck(cards, seededRng(21));
    let draws: Record<string, string> = {};
    let collection: string[] = [];
    const seen: string[] = [];
    let date = "2027-01-01";
    for (let day = 0; day < 48; day += 1) {
      const result = drawForDate({ deck, draws, collection }, cards, date, seededRng(5));
      expect(result.alreadyDrawn).toBe(false);
      expect(result.deck.cycle).toBe(1);
      expect(result.deck.nextIndex).toBe(day + 1);
      seen.push(result.card.id);
      deck = result.deck;
      draws = result.draws;
      collection = result.collection;
      date = addDays(date, 1);
    }
    expect(seen).toHaveLength(48);
    expect(new Set(seen).size).toBe(48);
    expect([...seen].sort()).toEqual([...ids].sort());
    expect(collection).toHaveLength(48);
    expect(Object.keys(draws)).toHaveLength(48);
  });

  it("49일째에 덱을 새로 섞고 cycle을 2로 올린다", () => {
    const originalOrder = newDeck(cards, seededRng(31)).order;
    let deck = { cycle: 1, order: originalOrder, nextIndex: 0 };
    let draws: Record<string, string> = {};
    let collection: string[] = [];
    let date = "2027-01-01";
    for (let day = 0; day < 48; day += 1) {
      const result = drawForDate({ deck, draws, collection }, cards, date, seededRng(77));
      deck = result.deck;
      draws = result.draws;
      collection = result.collection;
      date = addDays(date, 1);
    }
    expect(deck.cycle).toBe(1);
    expect(deck.nextIndex).toBe(48);

    const day49 = drawForDate({ deck, draws, collection }, cards, date, seededRng(77));
    expect(day49.deck.cycle).toBe(2);
    expect(day49.deck.nextIndex).toBe(1);
    expect(day49.deck.order).not.toEqual(originalOrder);
    expect(new Set(day49.deck.order).size).toBe(48);
    expect(day49.card.id).toBe(day49.deck.order[0]);
    expect(day49.alreadyDrawn).toBe(false);
    expect(Object.keys(day49.draws)).toHaveLength(49);
  });

  it("365일이 지난 뽑기 기록은 정리한다", () => {
    let deck = newDeck(cards, seededRng(41));
    let draws: Record<string, string> = {};
    let collection: string[] = [];
    const start = "2027-01-01";
    for (let day = 0; day < 366; day += 1) {
      const result = drawForDate({ deck, draws, collection }, cards, addDays(start, day), seededRng(3));
      deck = result.deck;
      draws = result.draws;
      collection = result.collection;
    }
    expect(Object.keys(draws)).toHaveLength(365);
    expect(draws[start]).toBeUndefined();
    expect(draws[addDays(start, 1)]).toBeDefined();
    expect(draws[addDays(start, 365)]).toBeDefined();
    expect(collection).toHaveLength(48);

    const pruned = pruneDraws({ "2026-12-25": "start-01", "2026-12-26": "start-02" }, "2026-12-26", 1);
    expect(pruned).toEqual({ "2026-12-26": "start-02" });
    expect(pruneDraws({ "bad-date": "start-01" }, "2026-12-26")).toEqual({});
  });

  it("콘텐츠팩에서 사라진 카드 ID 기록은 무시하고 새로 뽑으며 도감에서도 제거한다", () => {
    const deck = newDeck(cards, seededRng(13));
    const draws = { "2026-12-25": "start-99" };
    const collection = ["start-99", "start-01", "start-01"];
    const result = drawForDate({ deck, draws, collection }, cards, "2026-12-25", seededRng(1));
    expect(result.alreadyDrawn).toBe(false);
    expect(result.card.id).toBe(deck.order[0]);
    expect(result.draws["2026-12-25"]).toBe(deck.order[0]);
    expect(result.collection).not.toContain("start-99");
    expect(result.collection[0]).toBe("start-01");
    expect(new Set(result.collection).size).toBe(result.collection.length);
  });

  it("저장된 기록이 깨져 있어도(잘못된 nextIndex) 새 덱으로 복구한다", () => {
    const broken = { cycle: 3, order: ["start-01"], nextIndex: 99 };
    const result = drawForDate({ deck: broken, draws: {}, collection: [] }, cards, "2026-12-25", seededRng(4));
    expect(result.deck.cycle).toBe(3);
    expect(result.deck.order).toHaveLength(48);
    expect(result.deck.nextIndex).toBe(1);
    expect(cards.map((c) => c.id)).toContain(result.card.id);
  });

  it("sanitizeDraws는 형식 오류·모르는 ID·오래된 기록을 걸러 낸다", () => {
    const valid = new Set(ids);
    const cleaned = sanitizeDraws(
      {
        "2026-12-25": "start-01",
        "2026-12-24": "start-99",
        "not-a-date": "start-02",
        "2025-01-01": "start-03",
      },
      valid,
      "2026-12-25",
    );
    expect(cleaned).toEqual({ "2026-12-25": "start-01" });
    expect(sanitizeDraws(["nope"], valid, "2026-12-25")).toEqual({});
  });
});
