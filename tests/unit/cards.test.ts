import { describe, expect, it } from "vitest";
import cardsJson from "../../src/data/cards.json";
import bannedWords from "../../scripts/banned-words.json";
import {
  CARD_LIMITS,
  PACK_DISCLAIMER,
  charLength,
  createCardMap,
  getCardById,
  validatePack,
} from "../../src/domain/cards";
import type { CardPack, FortuneCard } from "../../src/domain/types";

const raw = cardsJson as unknown as CardPack;

function clonePack(): CardPack {
  return structuredClone(raw);
}

describe("48장 카드 콘텐츠팩", () => {
  it("검증 규칙을 모두 통과한다", () => {
    expect(validatePack(raw, bannedWords)).toEqual([]);
    expect(bannedWords.length).toBeGreaterThan(30);
  });

  it("총 48장, 분류별 12장, ID 중복 없음", () => {
    expect(raw.cards).toHaveLength(48);
    expect(new Set(raw.cards.map((c) => c.id)).size).toBe(48);
    for (const category of ["start", "focus", "rest", "connect"] as const) {
      expect(raw.cards.filter((c) => c.category === category)).toHaveLength(12);
      expect(raw.categories[category].label.length).toBeGreaterThan(0);
      expect(raw.categories[category].intro.length).toBeGreaterThan(0);
    }
    expect(raw.disclaimer).toBe(PACK_DISCLAIMER);
    expect(raw.disclaimer).toContain("재미와 응원을 위한 카드");
  });

  it("모든 카드가 길이·시간·문장 규칙을 지킨다", () => {
    for (const card of raw.cards) {
      expect(card.id).toMatch(/^(start|focus|rest|connect)-\d{2}$/);
      expect(card.id.startsWith(`${card.category}-`)).toBe(true);
      const title = charLength(card.title);
      expect(title).toBeGreaterThanOrEqual(CARD_LIMITS.title[0]);
      expect(title).toBeLessThanOrEqual(CARD_LIMITS.title[1]);
      const message = charLength(card.message);
      expect(message).toBeGreaterThanOrEqual(CARD_LIMITS.message[0]);
      expect(message).toBeLessThanOrEqual(CARD_LIMITS.message[1]);
      const action = charLength(card.action);
      expect(action).toBeGreaterThanOrEqual(CARD_LIMITS.action[0]);
      expect(action).toBeLessThanOrEqual(CARD_LIMITS.action[1]);
      const question = charLength(card.question);
      expect(question).toBeGreaterThanOrEqual(CARD_LIMITS.question[0]);
      expect(question).toBeLessThanOrEqual(CARD_LIMITS.question[1]);
      expect(Number.isInteger(card.timeMin)).toBe(true);
      expect(card.timeMin).toBeGreaterThanOrEqual(1);
      expect(card.timeMin).toBeLessThanOrEqual(30);
      expect(card.message.split(/[.!?]+/).filter((s) => s.trim()).length).toBeLessThanOrEqual(2);
    }
  });

  it("설계 문서의 예시 카드 두 장과 내용이 같다", () => {
    const start01 = getCardById(raw.cards, "start-01");
    expect(start01).toMatchObject({
      category: "start",
      symbol: "sprout",
      title: "작은 씨앗",
      message: "큰 목표는 작은 시작에서 자라요. 오늘은 가장 쉬운 것 하나로 문을 열어 봐요.",
      action: "가장 쉬운 문제 1개 풀기",
      timeMin: 5,
      question: "5분 뒤 기분은 어땠나요?",
    });
    const focus10 = getCardById(raw.cards, "focus-10");
    expect(focus10).toMatchObject({
      category: "focus",
      symbol: "lamp",
      title: "딴생각 메모",
      message: "딴생각이 들어오면 싸우지 말고 종이에 적어 두세요. 공부는 그대로 이어갈 수 있어요.",
      action: "딴생각이 나면 메모하고 공부로 돌아오기",
      timeMin: 15,
      question: "어떤 생각이 가장 자주 찾아왔나요?",
    });
  });

  it("카드 조회 도우미가 동작한다", () => {
    const map = createCardMap(raw.cards);
    expect(map.size).toBe(48);
    expect(getCardById(raw.cards, "focus-10")?.title).toBe("딴생각 메모");
    expect(getCardById(raw.cards, "nope")).toBeUndefined();
    expect(getCardById(raw.cards, null)).toBeUndefined();
  });
});

describe("validatePack — 잘못된 카드팩을 잡아낸다", () => {
  it("카드 수가 부족하면 오류", () => {
    const pack = clonePack();
    pack.cards.pop();
    const errors = validatePack(pack, bannedWords);
    expect(errors.some((e) => e.includes("48장"))).toBe(true);
  });

  it("ID 패턴·중복·분류 불일치를 잡아낸다", () => {
    const pack = clonePack();
    pack.cards[1].id = "start-1";
    expect(validatePack(pack, bannedWords).some((e) => e.includes("id 패턴"))).toBe(true);

    const duplicated = clonePack();
    duplicated.cards[1].id = "start-01";
    expect(validatePack(duplicated, bannedWords).some((e) => e.includes("id 중복"))).toBe(true);

    const mismatched = clonePack();
    mismatched.cards[0].category = "focus";
    const errors = validatePack(mismatched, bannedWords);
    expect(errors.some((e) => e.includes("맞지 않습니다"))).toBe(true);
    expect(errors.some((e) => e.includes("symbol"))).toBe(true);
  });

  it("길이 제한과 timeMin 범위를 잡아낸다", () => {
    const pack = clonePack();
    pack.cards[0].title = "가".repeat(15);
    pack.cards[1].message = "너무 짧아요.";
    pack.cards[2].message = "가".repeat(91);
    pack.cards[3].action = "가".repeat(41);
    pack.cards[4].question = "짧음";
    pack.cards[5].timeMin = 31;
    pack.cards[6].timeMin = 0;
    pack.cards[7].timeMin = 5.5;
    const errors = validatePack(pack, bannedWords);
    expect(errors.filter((e) => e.includes("길이"))).toHaveLength(5);
    expect(errors.filter((e) => e.includes("timeMin"))).toHaveLength(3);
  });

  it("금지어를 카드 문구와 분류 소개에서 찾아낸다", () => {
    const pack = clonePack();
    pack.cards[0].message = "오늘은 최고의 하루가 될 거예요. 큰 목표는 작은 시작에서 자라요.";
    pack.cards[1].action = "실패해도 괜찮아요";
    pack.categories.start.intro = "점술처럼 보이는 소개";
    pack.cards[2].question = "약복용 하고 있나요?";
    const errors = validatePack(pack, [...bannedWords, "약 복용"]);
    expect(errors.some((e) => e.includes('start-01.message') && e.includes("최고"))).toBe(true);
    expect(errors.some((e) => e.includes('start-02.action') && e.includes("실패"))).toBe(true);
    expect(errors.some((e) => e.includes("categories.start.intro") && e.includes("점술"))).toBe(true);
    expect(errors.some((e) => e.includes('start-03.question') && e.includes("약 복용"))).toBe(true);
  });

  it("필수 필드 누락, 문장 수 초과, 잘못된 면책 문구를 잡아낸다", () => {
    const pack = clonePack();
    delete (pack.cards[0] as Partial<FortuneCard>).question;
    pack.cards[1].message = "첫째 문장이에요. 둘째 문장이에요. 셋째 문장이에요.";
    pack.disclaimer = "재미로 보는 운세";
    const errors = validatePack(pack, bannedWords);
    expect(errors.some((e) => e.includes('필수 필드 "question" 누락'))).toBe(true);
    expect(errors.some((e) => e.includes("1~2문장"))).toBe(true);
    expect(errors.some((e) => e.includes("disclaimer"))).toBe(true);
  });

  it("분류 메타가 없거나 잘못되면 오류", () => {
    const pack = clonePack();
    delete (pack.categories as Partial<CardPack["categories"]>).rest;
    pack.categories.start.symbol = "wave";
    pack.categories.focus.intro = "";
    const errors = validatePack(pack, []);
    expect(errors.some((e) => e.includes("categories.rest"))).toBe(true);
    expect(errors.some((e) => e.includes("categories.start.symbol"))).toBe(true);
    expect(errors.some((e) => e.includes("categories.focus.intro"))).toBe(true);
    expect(validatePack(null, [])).toHaveLength(1);
    expect(validatePack({ version: 1 }, [])).not.toHaveLength(0);
  });
});
