import { describe, expect, it } from "vitest";
import cardsJson from "../../src/data/cards.json";
import { addDays } from "../../src/domain/date";
import { classCardForDate, classCardHashIndex, fnv1a32 } from "../../src/domain/class-card";
import type { CardPack } from "../../src/domain/types";

const pack = cardsJson as unknown as CardPack;
const cards = pack.cards;

describe("fnv1a32", () => {
  it("알려진 FNV-1a 32비트 값과 같다", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("a")).toBe(0xe40c292c);
    expect(fnv1a32("hello")).toBe(0x4f9f2cab);
  });

  it("항상 부호 없는 32비트 정수를 돌려준다", () => {
    for (const text of ["2026-12-25", "2027-01-01", "가나다", "study-fortune"]) {
      const hash = fnv1a32(text);
      expect(Number.isInteger(hash)).toBe(true);
      expect(hash).toBeGreaterThanOrEqual(0);
      expect(hash).toBeLessThanOrEqual(0xffffffff);
    }
  });
});

describe("classCardForDate — 날짜로 정해지는 우리 반 카드", () => {
  it("같은 날짜면 항상 같은 카드가 나온다", () => {
    const first = classCardForDate(cards, "2026-12-25");
    const second = classCardForDate(cards, "2026-12-25");
    expect(first).toBe(second);
    const index = fnv1a32("2026-12-25") % cards.length;
    expect(first.id).toBe(cards[index].id);
  });

  it("날짜가 바뀌면 다른 카드가 나온다", () => {
    const today = classCardForDate(cards, "2026-12-25");
    const tomorrow = classCardForDate(cards, "2026-12-26");
    expect(today.id).not.toBe(tomorrow.id);
  });

  it("어제와 해시 인덱스가 같으면 다음 카드로 넘긴다", () => {
    const date = "2027-08-20";
    const todayIndex = fnv1a32(date) % cards.length;
    const yesterdayIndex = fnv1a32(addDays(date, -1)) % cards.length;
    expect(todayIndex).toBe(yesterdayIndex);
    expect(classCardForDate(cards, date).id).toBe(cards[(todayIndex + 1) % cards.length].id);
    expect(classCardHashIndex(cards.length, date)).toBe(todayIndex);
  });

  it("모든 날짜에서 규칙이 결정적이고 같은 카드가 연속되지 않는다", () => {
    let prev = "";
    let date = "2026-01-01";
    for (let day = 0; day < 366; day += 1) {
      const card = classCardForDate(cards, date);
      expect(card.id).not.toBe(prev);
      expect(classCardForDate(cards, date).id).toBe(card.id);
      prev = card.id;
      date = addDays(date, 1);
    }
  });

  it("1년치 날짜(365일)에 48장이 모두 등장하고 한쪽으로 치우치지 않는다", () => {
    const counts = new Map<string, number>();
    let date = "2026-01-01";
    for (let day = 0; day < 365; day += 1) {
      const card = classCardForDate(cards, date);
      counts.set(card.id, (counts.get(card.id) ?? 0) + 1);
      date = addDays(date, 1);
    }
    expect(counts.size).toBe(48);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThanOrEqual(3);
      expect(count).toBeLessThanOrEqual(14);
    }
  });

  it("카드가 없으면 오류를 낸다", () => {
    expect(() => classCardForDate([], "2026-12-25")).toThrow(RangeError);
    expect(() => classCardHashIndex(0, "2026-12-25")).toThrow(RangeError);
  });
});
