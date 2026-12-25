import { afterEach, describe, expect, it, vi } from "vitest";
import { getPackById } from "../../src/data/packs";
import { addDays } from "../../src/domain/date";
import { summarizeIntentions } from "../../src/domain/stats";
import { cardShareText, cardSpeechText } from "../../src/domain/text";
import type { IntentionsMap } from "../../src/domain/types";
import { CountdownTimer, formatCountdown } from "../../src/ui/class-timer";

const TODAY = "2026-12-25";
const base = getPackById("base")!;

describe("최근 30일 돌아보기 요약", () => {
  it("기록이 없으면 모두 0이고 30일이 비어 있다", () => {
    const summary = summarizeIntentions({}, base, TODAY, 30);
    expect(summary.days).toHaveLength(30);
    expect(summary.days.every((day) => day.state === "none")).toBe(true);
    expect(summary.days[0].date).toBe(addDays(TODAY, -29));
    expect(summary.days[29].date).toBe(TODAY);
    expect(summary.plannedCount).toBe(0);
    expect(summary.doneCount).toBe(0);
    expect(summary.byCategory).toEqual({ start: 0, focus: 0, rest: 0, connect: 0 });
    expect(summary.maxCategory).toBe(1);
  });

  it("답 종류와 분류를 세고, 30일 밖 기록은 빼고, 모르는 카드는 분류에서 뺀다", () => {
    const d = (offset: number) => addDays(TODAY, offset);
    const intentions: IntentionsMap = {
      [d(-29)]: { cardId: "start-01", planned: true, answer: "done", answeredAt: 1 },
      [d(-10)]: { cardId: "focus-01", planned: true, answer: "not-yet", answeredAt: 1 },
      [d(-5)]: { cardId: "rest-01", planned: true, answer: "skipped", answeredAt: 1 },
      [d(0)]: { cardId: "focus-02", planned: true, answer: null, answeredAt: null },
      [d(-2)]: { cardId: "start-99", planned: true, answer: "done", answeredAt: 1 },
      [d(-35)]: { cardId: "start-01", planned: true, answer: "done", answeredAt: 1 },
    };
    const summary = summarizeIntentions(intentions, base, TODAY, 30);
    expect(summary.plannedCount).toBe(5);
    expect(summary.doneCount).toBe(2);
    expect(summary.notYetCount).toBe(1);
    expect(summary.skippedCount).toBe(1);
    expect(summary.byCategory).toEqual({ start: 1, focus: 2, rest: 1, connect: 0 });
    expect(summary.maxCategory).toBe(2);
    const stateOf = (offset: number) => summary.days.find((day) => day.date === d(offset))?.state;
    expect(stateOf(-29)).toBe("done");
    expect(stateOf(-10)).toBe("not-yet");
    expect(stateOf(-5)).toBe("skipped");
    expect(stateOf(0)).toBe("planned");
    expect(stateOf(-2)).toBe("done");
    expect(stateOf(-1)).toBe("none");
  });
});

describe("카드 문장 복사·읽어주기 텍스트", () => {
  const card = base.cards[0];

  it("복사용 문장에는 분류·제목·메시지·미션·질문·면책 문구가 모두 들어간다", () => {
    const text = cardShareText(card, base);
    expect(text).toContain("[오늘의 공부 카드 · 시작] 작은 씨앗");
    expect(text).toContain(card.message);
    expect(text).toContain(`오늘의 미션: ${card.action} (약 ${card.timeMin}분)`);
    expect(text).toContain(`생각해 보기: ${card.question}`);
    expect(text).toContain(base.disclaimer);
    expect(text.split("\n")).toHaveLength(5);
  });

  it("읽어주기 문장에는 분류·제목·미션·질문·면책 문구가 들어간다", () => {
    const text = cardSpeechText(card, base);
    expect(text).toContain("시작 분류.");
    expect(text).toContain(card.title);
    expect(text).toContain(card.message);
    expect(text).toContain(card.action);
    expect(text).toContain(card.question);
    expect(text).toContain(base.disclaimer);
  });
});

describe("이야기 타이머", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("남은 시간을 분:초로 표시한다", () => {
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(-500)).toBe("00:00");
    expect(formatCountdown(59_001)).toBe("01:00");
    expect(formatCountdown(60_000)).toBe("01:00");
    expect(formatCountdown(61_000)).toBe("01:01");
    expect(formatCountdown(180_000)).toBe("03:00");
  });

  it("시작·일시정지·재개·완료·초기화가 동작한다", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 25, 9, 0, 0));
    const timer = new CountdownTimer({ seconds: 60 });
    expect(timer.snapshot()).toMatchObject({ phase: "idle", display: "01:00", finished: false });

    timer.set(60);
    timer.toggle();
    expect(timer.snapshot().phase).toBe("running");
    vi.advanceTimersByTime(10_000);
    expect(timer.snapshot().display).toBe("00:50");

    timer.toggle();
    expect(timer.snapshot().phase).toBe("paused");
    vi.advanceTimersByTime(5_000);
    expect(timer.snapshot().display).toBe("00:50");

    timer.toggle();
    vi.advanceTimersByTime(51_000);
    expect(timer.snapshot()).toMatchObject({ phase: "finished", display: "00:00", finished: true });

    // 끝난 뒤 다시 시작하면 처음 정한 시간에서 다시 센다.
    timer.toggle();
    expect(timer.snapshot().phase).toBe("running");
    expect(timer.snapshot().display).toBe("01:00");
    timer.reset();
    expect(timer.snapshot()).toMatchObject({ phase: "idle", display: "01:00", finished: false });

    timer.set(180);
    expect(timer.snapshot().display).toBe("03:00");
    timer.dispose();
    expect(timer.snapshot()).toMatchObject({ phase: "idle", durationSec: 180, display: "03:00" });
  });

  it("구독자에게 상태 변화를 알려 준다", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 25, 9, 0, 0));
    const timer = new CountdownTimer({ seconds: 2 });
    const seen: string[] = [];
    const unsubscribe = timer.subscribe((snap) => seen.push(`${snap.phase}:${snap.display}`));
    timer.toggle();
    vi.advanceTimersByTime(2_500);
    expect(seen[0]).toBe("running:00:02");
    expect(seen[seen.length - 1]).toBe("finished:00:00");
    unsubscribe();
    timer.reset();
    expect(seen[seen.length - 1]).toBe("finished:00:00");
  });
});
