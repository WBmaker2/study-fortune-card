import { addDays, daysBetween, isValidDateString } from "./date";
import { MAX_INTENTION_DAYS } from "./deck";
import type { FortuneCard, Intention, IntentionsMap, RecallAnswer } from "./types";
import { RECALL_ANSWERS } from "./types";

export const RECALL_DONE_MESSAGE = "멋져요! 작은 실천이 쌓이고 있어요.";
export const RECALL_NOT_YET_MESSAGE = "괜찮아요. 오늘 카드로 다시 시작해 봐요.";
export const RECALL_SKIPPED_MESSAGE = "괜찮아요. 오늘 카드로 다시 시작해 봐요.";

/** 오늘의 미션에 대한 의향을 저장하거나(planned=true) 취소한다(planned=false). */
export function setIntention(
  intentions: IntentionsMap,
  date: string,
  cardId: string,
  planned: boolean,
): IntentionsMap {
  const next: IntentionsMap = { ...intentions };
  if (planned) {
    next[date] = { cardId, planned: true, answer: null, answeredAt: null };
  } else {
    delete next[date];
  }
  return next;
}

/** 60일이 지난 의향 기록을 정리한다. */
export function pruneIntentions(
  intentions: IntentionsMap,
  today: string,
  maxAgeDays: number = MAX_INTENTION_DAYS,
): IntentionsMap {
  const next: IntentionsMap = {};
  for (const [date, intention] of Object.entries(intentions)) {
    if (!isValidDateString(date)) continue;
    if (daysBetween(date, today) >= maxAgeDays) continue;
    next[date] = intention;
  }
  return next;
}

/** 저장된 의향 기록을 검증·정리한다. */
export function sanitizeIntentions(
  raw: unknown,
  today: string,
  validIds: ReadonlySet<string>,
): IntentionsMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const cleaned: IntentionsMap = {};
  for (const [date, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidDateString(date)) continue;
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const entry = value as Record<string, unknown>;
    if (entry.planned !== true) continue;
    if (typeof entry.cardId !== "string" || !validIds.has(entry.cardId)) continue;
    const answer =
      entry.answer === null || entry.answer === undefined
        ? null
        : (RECALL_ANSWERS as readonly unknown[]).includes(entry.answer)
          ? (entry.answer as RecallAnswer)
          : undefined;
    if (answer === undefined) continue;
    const answeredAt =
      typeof entry.answeredAt === "number" && Number.isFinite(entry.answeredAt)
        ? entry.answeredAt
        : null;
    cleaned[date] = { cardId: entry.cardId, planned: true, answer, answeredAt };
  }
  return pruneIntentions(cleaned, today);
}

export interface RecallCandidate {
  /** 의향을 남긴 날짜 (어제) */
  date: string;
  card: FortuneCard;
  intention: Intention;
}

/**
 * 어제 `해볼래요`를 눌렀고 아직 답하지 않았으면 회고 대상을 돌려준다.
 * 카드가 카드팩에 없으면 회고를 묻지 않는다.
 */
export function getRecallCandidate(
  intentions: IntentionsMap,
  today: string,
  findCard: (cardId: string) => FortuneCard | undefined,
): RecallCandidate | null {
  const yesterday = addDays(today, -1);
  const intention = intentions[yesterday];
  if (!intention || !intention.planned || intention.answer !== null) return null;
  const card = findCard(intention.cardId);
  if (!card) return null;
  return { date: yesterday, card, intention };
}

/** 회고에 답한다. 이미 답했거나 기록이 없으면 원래 객체를 그대로 돌려준다. */
export function answerRecall(
  intentions: IntentionsMap,
  date: string,
  answer: RecallAnswer,
  now: number = Date.now(),
): IntentionsMap {
  const current = intentions[date];
  if (!current || current.answer !== null) return intentions;
  return {
    ...intentions,
    [date]: { ...current, answer, answeredAt: now },
  };
}

export function recallResponse(answer: RecallAnswer): string {
  if (answer === "done") return RECALL_DONE_MESSAGE;
  if (answer === "skipped") return RECALL_SKIPPED_MESSAGE;
  return RECALL_NOT_YET_MESSAGE;
}

export function isPlanned(
  intentions: IntentionsMap,
  date: string,
  cardId: string | null | undefined,
): boolean {
  if (!cardId) return false;
  const intention = intentions[date];
  return Boolean(intention && intention.planned && intention.cardId === cardId);
}
