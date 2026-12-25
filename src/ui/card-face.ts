import { h } from "./dom";
import { categoryIcon, icon } from "./icons";
import type { CardPack, Category, FortuneCard } from "../domain/types";

export type CardFaceVariant = "default" | "export" | "projector";

export interface CardFaceOptions {
  variant?: CardFaceVariant;
  headingLevel?: 2 | 3 | 4;
  /** 제목 id의 접두사. 한 화면에 여러 카드가 있을 때 겹치지 않게 한다. */
  idPrefix?: string;
  /** 제목을 프로그래밍 방식으로 포커스할 수 있게 할지 (tabIndex) */
  titleTabIndex?: number;
  /** 라우트 진입 시 포커스를 받을 요소로 표시 */
  pageFocus?: boolean;
}

export function categoryBadge(
  pack: CardPack,
  category: Category,
  withTestId = false,
): HTMLSpanElement {
  return h(
    "span",
    {
      class: "cat-badge",
      "data-category": category,
      ...(withTestId ? { "data-testid": "card-category" } : {}),
    },
    categoryIcon(category),
    h("span", { class: "cat-badge__label" }, pack.categories[category].label),
  );
}

/** 카드 앞면. 오늘의 카드·도감 상세·우리 반 카드·PNG 저장에서 함께 쓴다. */
export function createCardFace(
  card: FortuneCard,
  pack: CardPack,
  options: CardFaceOptions = {},
): HTMLElement {
  const {
    variant = "default",
    headingLevel = 2,
    idPrefix = "card",
    titleTabIndex,
    pageFocus = false,
  } = options;

  const titleId = `${idPrefix}-title-${card.id}`;
  const title = h(
    `h${headingLevel}` as "h2" | "h3" | "h4",
    {
      class: "card-face__title",
      id: titleId,
      "data-testid": "card-title",
      ...(titleTabIndex !== undefined ? { tabindex: titleTabIndex } : {}),
      ...(pageFocus ? { "data-page-focus": "" } : {}),
    },
    card.title,
  );

  return h(
    "article",
    {
      class: `card-face card-face--${variant}`,
      "data-category": card.category,
      "data-card-id": card.id,
      "data-testid": "card-face",
      "aria-labelledby": titleId,
    },
    h("span", { class: "card-face__dots", "aria-hidden": "true" }),
    h("span", { class: "card-face__tape", "aria-hidden": "true" }),
    h(
      "div",
      { class: "card-face__top" },
      categoryBadge(pack, card.category, true),
      h(
        "span",
        { class: "time-chip", "data-testid": "card-time" },
        icon("clock"),
        h("span", null, `약 ${card.timeMin}분`),
      ),
    ),
    title,
    h("p", { class: "card-face__message", "data-testid": "card-message" }, card.message),
    h("div", { class: "card-face__rule", "aria-hidden": "true" }),
    h(
      "section",
      { class: "card-face__section card-face__section--mission" },
      h(
        "p",
        { class: "card-face__label" },
        icon("check"),
        h("span", null, "오늘의 미션"),
      ),
      h("p", { class: "card-face__action", "data-testid": "card-action" }, card.action),
    ),
    h(
      "section",
      { class: "card-face__section card-face__section--question" },
      h(
        "p",
        { class: "card-face__label" },
        icon("question"),
        h("span", null, "생각해 보기"),
      ),
      h("p", { class: "card-face__question", "data-testid": "card-question" }, card.question),
    ),
    h(
      "div",
      { class: "card-face__foot" },
      h(
        "p",
        { class: "card-face__disclaimer", "data-testid": "card-disclaimer" },
        pack.disclaimer,
      ),
      h("span", { class: "card-face__seal", "aria-hidden": "true" }, "오늘의", h("br"), "부적"),
    ),
  );
}
