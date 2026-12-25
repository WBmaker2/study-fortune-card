import { describe, expect, it } from "vitest";
import cardsJson from "../../src/data/cards.json";
import {
  addToCollection,
  categoryTotals,
  collectionCount,
  countByCategory,
  filterCards,
  sanitizeCollection,
} from "../../src/domain/collection";
import {
  normalizeClassCounts,
  sanitizeClassCounts,
  stepClassCounts,
} from "../../src/domain/class-counts";
import type { CardPack } from "../../src/domain/types";

const pack = cardsJson as unknown as CardPack;
const allIds = pack.cards.map((card) => card.id);
const validIds = new Set(allIds);

describe("도감", () => {
  it("만난 카드를 중복 없이 추가하고 원본을 바꾸지 않는다", () => {
    const original: string[] = [];
    const once = addToCollection(original, "start-01");
    const twice = addToCollection(once, "start-01");
    const thrice = addToCollection(twice, "focus-01");
    expect(original).toEqual([]);
    expect(once).toEqual(["start-01"]);
    expect(twice).toEqual(["start-01"]);
    expect(thrice).toEqual(["start-01", "focus-01"]);
    expect(twice).not.toBe(once);
  });

  it("모르는 ID와 중복을 정리한다", () => {
    expect(
      sanitizeCollection(["start-01", "start-99", "start-01", 42, null, "focus-02"], validIds),
    ).toEqual(["start-01", "focus-02"]);
    expect(sanitizeCollection("nope", validIds)).toEqual([]);
    expect(sanitizeCollection({ 0: "start-01" }, validIds)).toEqual([]);
  });

  it("48장을 다 모으면 48을 센다", () => {
    expect(collectionCount([], pack.cards)).toBe(0);
    expect(collectionCount(allIds, pack.cards)).toBe(48);
    expect(collectionCount([...allIds, "start-01", "start-99"], pack.cards)).toBe(48);
  });

  it("분류별 만난 수와 전체 수를 센다", () => {
    const partial = ["start-01", "start-02", "focus-05", "rest-12", "start-01", "start-99"];
    expect(countByCategory(partial, pack)).toEqual({ start: 2, focus: 1, rest: 1, connect: 0 });
    expect(categoryTotals(pack)).toEqual({ start: 12, focus: 12, rest: 12, connect: 12 });
  });

  it("분류 필터는 카드팩 순서를 유지하며 12장씩 고른다", () => {
    expect(filterCards(pack.cards, "all")).toHaveLength(48);
    for (const category of ["start", "focus", "rest", "connect"] as const) {
      const filtered = filterCards(pack.cards, category);
      expect(filtered).toHaveLength(12);
      expect(filtered.every((card) => card.category === category)).toBe(true);
      expect(filtered.map((card) => card.id)).toEqual(
        pack.cards.filter((card) => card.category === category).map((card) => card.id),
      );
    }
  });
});

describe("우리 반 도전 카운트", () => {
  const today = "2026-12-25";

  it("+1/−1로 바뀌고 0 미만으로 내려가지 않는다", () => {
    let counts = { date: today, count: 0 };
    counts = stepClassCounts(counts, 1, today);
    expect(counts).toEqual({ date: today, count: 1 });
    counts = stepClassCounts(counts, 1, today);
    counts = stepClassCounts(counts, 1, today);
    expect(counts.count).toBe(3);
    counts = stepClassCounts(counts, -1, today);
    expect(counts.count).toBe(2);
    expect(stepClassCounts({ date: today, count: 0 }, -1, today).count).toBe(0);
    expect(stepClassCounts({ date: today, count: 2 }, -5, today).count).toBe(0);
  });

  it("날짜가 바뀌면 0으로 시작한다", () => {
    const yesterday = { date: "2026-12-24", count: 7 };
    expect(normalizeClassCounts(yesterday, today)).toEqual({ date: today, count: 0 });
    expect(stepClassCounts(yesterday, 1, today)).toEqual({ date: today, count: 1 });
    expect(normalizeClassCounts({ date: today, count: 4 }, today)).toEqual({ date: today, count: 4 });
  });

  it("저장된 카운트를 검증한다", () => {
    expect(sanitizeClassCounts({ date: today, count: 7 })).toEqual({ date: today, count: 7 });
    expect(sanitizeClassCounts({ date: today, count: -1 })).toBeNull();
    expect(sanitizeClassCounts({ date: today, count: 1.5 })).toBeNull();
    expect(sanitizeClassCounts({ date: "nope", count: 2 })).toBeNull();
    expect(sanitizeClassCounts(null)).toBeNull();
  });
});
