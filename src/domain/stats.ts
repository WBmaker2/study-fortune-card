import { addDays } from "./date";
import { getCardById } from "./cards";
import type { CardPack, Category, IntentionsMap } from "./types";

export type DayState = "none" | "planned" | "done" | "not-yet" | "skipped";

export interface DaySummary {
  date: string;
  state: DayState;
}

export interface IntentionSummary {
  days: DaySummary[];
  /** 도전 표시를 남긴 날 (답 여부와 무관) */
  plannedCount: number;
  doneCount: number;
  notYetCount: number;
  skippedCount: number;
  byCategory: Record<Category, number>;
  maxCategory: number;
}

/**
 * 최근 N일(기본 30일) 의향·회고를 요약한다.
 * 점수·순위·연속 일수 없이 부드러운 막대 표시에만 쓴다.
 */
export function summarizeIntentions(
  intentions: IntentionsMap,
  pack: CardPack,
  today: string,
  days = 30,
): IntentionSummary {
  const dayList: DaySummary[] = [];
  const byCategory: Record<Category, number> = { start: 0, focus: 0, rest: 0, connect: 0 };
  let plannedCount = 0;
  let doneCount = 0;
  let notYetCount = 0;
  let skippedCount = 0;

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = addDays(today, -offset);
    const intention = intentions[date];
    if (!intention || !intention.planned) {
      dayList.push({ date, state: "none" });
      continue;
    }
    plannedCount += 1;
    const card = getCardById(pack.cards, intention.cardId);
    if (card) byCategory[card.category] += 1;

    if (intention.answer === "done") {
      doneCount += 1;
      dayList.push({ date, state: "done" });
    } else if (intention.answer === "not-yet") {
      notYetCount += 1;
      dayList.push({ date, state: "not-yet" });
    } else if (intention.answer === "skipped") {
      skippedCount += 1;
      dayList.push({ date, state: "skipped" });
    } else {
      dayList.push({ date, state: "planned" });
    }
  }

  return {
    days: dayList,
    plannedCount,
    doneCount,
    notYetCount,
    skippedCount,
    byCategory,
    maxCategory: Math.max(1, ...Object.values(byCategory)),
  };
}
