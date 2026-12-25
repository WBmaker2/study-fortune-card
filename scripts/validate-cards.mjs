#!/usr/bin/env node
/**
 * 카드 콘텐츠 검증 스크립트 (기본 팩 + 계절 팩)
 * - 실행: npm run validate:cards
 * - 교사 검수를 모두 마친 카드만 통과시키려면: npm run validate:cards -- --require-reviewed
 * - 금지어는 scripts/banned-words.json 에서 교사가 추가·수정할 수 있습니다.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

const CATEGORIES = ["start", "focus", "rest", "connect"];
const SYMBOLS = { start: "sprout", focus: "lamp", rest: "wave", connect: "bridge" };
const DISCLAIMER = "재미와 응원을 위한 카드 · 미래를 예언하지 않아요";
const REVIEW_STATUSES = ["draft", "teacher-reviewed"];

export const LIMITS = {
  title: [2, 14],
  message: [30, 90],
  action: [4, 40],
  question: [6, 50],
  timeMin: [1, 30],
  perCategory: 12,
  total: 48,
  seasonTotal: 12,
  maxSentence: 60,
  packTitle: [1, 20],
  packDescription: [1, 90],
};

const ID_PATTERN = /^(start|focus|rest|connect)-\d{2}$/;
const PACK_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

export function charLength(text) {
  return [...text].length;
}

export function normalizeForBanned(text) {
  return text.toLowerCase().replace(/\s+/g, "");
}

function normalizeText(text) {
  return text.replace(/\s+/g, " ").trim();
}

function hasRepeatedWord(text) {
  return /(\S{2,})(?:\s+\1)+/u.test(text);
}

export function validateContent(pack, bannedWords) {
  const errors = [];
  const push = (message) => errors.push(message);
  const words = bannedWords
    .filter((word) => typeof word === "string" && word.trim().length > 0)
    .map((word) => ({ raw: word, normalized: normalizeForBanned(word) }));

  const checkBanned = (label, text) => {
    if (typeof text !== "string") return;
    const normalized = normalizeForBanned(text);
    for (const word of words) {
      if (normalized.includes(word.normalized)) push(`${label}: 금지어 "${word.raw}" 포함`);
    }
  };

  if (!pack || typeof pack !== "object" || Array.isArray(pack)) {
    return ["카드팩이 JSON 객체가 아닙니다."];
  }
  if (pack.version !== 1) push(`version은 1이어야 합니다 (현재 ${String(pack.version)}).`);
  if (typeof pack.id !== "string" || !PACK_ID_PATTERN.test(pack.id)) {
    push(`id는 소문자·숫자·하이픈으로 된 팩 ID여야 합니다 (현재 ${String(pack.id)}).`);
  }
  const isSeason = pack.kind === "season";
  if (pack.kind !== "base" && pack.kind !== "season") {
    push(`kind는 "base" 또는 "season"이어야 합니다 (현재 ${String(pack.kind)}).`);
  }
  for (const field of ["title", "description"]) {
    const value = pack[field];
    const [min, max] = LIMITS[field === "title" ? "packTitle" : "packDescription"];
    if (typeof value !== "string") {
      push(`${field}는 문자열이어야 합니다.`);
      continue;
    }
    const length = charLength(value);
    if (length < min || length > max) push(`${field} 길이 ${length}자 (허용 ${min}~${max}자)`);
    checkBanned(field, value);
  }
  if (pack.disclaimer !== DISCLAIMER) push(`disclaimer는 "${DISCLAIMER}"와 정확히 같아야 합니다.`);

  if (!pack.categories || typeof pack.categories !== "object" || Array.isArray(pack.categories)) {
    push("categories 객체가 없습니다.");
  } else {
    for (const category of CATEGORIES) {
      const meta = pack.categories[category];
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
      if (meta.symbol !== SYMBOLS[category]) {
        push(`categories.${category}.symbol은 "${SYMBOLS[category]}"여야 합니다.`);
      }
      if (typeof meta.intro !== "string" || meta.intro.trim().length === 0) {
        push(`categories.${category}.intro가 비어 있습니다.`);
      } else {
        checkBanned(`categories.${category}.intro`, meta.intro);
      }
    }
    for (const key of Object.keys(pack.categories)) {
      if (!CATEGORIES.includes(key)) push(`알 수 없는 분류 categories.${key}`);
    }
  }

  if (!Array.isArray(pack.cards)) {
    push("cards 배열이 없습니다.");
    return errors;
  }
  const expectedTotal = isSeason ? LIMITS.seasonTotal : LIMITS.total;
  if (pack.cards.length !== expectedTotal) {
    push(
      isSeason
        ? `계절 팩 카드는 정확히 ${expectedTotal}장이어야 합니다 (현재 ${pack.cards.length}장).`
        : `카드는 정확히 ${expectedTotal}장이어야 합니다 (현재 ${pack.cards.length}장).`,
    );
  }

  const seenIds = new Set();
  const seenMessages = new Map();
  const seenQuestions = new Map();
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));

  pack.cards.forEach((card, index) => {
    const where = card && typeof card.id === "string" ? card.id : `cards[${index}]`;
    if (!card || typeof card !== "object" || Array.isArray(card)) {
      push(`${where}: 카드 객체가 아닙니다.`);
      return;
    }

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

    if (!CATEGORIES.includes(card.category)) {
      push(`${where}: 알 수 없는 category "${String(card.category)}"`);
    } else {
      counts[card.category] += 1;
      if (typeof card.id === "string" && !card.id.startsWith(`${card.category}-`)) {
        push(`${where}: id가 category "${card.category}"와 맞지 않습니다.`);
      }
      if (card.symbol !== SYMBOLS[card.category]) {
        push(`${where}: symbol은 "${SYMBOLS[card.category]}"여야 합니다.`);
      }
    }

    if ("review" in card && card.review !== undefined && !REVIEW_STATUSES.includes(card.review)) {
      push(`${where}: review는 "draft" 또는 "teacher-reviewed"여야 합니다.`);
    }

    for (const field of ["title", "message", "action", "question"]) {
      if (typeof card[field] === "string") {
        const length = charLength(card[field]);
        const [min, max] = LIMITS[field];
        if (length < min || length > max) {
          push(`${where}: ${field} 길이 ${length}자 (허용 ${min}~${max}자) — "${card[field]}"`);
        }
        if (/[\r\n]/.test(card[field])) push(`${where}: ${field}에 줄바꿈이 있습니다.`);
        if (hasRepeatedWord(card[field])) {
          push(`${where}: ${field}에 같은 표현이 연달아 반복됩니다 — "${card[field]}"`);
        }
        checkBanned(`${where}.${field}`, card[field]);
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
        if (charLength(sentence) > LIMITS.maxSentence) {
          push(
            `${where}: message 문장이 너무 깁니다 (${charLength(sentence)}자, 최대 ${LIMITS.maxSentence}자) — "${sentence}"`,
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

    if (card.timeMin !== undefined) {
      if (!Number.isInteger(card.timeMin) || card.timeMin < LIMITS.timeMin[0] || card.timeMin > LIMITS.timeMin[1]) {
        push(`${where}: timeMin은 ${LIMITS.timeMin[0]}~${LIMITS.timeMin[1]} 정수여야 합니다 (현재 ${String(card.timeMin)}).`);
      }
    }
  });

  for (const category of CATEGORIES) {
    if (isSeason) {
      if (counts[category] > LIMITS.perCategory) {
        push(`계절 팩의 분류 "${category}"는 최대 ${LIMITS.perCategory}장입니다 (현재 ${counts[category]}장).`);
      }
    } else if (counts[category] !== LIMITS.perCategory) {
      push(`분류 "${category}"는 ${LIMITS.perCategory}장이어야 합니다 (현재 ${counts[category]}장).`);
    }
  }

  return errors;
}

function packFiles() {
  const files = [{ file: resolve(here, "../src/data/cards.json"), kind: "base" }];
  const packsDir = resolve(here, "../src/data/packs");
  if (existsSync(packsDir)) {
    for (const name of readdirSync(packsDir).filter((f) => f.endsWith(".json")).sort()) {
      files.push({ file: resolve(packsDir, name), kind: "season" });
    }
  }
  return files;
}

function main() {
  const requireReviewed = process.argv.includes("--require-reviewed");
  let banned;
  try {
    banned = JSON.parse(readFileSync(resolve(here, "banned-words.json"), "utf8"));
  } catch (error) {
    console.error("금지어 파일을 읽지 못했습니다:", error.message);
    process.exit(1);
  }
  if (!Array.isArray(banned)) {
    console.error("scripts/banned-words.json 은 문자열 배열이어야 합니다.");
    process.exit(1);
  }

  const allErrors = [];
  const seenPackIds = new Map();
  const lines = [];
  let totalCards = 0;
  let draftCards = 0;
  let reviewedCards = 0;

  for (const { file, kind } of packFiles()) {
    let pack;
    try {
      pack = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      allErrors.push(`${file}: JSON을 읽지 못했습니다 — ${error.message}`);
      continue;
    }
    const errors = validateContent(pack, banned);
    if (pack && typeof pack.id === "string") {
      if (seenPackIds.has(pack.id)) allErrors.push(`팩 id 중복: "${pack.id}" (${seenPackIds.get(pack.id)}와 ${file})`);
      seenPackIds.set(pack.id, file);
      if (kind === "base" && pack.kind !== "base") errors.push("기본 팩 파일은 kind가 base여야 합니다.");
      if (kind === "season" && pack.kind !== "season") errors.push("계절 팩 파일은 kind가 season이어야 합니다.");
    }
    for (const error of errors) allErrors.push(`[${pack?.id ?? file}] ${error}`);

    const cards = Array.isArray(pack?.cards) ? pack.cards : [];
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
    for (const card of cards) {
      if (card && CATEGORIES.includes(card.category)) counts[card.category] += 1;
      if (card?.review === "teacher-reviewed") reviewedCards += 1;
      else {
        draftCards += 1;
        if (requireReviewed) {
          allErrors.push(`[${pack?.id ?? file}] ${card?.id ?? "?"}: 아직 교사 검수 전(draft)입니다.`);
        }
      }
    }
    totalCards += cards.length;
    lines.push(
      `  · [${pack?.id ?? "?"}] ${pack?.title ?? "?"}: ${cards.length}장 (${CATEGORIES.map((c) => `${pack?.categories?.[c]?.label ?? c} ${counts[c]}`).join(" · ")})`,
    );
  }

  if (allErrors.length > 0) {
    console.error(`카드 검증 실패 — ${allErrors.length}건`);
    for (const error of allErrors) console.error(`  - ${error}`);
    process.exit(1);
  }

  console.log(
    `카드 검증 통과: 팩 ${seenPackIds.size}개 · 카드 ${totalCards}장 · 금지어 ${banned.length}개 0건 · 검수 상태 교사 검수 ${reviewedCards} / 초안 ${draftCards}`,
  );
  for (const line of lines) console.log(line);
  if (!requireReviewed && draftCards > 0) {
    console.log("  (교사 검수를 마친 카드만 배포하려면: npm run validate:cards -- --require-reviewed)");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}

export { CATEGORIES, SYMBOLS, DISCLAIMER };
