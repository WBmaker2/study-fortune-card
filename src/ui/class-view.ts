import type { View } from "../app/view-context";
import { hashForRoute } from "../app/router";
import { formatKoreanDate, formatShortKoreanDate } from "../domain/date";
import { createCardFace, categoryBadge } from "./card-face";
import { saveCardAsPng } from "./card-image";
import { classTimer } from "./class-timer";
import { h } from "./dom";
import { icon } from "./icons";
import type { IconName } from "./icons";

export const classView: View = (ctx) => {
  const state = ctx.store.getState();
  const { pack, today } = state;
  const card = ctx.store.getClassCard();
  const count = state.classCounts.count;
  const questionOnly = ctx.ui.classQuestionOnly;

  const status = h("p", { class: "save-status", role: "status", "data-testid": "class-status" });

  const fullscreenButton = h(
    "button",
    {
      type: "button",
      class: "btn btn--sm",
      "data-testid": "class-fullscreen",
      "data-focus-key": "class-fullscreen",
      onclick: async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await document.documentElement.requestFullscreen();
          status.classList.remove("is-error");
          status.textContent = "";
        } catch {
          status.classList.add("is-error");
          status.textContent =
            "이 브라우저에서는 전체 화면을 켤 수 없어요. 브라우저 메뉴의 전체 화면을 이용해 주세요.";
        }
      },
    },
    icon("fullscreen"),
    h("span", null, document.fullscreenElement ? "전체 화면 끄기" : "전체 화면"),
  );

  let saving = false;
  const saveButton = h(
    "button",
    {
      type: "button",
      class: "btn btn--sm",
      "data-testid": "class-save-png",
      "data-focus-key": "class-save-png",
      onclick: async () => {
        if (saving) return;
        saving = true;
        saveButton.disabled = true;
        status.classList.remove("is-error");
        status.textContent = "카드 이미지를 만드는 중이에요…";
        try {
          const filename = await saveCardAsPng({ card, pack, date: today, kind: "class" });
          status.textContent = `우리 반 카드 이미지를 저장했어요. (${filename})`;
        } catch {
          status.classList.add("is-error");
          status.textContent =
            "이미지를 저장하지 못했어요. 브라우저의 다운로드 권한을 확인하거나 화면을 캡처해 주세요.";
        } finally {
          saving = false;
          saveButton.disabled = false;
        }
      },
    },
    icon("download"),
    h("span", null, "이 카드 이미지 저장"),
    h("span", { class: "btn__meta" }, "PNG"),
  );

  const printButton = h(
    "button",
    {
      type: "button",
      class: "btn btn--sm",
      "data-testid": "class-print",
      "data-focus-key": "class-print",
      onclick: () => window.print(),
    },
    icon("printer"),
    h("span", null, "인쇄하기"),
  );

  const questionButton = h(
    "button",
    {
      type: "button",
      class: `btn btn--sm${questionOnly ? " is-on" : ""}`,
      "aria-pressed": questionOnly ? "true" : "false",
      "data-testid": "class-question-toggle",
      "data-focus-key": "class-question-toggle",
      onclick: () => {
        ctx.ui.classQuestionOnly = !ctx.ui.classQuestionOnly;
        ctx.ui.focusRequest = "class-question-toggle";
        ctx.rerender();
      },
    },
    icon("question"),
    h("span", null, "질문 크게 보기"),
  );

  let mainStage: HTMLElement;
  let timerDisplay: HTMLOutputElement | null = null;
  let timerStatus: HTMLParagraphElement | null = null;

  if (questionOnly) {
    const snap = classTimer.snapshot();
    timerDisplay = h(
      "output",
      {
        class: "class-timer__display",
        "data-testid": "class-timer-display",
        "aria-label": `남은 시간 ${snap.display}`,
      },
      snap.display,
    );
    timerStatus = h(
      "p",
      {
        class: "class-timer__status",
        role: "status",
        "data-testid": "class-timer-status",
        "data-was-finished": snap.finished ? "true" : "false",
      },
      snap.finished ? "시간이 다 됐어요. 이야기를 나눠 봐요." : "",
    );

    const timerButton = (
      testId: string,
      label: string,
      iconName: IconName,
      onClick: () => void,
      options: { pressed?: boolean; extraClass?: string } = {},
    ) =>
      h(
        "button",
        {
          type: "button",
          class: `btn btn--sm${options.extraClass ? ` ${options.extraClass}` : ""}${options.pressed ? " is-on" : ""}`,
          "data-testid": testId,
          "data-focus-key": testId,
          ...(options.pressed !== undefined ? { "aria-pressed": options.pressed ? "true" : "false" } : {}),
          onclick: onClick,
        },
        icon(iconName),
        h("span", null, label),
      );

    const toggleLabel =
      snap.phase === "running"
        ? "일시정지"
        : snap.finished
          ? "다시 시작"
          : snap.phase === "paused"
            ? "계속하기"
            : "시작";

    const timerPanel = h(
      "div",
      { class: "class-timer", "data-testid": "class-timer" },
      h(
        "div",
        { class: "class-timer__head" },
        h("p", { class: "class-timer__title" }, icon("timer"), h("span", null, "이야기 타이머")),
        timerDisplay,
      ),
      h(
        "div",
        { class: "class-timer__controls", role: "group", "aria-label": "이야기 타이머 조절" },
        timerButton("class-timer-1", "1분", "timer", () => {
          classTimer.set(60);
          ctx.rerender();
        }, { pressed: snap.durationSec === 60 }),
        timerButton("class-timer-3", "3분", "timer", () => {
          classTimer.set(180);
          ctx.rerender();
        }, { pressed: snap.durationSec === 180 }),
        timerButton(
          "class-timer-toggle",
          toggleLabel,
          snap.phase === "running" ? "pause" : "play",
          () => {
            classTimer.toggle();
            ctx.rerender();
          },
          { extraClass: "btn--primary" },
        ),
        timerButton("class-timer-reset", "초기화", "refresh", () => {
          classTimer.reset();
          ctx.rerender();
        }),
      ),
      timerStatus,
    );

    mainStage = h(
      "section",
      {
        class: "class-question",
        "data-category": card.category,
        "data-testid": "class-question-big",
        "aria-labelledby": "class-question-text",
      },
      h(
        "div",
        { class: "class-question__meta" },
        categoryBadge(pack, card.category),
        h("span", { class: "folio" }, `「${card.title}」 생각 질문`),
      ),
      h("p", { class: "class-question__label" }, "오늘의 생각 질문"),
      h("blockquote", { class: "class-question__text", id: "class-question-text" }, card.question),
      h(
        "p",
        { class: "class-question__hint" },
        "잠깐 멈추고 각자 생각을 한 가지씩 말해 봐요. 정답은 없어요.",
      ),
      timerPanel,
      h(
        "div",
        { class: "class-question__actions" },
        h(
          "button",
          {
            type: "button",
            class: "btn class-question__back",
            "data-testid": "class-question-back",
            "data-focus-key": "class-question-back",
            onclick: () => {
              ctx.ui.classQuestionOnly = false;
              ctx.ui.focusRequest = "class-question-toggle";
              ctx.rerender();
            },
          },
          icon("arrow-left"),
          h("span", null, "카드 전체로 돌아가기"),
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            "data-testid": "class-question-print",
            "data-focus-key": "class-question-print",
            onclick: () => window.print(),
          },
          icon("printer"),
          h("span", null, "질문 인쇄"),
        ),
      ),
      h("p", { class: "class-disclaimer" }, pack.disclaimer),
    );
  } else {
    mainStage = h(
      "div",
      {
        class: "class-card-stage",
        "data-category": card.category,
        "data-testid": "class-card",
      },
      createCardFace(card, pack, { variant: "projector", headingLevel: 2 }),
    );
  }

  const counter = h(
    "section",
    { class: "class-counter", "aria-labelledby": "class-counter-title" },
    h(
      "div",
      { class: "class-counter__copy" },
      h("h2", { class: "class-counter__title", id: "class-counter-title" }, icon("users"), "오늘 도전 손들기"),
      h(
        "p",
        { class: "class-counter__hint" },
        "이 미션을 해 보겠다고 손든 학생 수를 세어 주세요. 순위나 이름은 저장하지 않아요.",
      ),
    ),
    h(
      "div",
      { class: "class-counter__controls", role: "group", "aria-label": "도전 인원 조절" },
      h(
        "button",
        {
          type: "button",
          class: "btn btn--counter",
          "data-testid": "class-minus",
          "data-focus-key": "class-minus",
          disabled: count === 0,
          onclick: () => {
            if (count <= 1) ctx.ui.focusRequest = "class-plus";
            ctx.store.stepClassCount(-1);
          },
        },
        icon("minus"),
        h("span", null, "1"),
        h("span", { class: "sr-only" }, "명 줄이기"),
      ),
      h(
        "output",
        {
          class: "class-count",
          "data-testid": "class-count",
          "aria-live": "polite",
          "aria-atomic": "true",
          "aria-label": `도전 ${count}명`,
        },
        h("span", { class: "class-count__num" }, String(count)),
        h("span", { class: "class-count__unit" }, "명"),
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn btn--counter",
          "data-testid": "class-plus",
          "data-focus-key": "class-plus",
          onclick: () => {
            ctx.store.stepClassCount(1);
          },
        },
        icon("plus"),
        h("span", null, "1"),
        h("span", { class: "sr-only" }, "명 늘리기"),
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn btn--sm class-counter__reset",
          "data-testid": "class-count-reset",
          "data-focus-key": "class-count-reset",
          disabled: count === 0,
          onclick: () => {
            if (count > 0) {
              ctx.ui.focusRequest = "class-plus";
              ctx.store.resetClassCount();
            }
          },
        },
        icon("refresh"),
        h("span", null, "0으로"),
        h("span", { class: "sr-only" }, " 되돌리기"),
      ),
    ),
  );

  const root = h(
    "div",
    { class: "view view--class" },
    h(
      "div",
      { class: "view-bar" },
      h(
        "a",
        { class: "text-link", href: hashForRoute("home"), "data-testid": "class-home-link" },
        icon("arrow-left"),
        h("span", null, "홈으로"),
      ),
      h("span", { class: "folio" }, `우리 반 카드 · ${formatShortKoreanDate(today)}`),
    ),
    h(
      "div",
      { class: "class-layout" },
      h(
        "header",
        { class: "class-head" },
        h(
          "div",
          null,
          h("p", { class: "folio" }, "교실 프로젝터용 · 모두 같은 카드"),
          h("h1", { class: "display display--lg", "data-page-focus": "", tabindex: -1 }, "우리 반 카드"),
          h("p", { class: "class-date", "data-testid": "class-date" }, formatKoreanDate(today)),
        ),
        h(
          "div",
          { class: "class-toolbar", role: "group", "aria-label": "우리 반 카드 도구" },
          fullscreenButton,
          saveButton,
          printButton,
          questionButton,
        ),
      ),
      mainStage,
      counter,
      status,
    ),
    h(
      "p",
      { class: "class-footnote" },
      icon("info"),
      h(
        "span",
        null,
        `오늘의 우리 반 카드는 날짜와 지금 고른 카드 팩(${pack.title})으로 정해져요. 학생 개인 카드와는 따로 움직이고, 이름은 어디에도 저장하지 않아요.`,
      ),
    ),
  );

  let timerUnsubscribe: (() => void) | null = null;

  return {
    el: root,
    afterMount: () => {
      if (!questionOnly || !timerDisplay || !timerStatus) return;
      const display = timerDisplay;
      const statusEl = timerStatus;
      timerUnsubscribe = classTimer.subscribe((snap) => {
        display.textContent = snap.display;
        display.setAttribute("aria-label", `남은 시간 ${snap.display}`);
        if (snap.finished) {
          statusEl.textContent = "시간이 다 됐어요. 이야기를 나눠 봐요.";
        } else if (statusEl.dataset.wasFinished === "true") {
          statusEl.textContent = "";
        }
        statusEl.dataset.wasFinished = snap.finished ? "true" : "false";
      });
    },
    destroy: () => {
      timerUnsubscribe?.();
      timerUnsubscribe = null;
    },
  };
};
