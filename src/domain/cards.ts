import type { CardPack, FortuneCard, PackKind } from "./types";
import {
  BASE_PACK_CARDS,
  CATEGORY_SYMBOL,
  PACK_KINDS,
  REVIEW_STATUSES,
  SEASON_PACK_CARDS,
} from "./types";

export const CARD_LIMITS = {
  title: [2, 14],
  message: [30, 90],
  action: [4, 40],
  question: [6, 50],
  timeMin: [1, 30],
  perCategory: 12,
  total: BASE_PACK_CARDS,
  seasonTotal: SEASON_PACK_CARDS,
  maxSentence: 60,
  packTitle: [1, 20],
  packDescription: [1, 90],
} as const;

export const PACK_DISCLAIMER = "재미와 응원을 위한 카드 · 미래를 예언하지 않아요";
export const EXPECTED_CATEGORIES = ["start", "focus", "rest", "connect"] as const;
const ID_PATTERN = /^(start|focus|rest|connect)-\d{2}$/;
const PACK_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

export function charLength(text: string): number {
  return [...text].length;
}

function normalizeForBanned(text: string): string {
  return text.toLowerCase().replace(/\s+/g, "");
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 같은 낱말이 연달아 두 번 이상 반복되는지 (예: "아주 아주") */
function hasRepeatedWord(text: string): boolean {
  return /(\S{2,})(?:\s+\1)+/u.test(text);
}

/**
 * 카드팩이 설계 문서 §4.4·§6.1과 계절 팩 규칙을 지키는지 검사한다.
 * - 기본 팩(kind: "base"): 48장, 분류별 12장
 * - 계절 팩(kind: "season"): 12장, 분류별 최대 12장
 * @returns 오류 문장 목록. 비어 있으면 통과.
 */
export function validatePack(pack: unknown, bannedWords: readonly string[]): string[] {
  const errors: string[] = [];
  const push = (message: string) => errors.push(message);

  const words = bannedWords
    .filter((word): word is string => typeof word === "string" && word.trim().length > 0)
    .map((word) => ({ raw: word, normalized: normalizeForBanned(word) }));

  const checkBanned = (label: string, text: unknown) => {
    if (typeof text !== "string") return;
    const normalized = normalizeForBanned(text);
    for (const word of words) {
      if (normalized.includes(word.normalized)) {
        push(`${label}: 금지어 "${word.raw}" 포함`);
      }
    }
  };

  if (!pack || typeof pack !== "object" || Array.isArray(pack)) {
    return ["카드팩이 JSON 객체가 아닙니다."];
  }
  const data = pack as Record<string, unknown>;

  if (data.version !== 1) push(`version은 1이어야 합니다 (현재 ${String(data.version)}).`);

  if (typeof data.id !== "string" || !PACK_ID_PATTERN.test(data.id)) {
    push(`id는 소문자·숫자·하이픈으로 된 팩 ID여야 합니다 (현재 ${String(data.id)}).`);
  }
  const kind = data.kind;
  const isSeason = kind === "season";
  if (typeof kind !== "string" || !(PACK_KINDS as readonly string[]).includes(kind)) {
    push(`kind는 "base" 또는 "season"이어야 합니다 (현재 ${String(kind)}).`);
  }

  for (const field of ["title", "description"] as const) {
    const value = data[field];
    const [min, max] = CARD_LIMITS[field === "title" ? "packTitle" : "packDescription"];
    if (typeof value !== "string") {
      push(`${field}는 문자열이어야 합니다.`);
      continue;
    }
    const length = charLength(value);
    if (length < min || length > max) {
      push(`${field} 길이 ${length}자 (허용 ${min}~${max}자)`);
    }
    checkBanned(field, value);
  }

  if (data.disclaimer !== PACK_DISCLAIMER) {
    push(`disclaimer는 "${PACK_DISCLAIMER}"와 정확히 같아야 합니다.`);
  }

  const categories = data.categories as Record<string, unknown> | undefined;
  if (!categories || typeof categories !== "object" || Array.isArray(categories)) {
    push("categories 객체가 없습니다.");
  } else {
    for (const category of EXPECTED_CATEGORIES) {
      const meta = categories[category] as Record<string, unknown> | undefined;
      if (!meta || typeof meta !== "object") {
        push(`categories.${category}가 없습니다.`);
        continue;
      }
      if (typeof meta.label !== "string" || meta.label.trim().length === 0) {
        push(`categories.${category}.label이 비어 있습니다.`);
      } else {
        checkBanned(`categories.${category}.label`, meta.label);
      }
      if (typeof meta.color !== "string" || meta.color.trim().length === 0) {
        push(`categories.${category}.color 토큰 이름이 없습니다.`);
      }
      if (meta.symbol !== CATEGORY_SYMBOL[category]) {
        push(`categories.${category}.symbol은 "${CATEGORY_SYMBOL[category]}"여야 합니다.`);
      }
      if (typeof meta.intro !== "string" || meta.intro.trim().length === 0) {
        push(`categories.${category}.intro가 비어 있습니다.`);
      } else {
        checkBanned(`categories.${category}.intro`, meta.intro);
      }
    }
    for (const key of Object.keys(categories)) {
      if (!(EXPECTED_CATEGORIES as readonly string[]).includes(key)) {
        push(`알 수 없는 분류 categories.${key}`);
      }
    }
  }

  if (!Array.isArray(data.cards)) {
    push("cards 배열이 없습니다.");
    return errors;
  }
  const cards = data.cards as unknown[];
  const expectedTotal = isSeason ? CARD_LIMITS.seasonTotal : CARD_LIMITS.total;
  if (cards.length !== expectedTotal) {
    push(
      isSeason
        ? `계절 팩 카드는 정확히 ${expectedTotal}장이어야 합니다 (현재 ${cards.length}장).`
        : `카드는 정확히 ${expectedTotal}장이어야 합니다 (현재 ${cards.length}장).`,
    );
  }

  const seenIds = new Set<string>();
  const seenMessages = new Map<string, string>();
  const seenQuestions = new Map<string, string>();
  const counts: Record<string, number> = Object.fromEntries(EXPECTED_CATEGORIES.map((c) => [c, 0]));

  cards.forEach((rawCard, index) => {
    if (!rawCard || typeof rawCard !== "object" || Array.isArray(rawCard)) {
      push(`cards[${index}]: 카드 객체가 아닙니다.`);
      return;
    }
    const card = rawCard as Record<string, unknown>;
    const where = typeof card.id === "string" ? card.id : `cards[${index}]`;

    const required = ["id", "category", "symbol", "title", "message", "action", "timeMin", "question"];
    for (const field of required) {
      if (!(field in card) || card[field] === null || card[field] === undefined || card[field] === "") {
        push(`${where}: 필수 필드 "${field}" 누락`);
      }
    }

    if (typeof card.id === "string") {
      if (!ID_PATTERN.test(card.id)) push(`${where}: id 패턴이 올바르지 않습니다 (예: start-01).`);
      if (seenIds.has(card.id)) push(`${where}: id 중복`);
      seenIds.add(card.id);
    }

    const category = card.category;
    if (typeof category !== "string" || !(EXPECTED_CATEGORIES as readonly string[]).includes(category)) {
      push(`${where}: 알 수 없는 category "${String(category)}"`);
    } else {
      counts[category] += 1;
      if (typeof card.id === "string" && !card.id.startsWith(`${category}-`)) {
        push(`${where}: id가 category "${category}"와 맞지 않습니다.`);
      }
      const expectedSymbol = CATEGORY_SYMBOL[category as keyof typeof CATEGORY_SYMBOL];
      if (card.symbol !== expectedSymbol) {
        push(`${where}: symbol은 "${expectedSymbol}"여야 합니다.`);
      }
    }

    if ("review" in card && card.review !== undefined) {
      if (typeof card.review !== "string" || !(REVIEW_STATUSES as readonly string[]).includes(card.review)) {
        push(`${where}: review는 "draft" 또는 "teacher-reviewed"여야 합니다.`);
      }
    }

    for (const field of ["title", "message", "action", "question"] as const) {
      const value = card[field];
      if (typeof value === "string") {
        const length = charLength(value);
        const [min, max] = CARD_LIMITS[field];
        if (length < min || length > max) {
          push(`${where}: ${field} 길이 ${length}자 (허용 ${min}~${max}자) — "${value}"`);
        }
        if (/[\r\n]/.test(value)) push(`${where}: ${field}에 줄바꿈이 있습니다.`);
        if (hasRepeatedWord(value)) push(`${where}: ${field}에 같은 표현이 연달아 반복됩니다 — "${value}"`);
        checkBanned(`${where}.${field}`, value);
      } else if (field in card) {
        push(`${where}: ${field}는 문자열이어야 합니다.`);
      }
    }

    if (typeof card.message === "string") {
      const sentences = card.message.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
      if (sentences.length < 1 || sentences.length > 2) {
        push(`${where}: message는 1~2문장이어야 합니다 (현재 ${sentences.length}문장).`);
      }
      if (!/[.!?]$/.test(card.message.trim())) {
        push(`${where}: message는 문장 부호로 끝나야 합니다.`);
      }
      for (const sentence of sentences) {
        if (charLength(sentence) > CARD_LIMITS.maxSentence) {
          push(
            `${where}: message 문장이 너무 깁니다 (${charLength(sentence)}자, 최대 ${CARD_LIMITS.maxSentence}자) — "${sentence}"`,
          );
        }
      }
      const normalized = normalizeText(card.message);
      const previous = seenMessages.get(normalized);
      if (previous) push(`${where}: message가 ${previous}와 같습니다.`);
      else seenMessages.set(normalized, where);
    }

    if (typeof card.question === "string") {
      const normalized = normalizeText(card.question);
      const previous = seenQuestions.get(normalized);
      if (previous) push(`${where}: question이 ${previous}와 같습니다.`);
      else seenQuestions.set(normalized, where);
    }

    if ("timeMin" in card) {
      const timeMin = card.timeMin;
      if (
        typeof timeMin !== "number" ||
        !Number.isInteger(timeMin) ||
        timeMin < CARD_LIMITS.timeMin[0] ||
        timeMin > CARD_LIMITS.timeMin[1]
      ) {
        push(
          `${where}: timeMin은 ${CARD_LIMITS.timeMin[0]}~${CARD_LIMITS.timeMin[1]} 정수여야 합니다 (현재 ${String(timeMin)}).`,
        );
      }
    }
  });

  for (const category of EXPECTED_CATEGORIES) {
    if (isSeason) {
      if (counts[category] > CARD_LIMITS.perCategory) {
        push(`계절 팩의 분류 "${category}"는 최대 ${CARD_LIMITS.perCategory}장입니다 (현재 ${counts[category]}장).`);
      }
    } else if (counts[category] !== CARD_LIMITS.perCategory) {
      push(`분류 "${category}"는 ${CARD_LIMITS.perCategory}장이어야 합니다 (현재 ${counts[category]}장).`);
    }
  }

  return errors;
}

export function packKindOf(pack: CardPack): PackKind {
  return pack.kind;
}

export function createCardMap(cards: readonly FortuneCard[]): Map<string, FortuneCard> {
  return new Map(cards.map((card) => [card.id, card]));
}

export function getCardById(
  cards: readonly FortuneCard[],
  id: string | null | undefined,
): FortuneCard | undefined {
  if (!id) return undefined;
  return cards.find((card) => card.id === id);
}
