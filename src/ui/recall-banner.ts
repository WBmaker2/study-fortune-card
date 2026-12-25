import type { ViewContext } from "../app/view-context";
import { formatShortKoreanDate } from "../domain/date";
import { recallResponse } from "../domain/intention";
import type { RecallCandidate } from "../domain/intention";
import type { RecallAnswer } from "../domain/types";
import { categoryBadge } from "./card-face";
import { h } from "./dom";
import { icon } from "./icons";

/** 어제 `해볼래요`를 누른 카드가 있으면 홈 상단에 회고 배너를 보여 준다. */
export function createRecallBanner(candidate: RecallCandidate, ctx: ViewContext): HTMLElement {
  const pack = ctx.store.getState().pack;

  const answer = (value: RecallAnswer) => {
    ctx.ui.recallFeedback = recallResponse(value);
    ctx.ui.focusRequest = "recall-feedback";
    const ok = ctx.store.answerRecall(candidate.date, value);
    if (!ok) {
      ctx.ui.recallFeedback = null;
      ctx.ui.focusRequest = null;
      ctx.rerender();
    }
  };

  const button = (value: RecallAnswer, label: string, variant: string) =>
    h(
      "button",
      {
        type: "button",
        class: `btn ${variant}`,
        "data-testid": `recall-${value}`,
        "data-focus-key": `recall-${value}`,
        onclick: () => answer(value),
      },
      label,
    );

  return h(
    "section",
    {
      class: "recall-banner",
      "data-testid": "recall-banner",
      "aria-labelledby": "recall-title",
    },
    h(
      "div",
      { class: "recall-banner__head" },
      categoryBadge(pack, candidate.card.category),
      h("span", { class: "folio" }, `어제의 미션 · ${formatShortKoreanDate(candidate.date)}`),
    ),
    h("h2", { class: "recall-banner__title", id: "recall-title" }, "어제 미션 해봤어요?"),
    h(
      "p",
      { class: "recall-banner__card" },
      h("strong", null, `「${candidate.card.title}」`),
      ` ${candidate.card.action}`,
    ),
    h("p", { class: "recall-banner__hint" }, "어떤 답이든 괜찮아요. 한 번만 가볍게 알려 주세요."),
    h(
      "div",
      { class: "recall-banner__actions" },
      button("done", "했어요", "btn--primary"),
      button("not-yet", "아직이에요", "btn--ghost"),
      button("skipped", "건너뛰기", "btn--ghost"),
    ),
  );
}

/** 회고에 답한 직후 보여 주는 부드러운 응답. 다음 화면 이동 시 사라진다. */
export function createRecallFeedback(message: string): HTMLElement {
  return h(
    "div",
    {
      class: "recall-banner recall-banner--done",
      "data-testid": "recall-feedback",
      role: "status",
      tabindex: -1,
      "data-focus-key": "recall-feedback",
    },
    h("span", { class: "recall-banner__icon", "aria-hidden": "true" }, icon("check")),
    h("p", { class: "recall-banner__done-text" }, message),
  );
}
