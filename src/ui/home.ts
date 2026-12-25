import type { View, ViewContext } from "../app/view-context";
import { hashForRoute } from "../app/router";
import { categoryTotals, collectionCount, countByCategory } from "../domain/collection";
import { formatFolioDate, formatKoreanDate } from "../domain/date";
import { CATEGORIES } from "../domain/types";
import type { FortuneCard } from "../domain/types";
import { categoryBadge } from "./card-face";
import { h } from "./dom";
import { categoryIcon, icon, packIcon } from "./icons";
import { createRecallBanner, createRecallFeedback } from "./recall-banner";

function createDeckVisual(): HTMLElement {
  const glyph = (name: "sprout" | "lamp" | "wave" | "bridge", position: string) =>
    h("span", { class: `deck__glyph deck__glyph--${position}` }, icon(name));

  return h(
    "div",
    { class: "deck", "aria-hidden": "true" },
    h("div", { class: "deck__card deck__under deck__under--a" }),
    h("div", { class: "deck__card deck__under deck__under--b" }),
    h(
      "div",
      { class: "deck__card deck__front" },
      h("span", { class: "deck__frame" }),
      h("span", { class: "deck__corner deck__corner--tl" }, icon("sparkle")),
      h("span", { class: "deck__corner deck__corner--br" }, icon("sparkle")),
      h(
        "div",
        { class: "deck__emblem" },
        glyph("sprout", "tl"),
        glyph("lamp", "tr"),
        h("span", { class: "deck__glyph deck__glyph--center" }, icon("sparkle")),
        glyph("wave", "bl"),
        glyph("bridge", "br"),
      ),
      h("span", { class: "deck__name" }, "오늘의 카드"),
      h("span", { class: "deck__tap" }, "한 장 뒤집어 보세요"),
    ),
  );
}

function createTodayTicket(card: FortuneCard, ctx: ViewContext): HTMLElement {
  const { pack, today } = ctx.store.getState();
  return h(
    "div",
    { class: "today-ticket", "data-category": card.category, "data-testid": "drawn-summary" },
    h("span", { class: "today-ticket__tape", "aria-hidden": "true" }),
    h(
      "div",
      { class: "today-ticket__top" },
      categoryBadge(pack, card.category),
      h("span", { class: "time-chip", "data-testid": "ticket-time" }, icon("clock"), `약 ${card.timeMin}분`),
    ),
    h("p", { class: "folio today-ticket__folio" }, `오늘의 카드 · ${formatFolioDate(today)}`),
    h("h2", { class: "today-ticket__title", "data-testid": "ticket-title" }, card.title),
    h(
      "p",
      { class: "today-ticket__mission" },
      h("span", { class: "today-ticket__mission-label" }, "오늘의 미션"),
      h("span", { class: "today-ticket__mission-text" }, card.action),
    ),
    h("p", { class: "today-ticket__note" }, "오늘의 카드는 이미 뽑았어요. 내일 다시 새 카드를 만나요."),
    h(
      "a",
      {
        class: "btn btn--primary btn--block",
        href: hashForRoute("card"),
        "data-testid": "open-today-card",
        "data-focus-key": "open-today-card",
      },
      icon("book"),
      h("span", null, "카드 전체 보기"),
    ),
    h("span", { class: "today-ticket__seal", "aria-hidden": "true" }, "오늘", h("br"), "뽑음"),
  );
}

function createBlockedPanel(block: { packId: string; packTitle: string }, ctx: ViewContext): HTMLElement {
  return h(
    "div",
    { class: "blocked-panel", "data-testid": "draw-blocked" },
    h("span", { class: "blocked-panel__icon", "aria-hidden": "true" }, icon("clock")),
    h("p", { class: "folio blocked-panel__folio" }, "오늘의 카드는 이미 뽑았어요"),
    h(
      "h2",
      { class: "blocked-panel__title" },
      `「${block.packTitle}」 팩에서 오늘 카드를 뽑았어요`,
    ),
    h(
      "p",
      { class: "blocked-panel__text" },
      "하루 한 장은 모든 카드 팩을 합쳐서 지켜요. 이 팩의 첫 카드는 내일 만날 수 있어요.",
    ),
    h(
      "button",
      {
        type: "button",
        class: "btn btn--primary btn--block",
        "data-testid": "blocked-return",
        "data-focus-key": "blocked-return",
        onclick: () => {
          ctx.store.switchPack(block.packId);
        },
      },
      icon("arrow-left"),
      h("span", null, `「${block.packTitle}」 팩으로 돌아가기`),
    ),
  );
}

export const homeView: View = (ctx) => {
  const state = ctx.store.getState();
  const { pack, today } = state;
  const todayCard = ctx.store.todayCard();
  const block = ctx.store.getTodayBlock();
  const recall = ctx.store.getRecall();
  const totalMet = collectionCount(state.collection, pack.cards);
  const totalCards = pack.cards.length;
  const counts = countByCategory(state.collection, pack);
  const totals = categoryTotals(pack);
  const visibleCategories = CATEGORIES.filter((category) => totals[category] > 0);

  const root = h("div", { class: "view view--home" });

  if (recall) root.append(createRecallBanner(recall, ctx));
  else if (ctx.ui.recallFeedback) root.append(createRecallFeedback(ctx.ui.recallFeedback));

  const lead = h(
    "div",
    { class: "home-lead" },
    h("p", { class: "folio", "data-testid": "home-folio" }, formatFolioDate(today)),
    h(
      "h1",
      { class: "display display--xl", id: "home-title", "data-page-focus": "", tabindex: -1 },
      "오늘의 공부 카드",
    ),
    h("p", { class: "home-date", "data-testid": "home-date" }, formatKoreanDate(today)),
    h(
      "p",
      { class: "home-intro" },
      todayCard
        ? "오늘의 카드는 도착했어요. 카드를 읽고 오늘 해 볼 미션 하나를 골라 봐요."
        : block
          ? "오늘은 다른 카드 팩에서 카드를 뽑았어요. 내일부터 이 팩의 카드를 만날 수 있어요."
          : "카드를 한 장 뒤집어 오늘의 미션을 받아 보세요. 하루에 한 장이면 충분해요.",
    ),
    h(
      "p",
      { class: "home-pack", "data-testid": "home-pack" },
      icon(packIcon(pack.id)),
      h("span", { class: "home-pack__name" }, `${pack.title} 팩`),
      h(
        "a",
        {
          class: "text-link home-pack__link",
          href: hashForRoute("settings"),
          "data-testid": "home-pack-link",
          "data-focus-key": "home-pack-link",
        },
        "팩 바꾸기",
      ),
    ),
  );

  const stage = h("div", { class: "home-stage" });
  if (todayCard) {
    stage.append(createTodayTicket(todayCard, ctx));
    stage.append(
      h(
        "p",
        { class: "next-note", "data-testid": "next-card-note" },
        icon("clock"),
        h("span", null, "다음 카드는 내일이에요"),
      ),
    );
  } else if (block) {
    stage.append(createBlockedPanel(block, ctx));
  } else {
    let drawing = false;
    const handleDraw = (event: Event) => {
      if (drawing) return;
      drawing = true;
      const button = event.currentTarget as HTMLButtonElement | null;
      if (button) button.disabled = true;
      const outcome = ctx.store.drawToday();
      if (outcome.card) window.location.hash = hashForRoute("card");
      else drawing = false;
    };
    stage.append(
      createDeckVisual(),
      h(
        "button",
        {
          type: "button",
          class: "btn btn--primary btn--xl btn-pulse",
          "data-testid": "draw-button",
          "data-focus-key": "draw-button",
          "aria-label": "오늘의 카드 뽑기",
          onclick: handleDraw,
        },
        icon("sparkle"),
        h("span", null, "오늘의 카드 뽑기"),
      ),
      h("p", { class: "stage-hint" }, "하루에 한 장, 마음에 드는 때에 눌러요."),
    );
  }

  const hero = h(
    "div",
    { class: "home-hero" },
    h("div", { class: "home-main" }, lead, stage),
    h(
      "aside",
      { class: "home-side", "aria-label": "도감과 우리 반 카드" },
      h(
        "section",
        { class: "panel progress-panel", "aria-labelledby": "home-progress-title" },
        h(
          "div",
          { class: "panel__head" },
          h("h2", { class: "panel__title", id: "home-progress-title" }, icon("grid"), "카드 도감"),
          h("span", { class: "cycle-chip", "data-testid": "home-cycle" }, `${state.deck?.cycle ?? 1}바퀴째`),
        ),
        h(
          "p",
          {
            class: "progress-count",
            "data-testid": "home-progress",
            "aria-label": `도감 ${totalMet} / ${totalCards}`,
          },
          h("span", { class: "progress-count__num" }, String(totalMet)),
          h("span", { class: "progress-count__slash" }, " / "),
          h("span", { class: "progress-count__total" }, String(totalCards)),
        ),
        h("progress", {
          class: "progress",
          max: totalCards,
          value: totalMet,
          "aria-label": `도감 진행 ${totalMet} / ${totalCards}`,
        }),
        h(
          "ul",
          { class: "cat-mini", "aria-label": "분류별 만난 카드" },
          visibleCategories.map((category) =>
            h(
              "li",
              { class: "cat-mini__item", "data-category": category },
              categoryIcon(category),
              h("span", { class: "cat-mini__label" }, pack.categories[category].label),
              h("span", { class: "cat-mini__count" }, `${counts[category]}/${totals[category]}`),
            ),
          ),
        ),
        h(
          "a",
          {
            class: "btn btn--ghost btn--block",
            href: hashForRoute("collection"),
            "data-testid": "home-collection-link",
            "data-focus-key": "home-collection-link",
          },
          icon("grid"),
          h("span", null, "도감 펼쳐 보기"),
        ),
      ),
      h(
        "section",
        { class: "panel class-panel", "aria-labelledby": "home-class-title" },
        h("h2", { class: "panel__title", id: "home-class-title" }, icon("users"), "우리 반 카드"),
        h(
          "p",
          { class: "panel__text" },
          "교실 프로젝터에 띄우는 오늘의 학급 카드예요. 날짜로 정해져 모든 기기에서 같은 카드가 나와요.",
        ),
        h(
          "a",
          {
            class: "btn btn--block",
            href: hashForRoute("class"),
            "data-testid": "home-class-link",
            "data-focus-key": "home-class-link",
          },
          icon("users"),
          h("span", null, "우리 반 카드 보기"),
        ),
      ),
      h("p", { class: "scribble-note", "aria-hidden": "true" }, "한 장이면 충분해요"),
    ),
  );

  root.append(hero);

  return { el: root };
};
