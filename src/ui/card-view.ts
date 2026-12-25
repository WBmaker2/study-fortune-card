import type { View } from "../app/view-context";
import { hashForRoute } from "../app/router";
import { collectionCount } from "../domain/collection";
import { formatFolioDate, formatKoreanDate } from "../domain/date";
import { cardShareText, cardSpeechText } from "../domain/text";
import { createCardFace } from "./card-face";
import { saveCardAsPng } from "./card-image";
import { h } from "./dom";
import { icon } from "./icons";

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 권한이 없으면 아래 예전 방식으로 한 번 더 시도한다.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.className = "clipboard-helper";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export const cardView: View = (ctx) => {
  const state = ctx.store.getState();
  const { pack, today } = state;
  const card = ctx.store.todayCard();
  const root = h("div", { class: "view view--card" });
  if (!card) return { el: root };

  const justDrawn = ctx.store.consumeJustDrawn();
  const justCompleted = ctx.store.consumeJustCompleted();
  const revealing = justDrawn !== null && justDrawn.date === today && justDrawn.cardId === card.id;
  const planned = ctx.store.isTodayPlanned();
  const totalMet = collectionCount(state.collection, pack.cards);
  const meta = pack.categories[card.category];

  const face = createCardFace(card, pack, {
    headingLevel: 2,
    titleTabIndex: revealing ? -1 : undefined,
    pageFocus: revealing,
  });

  const stage = h(
    "div",
    { class: `card-stage${revealing ? " is-revealing" : ""}`, "data-category": card.category },
    face,
  );

  const intentStateText = planned
    ? "도전 표시를 남겼어요. 내일 어제 미션을 해봤는지 가볍게 물어볼게요."
    : "마음이 생기면 눌러 주세요. 내일 가볍게 해봤는지 물어봐요.";

  const intentButton = h(
    "button",
    {
      type: "button",
      class: `btn btn--toggle btn--block${planned ? " is-on" : " btn-pulse"}`,
      "aria-pressed": planned ? "true" : "false",
      "data-testid": "intent-toggle",
      "data-focus-key": "intent-toggle",
      onclick: () => {
        ctx.store.toggleIntentionToday();
      },
    },
    icon(planned ? "check" : "sparkle"),
    h("span", null, "오늘 이 미션 해볼래요"),
  );

  const intentState = h(
    "p",
    { class: "intent-state", "data-testid": "intent-state", "aria-live": "polite" },
    intentStateText,
  );

  const saveStatus = h("p", {
    class: "save-status",
    role: "status",
    "data-testid": "save-status",
  });
  const setStatus = (text: string, isError = false) => {
    saveStatus.classList.toggle("is-error", isError);
    saveStatus.textContent = text;
  };

  /* ------------------------------ PNG 저장 ------------------------------ */
  let saving = false;
  const saveButton = h(
    "button",
    {
      type: "button",
      class: "btn btn--block",
      "data-testid": "save-png",
      "data-focus-key": "save-png",
      onclick: async () => {
        if (saving) return;
        saving = true;
        saveButton.disabled = true;
        setStatus("카드 이미지를 만드는 중이에요…");
        try {
          const filename = await saveCardAsPng({ card, pack, date: today, kind: "card" });
          setStatus(`카드 이미지를 저장했어요. (${filename})`);
        } catch {
          setStatus(
            "이미지를 저장하지 못했어요. 브라우저의 다운로드 권한을 확인하거나 화면을 캡처해 주세요.",
            true,
          );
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

  /* ------------------------------ 문장 복사 ------------------------------ */
  const copyButton = h(
    "button",
    {
      type: "button",
      class: "btn btn--sm",
      "data-testid": "copy-card",
      "data-focus-key": "copy-card",
      onclick: async () => {
        const ok = await copyToClipboard(cardShareText(card, pack));
        if (ok) setStatus("카드 문장을 복사했어요. 메모나 메신저에 붙여 넣어 보세요.");
        else setStatus("복사하지 못했어요. 카드 문장을 길게 눌러 직접 선택해 복사해 주세요.", true);
      },
    },
    icon("copy"),
    h("span", null, "문장 복사"),
  );

  /* ------------------------------ 인쇄하기 ------------------------------ */
  const printButton = h(
    "button",
    {
      type: "button",
      class: "btn btn--sm",
      "data-testid": "print-card",
      "data-focus-key": "print-card",
      onclick: () => {
        setStatus("인쇄 창이 열리면 용지를 A4로 골라 주세요.");
        window.print();
      },
    },
    icon("printer"),
    h("span", null, "인쇄하기"),
  );

  /* ------------------------------ 카드 읽어주기 ------------------------------ */
  const speechSupported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined";
  let speaking = false;
  let activeUtterance: SpeechSynthesisUtterance | null = null;
  const ttsLabel = h("span", null, "카드 읽어주기");
  const syncTtsButton = () => {
    ttsButton.setAttribute("aria-pressed", speaking ? "true" : "false");
    ttsButton.classList.toggle("is-on", speaking);
    ttsLabel.textContent = speaking ? "읽기 멈추기" : "카드 읽어주기";
  };
  const ttsButton = h(
    "button",
    {
      type: "button",
      class: "btn btn--sm",
      "data-testid": "tts-button",
      "data-focus-key": "tts-button",
      "aria-pressed": "false",
      onclick: () => {
        if (speaking) {
          window.speechSynthesis.cancel();
          speaking = false;
          activeUtterance = null;
          syncTtsButton();
          setStatus("읽기를 멈췄어요.");
          return;
        }
        try {
          window.speechSynthesis.cancel();
          const next = new SpeechSynthesisUtterance(cardSpeechText(card, pack));
          next.lang = "ko-KR";
          next.rate = 0.95;
          const finish = () => {
            if (activeUtterance !== next) return;
            speaking = false;
            activeUtterance = null;
            syncTtsButton();
            setStatus("카드 읽어주기를 마쳤어요.");
          };
          next.onend = finish;
          next.onerror = finish;
          activeUtterance = next;
          speaking = true;
          syncTtsButton();
          window.speechSynthesis.speak(next);
          setStatus("카드를 읽어 주고 있어요.");
        } catch {
          speaking = false;
          activeUtterance = null;
          syncTtsButton();
          setStatus("이 브라우저에서는 읽어주기를 시작하지 못했어요.", true);
        }
      },
    },
    icon("volume"),
    ttsLabel,
  );

  const tools = h(
    "div",
    { class: "card-tools" },
    copyButton,
    printButton,
    speechSupported ? ttsButton : null,
  );

  const collectionStatus = h(
    "p",
    { class: "side-note", "data-testid": "collection-status" },
    icon("grid"),
    h(
      "span",
      null,
      "도감에 자동으로 담겼어요. ",
      h(
        "a",
        {
          class: "text-link",
          href: hashForRoute("collection"),
          "data-testid": "card-collection-link",
          "data-focus-key": "card-collection-link",
        },
        `도감 ${totalMet} / ${pack.cards.length} 보기`,
      ),
    ),
  );

  const nextNote = h(
    "div",
    { class: "next-note", "data-testid": "next-card-note" },
    icon("clock"),
    h(
      "p",
      null,
      h("strong", null, "다음 카드는 내일이에요"),
      h("span", null, "남은 시간은 세지 않아요. 오늘 카드면 충분해요."),
    ),
  );

  const completeBanner = justCompleted
    ? h(
        "div",
        {
          class: "cycle-complete",
          "data-testid": "cycle-complete",
          role: "status",
          tabindex: -1,
          "data-focus-key": "cycle-complete",
        },
        h("span", { class: "cycle-complete__icon", "aria-hidden": "true" }, icon("sparkle")),
        h(
          "p",
          { class: "cycle-complete__text" },
          h("strong", null, `「${pack.title}」 팩의 카드 ${pack.cards.length}장을 모두 모았어요!`),
          h("span", null, "다음 카드부터 새로 섞인 덱이 시작돼요. 지금까지 만난 카드는 도감에 그대로 남아요."),
        ),
      )
    : null;

  root.append(
    h(
      "div",
      { class: "view-bar" },
      h(
        "a",
        { class: "text-link", href: hashForRoute("home"), "data-testid": "card-home-link" },
        icon("arrow-left"),
        h("span", null, "홈으로"),
      ),
      h("span", { class: "folio" }, `${pack.title} · ${formatFolioDate(today)}`),
    ),
    h(
      "div",
      { class: "page-head card-head" },
      h(
        "h1",
        {
          class: "display display--lg",
          ...(revealing ? {} : { "data-page-focus": "", tabindex: -1 }),
        },
        "오늘의 카드",
      ),
      h("p", { class: "page-sub" }, formatKoreanDate(today)),
    ),
    ...(completeBanner ? [completeBanner] : []),
    h(
      "div",
      { class: "card-layout" },
      stage,
      h(
        "aside",
        { class: "card-side", "aria-label": "오늘의 카드 사용하기" },
        h("div", { class: "side-section" }, intentButton, intentState),
        h("div", { class: "side-section" }, saveButton, tools, saveStatus),
        collectionStatus,
        nextNote,
      ),
    ),
  );

  return {
    el: root,
    afterMount: () => {
      if (revealing) {
        ctx.announce(`${meta.label} 분류, ${card.title} 카드가 나왔어요`);
      }
    },
    destroy: () => {
      if (speaking && speechSupported) {
        window.speechSynthesis.cancel();
        speaking = false;
        activeUtterance = null;
      }
    },
  };
};
