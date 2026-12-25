export type Category = "start" | "focus" | "rest" | "connect";

export type CardSymbol = "sprout" | "lamp" | "wave" | "bridge";

export interface CategoryMeta {
  label: string;
  /** CSS 토큰 이름 (예: "cat-start") */
  color: string;
  symbol: CardSymbol;
  intro: string;
}

export type PackKind = "base" | "season";

export type ReviewStatus = "draft" | "teacher-reviewed";

export interface FortuneCard {
  id: string;
  category: Category;
  symbol: CardSymbol;
  title: string;
  message: string;
  action: string;
  timeMin: number;
  question: string;
  /** 사람이 문구 톤을 검수했는지 (기본값 draft) */
  review?: ReviewStatus;
}

export interface CardPack {
  version: 1;
  /** "base" 또는 계절 팩 ID (예: "exam") */
  id: string;
  kind: PackKind;
  title: string;
  description: string;
  disclaimer: string;
  categories: Record<Category, CategoryMeta>;
  cards: FortuneCard[];
}

export const PACK_KINDS: readonly PackKind[] = ["base", "season"];
export const REVIEW_STATUSES: readonly ReviewStatus[] = ["draft", "teacher-reviewed"];
export const BASE_PACK_CARDS = 48;
export const SEASON_PACK_CARDS = 12;

export interface DeckState {
  cycle: number;
  order: string[];
  nextIndex: number;
}

/** "YYYY-MM-DD" -> cardId (최근 365일) */
export type DrawMap = Record<string, string>;

export type RecallAnswer = "done" | "not-yet" | "skipped";

export interface Intention {
  cardId: string;
  planned: true;
  answer: RecallAnswer | null;
  answeredAt: number | null;
}

export type IntentionsMap = Record<string, Intention>;

export interface ClassCounts {
  date: string;
  count: number;
}

export interface Settings {
  theme: "paper" | "night";
  fontSize: "md" | "lg";
  reducedMotion: boolean;
}

export const CATEGORIES: readonly Category[] = ["start", "focus", "rest", "connect"];

export const CATEGORY_SYMBOL: Record<Category, CardSymbol> = {
  start: "sprout",
  focus: "lamp",
  rest: "wave",
  connect: "bridge",
};

export const RECALL_ANSWERS: readonly RecallAnswer[] = ["done", "not-yet", "skipped"];

export const DEFAULT_SETTINGS: Settings = {
  theme: "paper",
  fontSize: "md",
  reducedMotion: false,
};

export const DISCLAIMER = "재미와 응원을 위한 카드 · 미래를 예언하지 않아요";
