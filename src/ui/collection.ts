import type { View, ViewContext } from "../app/view-context";
import { hashForRoute } from "../app/router";
import {
  categoryTotals,
  collectionCount,
  countByCategory,
  filterCards,
} from "../domain/collection";
import type { CollectionFilter } from "../domain/collection";
import { CATEGORIES } from "../domain/types";
import type { Category, DrawMap, FortuneCard } from "../domain/types";
import { createCardFace } from "./card-face";
import { saveCardAsPng } from "./card-image";
import { h } from "./dom";
import { categoryIcon, icon } from "./icons";

function latestDrawDate(draws: DrawMap, cardId: string): string | null {
  let latest: string | null = null;
  for (const [date, id] of Object.entries(draws)) {
    if (id === cardId && (latest === null || date > latest)) latest = date;
  }
  return latest;
}

function buildFilterButton(
  key: CollectionFilter,
  label: string,
  countText: string,
  active: boolean,
  iconName: Category | "all",
  onSelect: (key: CollectionFilter) => void,
): HTMLButtonElement {
  return h(
    "button",
    {
      type: "button",
      class: `filter-btn${active ? " is-active" : ""}`,
      "aria-pressed": active ? "true" : "false",
      "data-testid": `filter-${key}`,
      "data-focus-key": `filter-${key}`,
      ...(iconName !== "all" ? { "data-category": iconName } : {}),
      onclick: () => onSelect(key),
    },
    iconName === "all" ? icon("grid") : categoryIcon(iconName),
    h("span", { class: "filter-btn__label" }, label),
    h("span", { class: "filter-btn__count" }, countText),
  );
}

function openCollectionDialog(card: FortuneCard, ctx: ViewContext): { dialog: HTMLDialogElement; afterMount: () => void } {
  const state = ctx.store.getState();
  const { pack, today } = state;
  const titleId = `collection-card-title-${card.id}`;

  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    ctx.ui.openCardId = null;
    ctx.ui.focusRequest = `tile-${card.id}`;
    ctx.rerender();
  };

  const saveStatus = h("p", { class: "save-status", role: "status", "data-testid": "dialog-save-status" });
  let saving = false;
  const saveButton = h(
    "button",
    {
      type: "button",
      class: "btn",
      "data-testid": "dialog-save-png",
      "data-focus-key": "dialog-save-png",
      onclick: async () => {
        if (saving) return;
        saving = true;
        saveButton.disabled = true;
        saveStatus.classList.remove("is-error");
        saveStatus.textContent = "카드 이미지를 만드는 중이에요…";
        try {
          const date = latestDrawDate(state.draws, card.id) ?? today;
          const filename = await saveCardAsPng({ card, pack, date, kind: "card" });
          saveStatus.textContent = `카드 이미지를 저장했어요. (${filename})`;
        } catch {
          saveStatus.classList.add("is-error");
          saveStatus.textContent =
            "이미지를 저장하지 못했어요. 브라우저의 다운로드 권한을 확인하거나 화면을 캡처해 주세요.";
        } finally {
          saving = false;
          saveButton.disabled = false;
        }
      },
    },
    icon("image"),
    h("span", null, "카드 이미지 저장"),
    h("span", { class: "btn__meta" }, "PNG"),
  );

  const closeButton = h(
    "button",
    {
      type: "button",
      class: "icon-btn dialog__close",
      "aria-label": "닫기",
      autofocus: true,
      "data-testid": "collection-dialog-close",
      onclick: close,
    },
    icon("close"),
  );

  const dialog = h(
    "dialog",
    {
      class: "dialog card-dialog",
      "data-testid": "collection-dialog",
      "aria-labelledby": titleId,
    },
    h(
      "div",
      { class: "dialog__bar" },
      h("p", { class: "folio" }, "도감에서 다시 보기"),
      closeButton,
    ),
    h(
      "div",
      { class: "dialog__body" },
      createCardFace(card, pack, {
        headingLevel: 2,
        idPrefix: "collection-card",
      }),
      h(
        "div",
        { class: "dialog__actions" },
        saveButton,
        h(
          "button",
          { type: "button", class: "btn btn--ghost", onclick: close },
          h("span", null, "닫기"),
        ),
      ),
      saveStatus,
    ),
  );

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });

  return {
    dialog,
    afterMount: () => {
      if (!dialog.open) dialog.showModal();
    },
  };
}

export const collectionView: View = (ctx) => {
  const state = ctx.store.getState();
  const { pack } = state;
  const totalMet = collectionCount(state.collection, pack.cards);
  const totalCards = pack.cards.length;
  const counts = countByCategory(state.collection, pack);
  const totals = categoryTotals(pack);
  const owned = new Set(state.collection);
  const visibleCategories = CATEGORIES.filter((category) => totals[category] > 0);
  let filter = ctx.ui.collectionFilter;
  if (filter !== "all" && totals[filter] === 0) {
    filter = "all";
    ctx.ui.collectionFilter = "all";
  }
  const visibleCards = filterCards(pack.cards, filter);
  const completed = totalCards > 0 && totalMet === totalCards;

  const selectFilter = (key: CollectionFilter) => {
    ctx.ui.collectionFilter = key;
    ctx.rerender();
  };

  const filters = h(
    "div",
    { class: "filter-row", role: "group", "aria-label": "카드 분류 필터" },
    buildFilterButton("all", "전체", `${totalMet}/${totalCards}`, filter === "all", "all", selectFilter),
    visibleCategories.map((category) =>
      buildFilterButton(
        category,
        pack.categories[category].label,
        `${counts[category]}/${totals[category]}`,
        filter === category,
        category,
        selectFilter,
      ),
    ),
  );

  const grid = h(
    "ul",
    { class: "collection-grid", "data-testid": "collection-grid" },
    visibleCards.map((card) => {
      const meta = pack.categories[card.category];
      if (owned.has(card.id)) {
        return h(
          "li",
          { class: "collection-cell" },
          h(
            "button",
            {
              type: "button",
              class: "tile tile--owned",
              "data-category": card.category,
              "data-testid": `tile-${card.id}`,
              "data-focus-key": `tile-${card.id}`,
              onclick: () => {
                ctx.ui.openCardId = card.id;
                ctx.rerender();
              },
            },
            h("span", { class: "tile__icon", "aria-hidden": "true" }, categoryIcon(card.category)),
            h("span", { class: "tile__category" }, meta.label),
            h("span", { class: "tile__title" }, card.title),
            h("span", { class: "tile__stamp" }, icon("check"), "만남"),
            h("span", { class: "sr-only" }, " 카드 다시 보기"),
          ),
        );
      }
      return h(
        "li",
        { class: "collection-cell" },
        h(
          "div",
          {
            class: "tile tile--locked",
            "data-testid": "locked-tile",
            role: "img",
            "aria-label": "잠긴 카드 — 아직 만나지 않은 카드",
          },
          h("span", { class: "tile__lock", "aria-hidden": "true" }, icon("lock")),
          h("span", { class: "tile__locked-text" }, "아직 만나지 않은 카드"),
        ),
      );
    }),
  );

  const root = h(
    "div",
    { class: "view view--collection" },
    h(
      "div",
      { class: "view-bar" },
      h(
        "a",
        { class: "text-link", href: hashForRoute("home"), "data-testid": "collection-home-link" },
        icon("arrow-left"),
        h("span", null, "홈으로"),
      ),
      h(
        "span",
        { class: "view-bar__progress" },
        h("strong", { "data-testid": "collection-progress" }, `${totalMet} / ${totalCards}`),
        h("span", { class: "cycle-chip", "data-testid": "collection-cycle" }, `${state.deck?.cycle ?? 1}바퀴째`),
      ),
    ),
    h(
      "div",
      { class: "page-head" },
      h("p", { class: "folio" }, `${pack.title} · ${totalCards}장의 공부 부적`),
      h(
        "h1",
        { class: "display display--lg", "data-page-focus": "", tabindex: -1 },
        "카드 도감",
      ),
      h(
        "p",
        { class: "page-sub" },
        "만난 카드는 분류와 제목을 다시 볼 수 있어요. 아직 만나지 못한 카드는 잠긴 실루엣으로 남아요.",
      ),
    ),
    completed
      ? h(
          "p",
          { class: "collection-complete", "data-testid": "collection-complete", role: "status" },
          icon("sparkle"),
          h("span", null, `「${pack.title}」 팩의 카드 ${totalCards}장을 모두 모았어요!`),
        )
      : null,
    h(
      "div",
      { class: "collection-toolbar" },
      filters,
      h(
        "div",
        { class: "collection-tools" },
        h(
          "a",
          {
            class: "btn btn--sm",
            href: hashForRoute("print"),
            "data-testid": "print-sheet-link",
            "data-focus-key": "print-sheet-link",
          },
          icon("printer"),
          h("span", null, "미니 카드 인쇄"),
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn btn--sm",
            "data-testid": "collection-print",
            "data-focus-key": "collection-print",
            onclick: () => window.print(),
          },
          icon("printer"),
          h("span", null, "도감 인쇄"),
        ),
      ),
    ),
    grid,
    h(
      "p",
      { class: "collection-footnote" },
      icon("info"),
      h(
        "span",
        null,
        `이 팩의 카드 ${totalCards}장을 모두 만나면 덱을 새로 섞어 다음 바퀴를 시작해요. 뽑은 카드는 도감에서 다시 볼 수 있고, 다시 뽑기는 없어요.`,
      ),
    ),
  );

  if (ctx.ui.openCardId) {
    const opened = state.pack.cards.find((card) => card.id === ctx.ui.openCardId);
    if (opened) {
      const { dialog, afterMount } = openCollectionDialog(opened, ctx);
      root.append(dialog);
      return { el: root, afterMount };
    }
  }

  return { el: root };
};
