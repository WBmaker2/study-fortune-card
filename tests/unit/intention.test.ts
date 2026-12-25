import { describe, expect, it } from "vitest";
import cardsJson from "../../src/data/cards.json";
import { addDays } from "../../src/domain/date";
import {
  RECALL_DONE_MESSAGE,
  RECALL_NOT_YET_MESSAGE,
  RECALL_SKIPPED_MESSAGE,
  answerRecall,
  getRecallCandidate,
  isPlanned,
  pruneIntentions,
  recallResponse,
  sanitizeIntentions,
  setIntention,
} from "../../src/domain/intention";
import { getCardById } from "../../src/domain/cards";
import type { CardPack, IntentionsMap } from "../../src/domain/types";

const pack = cardsJson as unknown as CardPack;
const validIds = new Set(pack.cards.map((card) => card.id));
const findCard = (id: string) => getCardById(pack.cards, id);

describe("의향 저장", () => {
  it("해볼래요를 누르면 날짜에 의향이 저장된다", () => {
    const next = setIntention({}, "2026-12-25", "start-01", true);
    expect(next).toEqual({
      "2026-12-25": { cardId: "start-01", planned: true, answer: null, answeredAt: null },
    });
    expect(isPlanned(next, "2026-12-25", "start-01")).toBe(true);
    expect(isPlanned(next, "2026-12-25", "start-02")).toBe(false);
    expect(isPlanned(next, "2026-12-26", "start-01")).toBe(false);
  });

  it("다시 누르면 의향을 지우고 원본을 바꾸지 않는다", () => {
    const original: IntentionsMap = {};
    const planned = setIntention(original, "2026-12-25", "start-01", true);
    const cancelled = setIntention(planned, "2026-12-25", "start-01", false);
    expect(original).toEqual({});
    expect(planned["2026-12-25"]).toBeDefined();
    expect(cancelled).toEqual({});
  });
});

describe("어제 미션 회고", () => {
  const today = "2026-12-26";

  it("어제 해볼래요를 눌렀고 답하지 않았으면 회고 대상이 된다", () => {
    const intentions = setIntention({}, "2026-12-25", "focus-10", true);
    const candidate = getRecallCandidate(intentions, today, findCard);
    expect(candidate?.date).toBe("2026-12-25");
    expect(candidate?.card.id).toBe("focus-10");
    expect(candidate?.card.title).toBe("딴생각 메모");
  });

  it("의향이 없거나, 오늘 것이거나, 이틀 전 것이면 묻지 않는다", () => {
    expect(getRecallCandidate({}, today, findCard)).toBeNull();
    const todayOnly = setIntention({}, today, "start-01", true);
    expect(getRecallCandidate(todayOnly, today, findCard)).toBeNull();
    const twoDaysAgo = setIntention({}, addDays(today, -2), "start-01", true);
    expect(getRecallCandidate(twoDaysAgo, today, findCard)).toBeNull();
  });

  it("답하면 다시 묻지 않는다", () => {
    const intentions = setIntention({}, "2026-12-25", "rest-01", true);
    for (const answer of ["done", "not-yet", "skipped"] as const) {
      const answered = answerRecall(intentions, "2026-12-25", answer, 1_700_000_000_000);
      expect(answered["2026-12-25"].answer).toBe(answer);
      expect(answered["2026-12-25"].answeredAt).toBe(1_700_000_000_000);
      expect(getRecallCandidate(answered, today, findCard)).toBeNull();
      // 두 번째 답은 무시된다.
      const again = answerRecall(answered, "2026-12-25", "done", 1_800_000_000_000);
      expect(again).toBe(answered);
      expect(again["2026-12-25"].answer).toBe(answer);
      expect(again["2026-12-25"].answeredAt).toBe(1_700_000_000_000);
    }
  });

  it("기록이 없는 날짜에는 답할 수 없다", () => {
    const intentions: IntentionsMap = {};
    expect(answerRecall(intentions, "2026-12-25", "done")).toBe(intentions);
  });

  it("카드가 콘텐츠팩에 없으면 회고를 묻지 않는다", () => {
    const intentions = setIntention({}, "2026-12-25", "start-99", true);
    expect(getRecallCandidate(intentions, today, findCard)).toBeNull();
  });

  it("답에 따라 부정하지 않는 응답을 돌려준다", () => {
    expect(recallResponse("done")).toBe(RECALL_DONE_MESSAGE);
    expect(recallResponse("not-yet")).toBe(RECALL_NOT_YET_MESSAGE);
    expect(recallResponse("skipped")).toBe(RECALL_SKIPPED_MESSAGE);
    expect(RECALL_DONE_MESSAGE).toContain("멋져요");
    expect(RECALL_NOT_YET_MESSAGE).toContain("괜찮아요");
    expect(RECALL_SKIPPED_MESSAGE).toContain("괜찮아요");
  });
});

describe("의향 기록 정리와 검증", () => {
  it("60일이 지난 기록은 정리하고 59일 전 기록은 남긴다", () => {
    const today = "2027-03-01";
    const oldDate = addDays(today, -60);
    const keptDate = addDays(today, -59);
    const intentions: IntentionsMap = {
      [oldDate]: { cardId: "start-01", planned: true, answer: "done", answeredAt: 1 },
      [keptDate]: { cardId: "start-02", planned: true, answer: null, answeredAt: null },
      [today]: { cardId: "start-03", planned: true, answer: null, answeredAt: null },
    };
    const pruned = pruneIntentions(intentions, today);
    expect(Object.keys(pruned)).toEqual([keptDate, today]);
  });

  it("저장된 의향에서 모르는 카드·잘못된 답·오래된 기록을 걸러 낸다", () => {
    const today = "2027-03-01";
    const recent = addDays(today, -1);
    const old = addDays(today, -60);
    const raw = {
      [recent]: { cardId: "start-01", planned: true, answer: null, answeredAt: null },
      "2027-02-27": { cardId: "start-02", planned: true, answer: "done", answeredAt: 123 },
      "2027-02-26": { cardId: "start-99", planned: true, answer: null, answeredAt: null },
      "2027-02-25": { cardId: "start-03", planned: true, answer: "maybe", answeredAt: null },
      "2027-02-24": { cardId: "start-04", planned: false, answer: null, answeredAt: null },
      [old]: { cardId: "start-05", planned: true, answer: null, answeredAt: null },
      "bad-date": { cardId: "start-06", planned: true, answer: null, answeredAt: null },
    };
    const cleaned = sanitizeIntentions(raw, today, validIds);
    expect(Object.keys(cleaned).sort()).toEqual(["2027-02-27", recent].sort());
    expect(cleaned["2027-02-27"]).toEqual({
      cardId: "start-02",
      planned: true,
      answer: "done",
      answeredAt: 123,
    });
    expect(cleaned[recent]).toEqual({
      cardId: "start-01",
      planned: true,
      answer: null,
      answeredAt: null,
    });
    expect(sanitizeIntentions("garbage", today, validIds)).toEqual({});
    expect(sanitizeIntentions([], today, validIds)).toEqual({});
  });
});
