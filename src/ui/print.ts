import type { View } from "../app/view-context";
import { hashForRoute } from "../app/router";
import type { FortuneCard } from "../domain/types";
import { categoryBadge } from "./card-face";
import { h } from "./dom";
import { icon } from "./icons";

export const CARDS_PER_SHEET = 8;

export const printView: View = (ctx) => {
  const { pack } = ctx.store.getState();
  const cards = pack.cards;
  const pages: FortuneCard[][] = [];
  for (let index = 0; index < cards.length; index += CARDS_PER_SHEET) {
    pages.push(cards.slice(index, index + CARDS_PER_SHEET));
  }
  if (pages.length === 0) pages.push([]);

  const root = h(
    "div",
    { class: "view view--print" },
    h(
      "div",
      { class: "view-bar print-hide" },
      h(
        "a",
        { class: "text-link", href: hashForRoute("collection"), "data-testid": "print-back-link" },
        icon("arrow-left"),
        h("span", null, "도감으로"),
      ),
      h("span", { class: "folio" }, `${pack.title} · 미니 카드 인쇄`),
    ),
    h(
      "div",
      { class: "page-head print-hide" },
      h("p", { class: "folio" }, "A4 한 장에 8장씩 접이식"),
      h(
        "h1",
        { class: "display display--lg", "data-page-focus": "", tabindex: -1 },
        "미니 카드 인쇄",
      ),
      h(
        "p",
        { class: "page-sub" },
        "A4 한 장에 8장씩, 접어서 뽑기 상자에 넣을 수 있는 미니 카드예요. 인쇄 버튼을 누르고 용지 크기를 A4로 골라 주세요. 밤 테마에서도 인쇄는 밝은 종이 테마로 나와요.",
      ),
    ),
    h(
      "div",
      { class: "print-toolbar print-hide" },
      h(
        "button",
        {
          type: "button",
          class: "btn btn--primary",
          "data-testid": "print-sheet-print",
          "data-focus-key": "print-sheet-print",
          onclick: () => window.print(),
        },
        icon("printer"),
        h("span", null, "미니 카드 인쇄하기"),
      ),
      h(
        "p",
        { class: "print-toolbar__summary", "data-testid": "print-sheet-summary" },
        `${pack.title} · 카드 ${cards.length}장 · A4 ${pages.length}쪽`,
      ),
    ),
    h(
      "div",
      { class: "print-sheets", "data-testid": "print-sheets" },
      pages.map((pageCards, pageIndex) =>
        h(
          "section",
          {
            class: "print-sheet",
            "data-testid": "print-sheet-page",
            "aria-label": `${pageIndex + 1}쪽 (${pageCards.length}장)`,
          },
          h(
            "div",
            { class: "print-sheet__grid" },
            pageCards.map((card) =>
              h(
                "article",
                {
                  class: "mini-card",
                  "data-category": card.category,
                  "data-testid": "mini-card",
                  "aria-label": `${pack.categories[card.category].label} 분류, ${card.title}`,
                },
                h(
                  "div",
                  { class: "mini-card__top" },
                  categoryBadge(pack, card.category),
                  h("span", { class: "mini-card__time" }, `약 ${card.timeMin}분`),
                ),
                h("h2", { class: "mini-card__title" }, card.title),
                h(
                  "p",
                  { class: "mini-card__mission" },
                  h("span", { class: "mini-card__label" }, "오늘의 미션"),
                  card.action,
                ),
                h(
                  "p",
                  { class: "mini-card__question" },
                  h("span", { class: "mini-card__label" }, "생각해 보기"),
                  card.question,
                ),
                h("p", { class: "mini-card__disclaimer" }, pack.disclaimer),
                h("span", { class: "mini-card__fold", "aria-hidden": "true" }, "접는 선"),
              ),
            ),
          ),
        ),
      ),
    ),
  );

  return { el: root };
};
