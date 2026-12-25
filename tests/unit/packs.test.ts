import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PACKS, getPackById } from "../../src/data/packs";
import { validatePack } from "../../src/domain/cards";
import bannedWords from "../../scripts/banned-words.json";
import { validateContent } from "../../scripts/validate-cards.mjs";
import type { CardPack } from "../../src/domain/types";

const SCRIPT_PATH = fileURLToPath(new URL("../../scripts/validate-cards.mjs", import.meta.url));

function clonePack(pack: CardPack): CardPack {
  return structuredClone(pack);
}

describe("카드 팩 구성", () => {
  it("기본 팩 1개와 계절 팩 4개가 들어 있다", () => {
    expect(PACKS).toHaveLength(5);
    expect(new Set(PACKS.map((pack) => pack.id)).size).toBe(5);
    const base = getPackById("base");
    expect(base?.kind).toBe("base");
    expect(base?.cards).toHaveLength(48);
    const seasons = PACKS.filter((pack) => pack.kind === "season");
    expect(seasons.map((pack) => pack.id).sort()).toEqual(["exam", "new-term", "recharge", "vacation"]);
    for (const pack of seasons) {
      expect(pack.cards).toHaveLength(12);
      const categories = new Set(pack.cards.map((card) => card.category));
      expect(categories.size).toBeGreaterThanOrEqual(2);
      expect(pack.title.length).toBeGreaterThan(0);
      expect(pack.description.length).toBeGreaterThan(0);
    }
  });

  it("모든 팩이 금지어를 포함해 검증 규칙을 통과한다", () => {
    for (const pack of PACKS) {
      expect(validatePack(pack, bannedWords), pack.id).toEqual([]);
    }
  });

  it("계절 팩 카드 ID는 팩 안에서 분류별 01부터 이어진다", () => {
    for (const pack of PACKS.filter((item) => item.kind === "season")) {
      const counters: Record<string, number> = {};
      for (const card of pack.cards) {
        counters[card.category] = (counters[card.category] ?? 0) + 1;
        expect(card.id).toBe(`${card.category}-${String(counters[card.category]).padStart(2, "0")}`);
      }
    }
  });

  it("모든 카드에 검수 상태가 있고 기본값은 초안이다", () => {
    for (const pack of PACKS) {
      for (const card of pack.cards) {
        expect(["draft", "teacher-reviewed"]).toContain(card.review);
      }
    }
  });
});

describe("validatePack — 계절 팩과 새 규칙", () => {
  const exam = getPackById("exam")!;

  it("계절 팩 카드 수가 12장이 아니면 오류", () => {
    const pack = clonePack(exam);
    pack.cards.pop();
    const errors = validatePack(pack, bannedWords);
    expect(errors.some((e) => e.includes("계절 팩 카드는 정확히 12장"))).toBe(true);
  });

  it("팩 메타(id·kind·title·description)가 잘못되면 오류", () => {
    const pack = clonePack(exam);
    pack.id = "Bad ID";
    pack.kind = "weird" as never;
    pack.title = "";
    pack.description = "가".repeat(91);
    const errors = validatePack(pack, bannedWords);
    expect(errors.some((e) => e.includes("id는 소문자"))).toBe(true);
    expect(errors.some((e) => e.includes("kind는"))).toBe(true);
    expect(errors.some((e) => e.includes("title 길이"))).toBe(true);
    expect(errors.some((e) => e.includes("description 길이"))).toBe(true);
  });

  it("review 값이 잘못되면 오류", () => {
    const pack = clonePack(exam);
    (pack.cards[0] as { review?: string }).review = "checked";
    const errors = validatePack(pack, bannedWords);
    expect(errors.some((e) => e.includes("review는"))).toBe(true);
  });

  it("같은 팩 안에서 메시지나 질문이 겹치면 오류", () => {
    const pack = clonePack(exam);
    pack.cards[1].message = pack.cards[0].message;
    pack.cards[2].question = pack.cards[0].question;
    const errors = validatePack(pack, bannedWords);
    expect(errors.some((e) => e.includes("message가 start-01와 같습니다"))).toBe(true);
    expect(errors.some((e) => e.includes("question이 start-01와 같습니다"))).toBe(true);
  });

  it("같은 표현이 연달아 반복되거나 문장이 너무 길면 오류", () => {
    const pack = clonePack(exam);
    pack.cards[0].message = "오늘은 아주 아주 천천히 시작해 봐요. 작은 걸음이면 충분해요.";
    pack.cards[1].message =
      "오늘은 작은 문제 하나를 골라 천천히 풀어 보고 어려운 부분이 어디인지 메모에 적어 둔 다음 내일 아침에 다시 확인해 봐요.";
    const errors = validatePack(pack, bannedWords);
    expect(errors.some((e) => e.includes("연달아 반복"))).toBe(true);
    expect(errors.some((e) => e.includes("문장이 너무 깁니다"))).toBe(true);
  });

  it("검증 스크립트(validateContent)도 같은 규칙으로 판단한다", () => {
    for (const pack of PACKS) {
      expect(validateContent(pack, bannedWords), pack.id).toEqual([]);
    }
    const pack = clonePack(exam);
    pack.cards[0].title = "가".repeat(20);
    pack.cards[1].message = pack.cards[2].message;
    const scriptErrors = validateContent(pack, bannedWords);
    const domainErrors = validatePack(pack, bannedWords);
    expect(scriptErrors.length).toBeGreaterThan(0);
    expect(domainErrors.length).toBeGreaterThan(0);
    expect(scriptErrors.some((e) => e.includes("title 길이"))).toBe(true);
    expect(domainErrors.some((e) => e.includes("title 길이"))).toBe(true);
  });

  it("금지어 목록에 새 표현이 들어 있고 기본·계절 카드에 걸리지 않는다", () => {
    for (const word of ["열심히", "최선을", "포기", "재능", "스트레스"]) {
      expect(bannedWords).toContain(word);
    }
  });
});

describe("카드 검증 스크립트 실행", () => {
  it("기본 실행은 통과하고 검수 상태 요약을 보여 준다", () => {
    const output = execFileSync(process.execPath, [SCRIPT_PATH], { encoding: "utf8" });
    expect(output).toContain("카드 검증 통과: 팩 5개 · 카드 96장");
    expect(output).toContain("검수 상태 교사 검수 0 / 초안 96");
  });

  it("--require-reviewed는 아직 초안인 카드가 있으면 실패한다", () => {
    let failed = false;
    let output = "";
    try {
      execFileSync(process.execPath, [SCRIPT_PATH, "--require-reviewed"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      failed = true;
      const err = error as { stderr?: string; stdout?: string };
      output = `${err.stderr ?? ""}${err.stdout ?? ""}`;
    }
    expect(failed).toBe(true);
    expect(output).toContain("아직 교사 검수 전(draft)입니다");
  });
});
