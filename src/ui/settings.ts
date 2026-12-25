import type { View, ViewContext } from "../app/view-context";
import { hashForRoute } from "../app/router";
import { backupFilename, parseBackup } from "../domain/backup";
import type { BackupFile, BackupSummary } from "../domain/backup";
import { categoryTotals, collectionCount } from "../domain/collection";
import { summarizeIntentions } from "../domain/stats";
import type { DayState } from "../domain/stats";
import { CATEGORIES } from "../domain/types";
import { categoryBadge } from "./card-face";
import { h } from "./dom";
import { icon, packIcon } from "./icons";
import type { IconName } from "./icons";

const DAY_STATE_LABEL: Record<DayState, string> = {
  none: "기록 없음",
  planned: "도전 표시만",
  done: "했어요",
  "not-yet": "아직이에요",
  skipped: "건너뛰기",
};

function triggerJsonDownload(filename: string, content: string): void {
  const link = document.createElement("a");
  link.href = `data:application/json;charset=utf-8,${encodeURIComponent(content)}`;
  link.download = filename;
  link.rel = "noopener";
  link.className = "clipboard-helper";
  document.body.append(link);
  link.click();
  link.remove();
}

function buildChoice(
  name: string,
  value: string,
  checked: boolean,
  iconName: IconName,
  title: string,
  description: string,
  testId: string,
  onSelect: () => void,
): HTMLLabelElement {
  return h(
    "label",
    { class: `choice${checked ? " is-checked" : ""}` },
    h("input", {
      type: "radio",
      name,
      value,
      checked,
      class: "choice__input",
      "data-testid": testId,
      "data-focus-key": testId,
      onchange: onSelect,
    }),
    h("span", { class: "choice__icon", "aria-hidden": "true" }, icon(iconName)),
    h(
      "span",
      { class: "choice__text" },
      h("span", { class: "choice__title" }, title),
      h("span", { class: "choice__desc" }, description),
    ),
  );
}

function buildResetDialog(ctx: ViewContext): { dialog: HTMLDialogElement; afterMount: () => void } {
  const state = ctx.store.getState();
  const { ui } = ctx;
  const met = collectionCount(state.collection, state.pack.cards);
  const drawCount = Object.keys(state.draws).length;
  const intentionCount = Object.keys(state.intentions).length;

  const cancel = () => {
    ctx.ui.confirmReset = false;
    ctx.ui.focusRequest = "reset-open";
    ctx.rerender();
  };

  const confirm = () => {
    ctx.ui.confirmReset = false;
    ctx.ui.settingsStatus = "초기화를 마쳤어요. 이제 처음부터 다시 시작해요.";
    ctx.ui.focusRequest = "settings-status";
    ctx.ui.recallFeedback = null;
    ctx.store.resetRecords({
      includeHistory: ctx.ui.resetIncludeHistory,
      includeSettings: ctx.ui.resetIncludeSettings,
    });
  };

  const dialog = h(
    "dialog",
    {
      class: "dialog confirm-dialog",
      "data-testid": "reset-dialog",
      "aria-labelledby": "reset-dialog-title",
      "aria-describedby": "reset-dialog-desc",
    },
    h(
      "div",
      { class: "dialog__bar" },
      h("p", { class: "folio" }, "한 번 더 확인해요"),
      h(
        "button",
        { type: "button", class: "icon-btn", "aria-label": "닫기", onclick: cancel },
        icon("close"),
      ),
    ),
    h(
      "div",
      { class: "dialog__body" },
      h("h2", { class: "confirm-dialog__title", id: "reset-dialog-title" }, "정말 초기화할까요?"),
      h(
        "p",
        { class: "confirm-dialog__lead", id: "reset-dialog-desc" },
        `도감에 담긴 카드 ${met}장을 비워요. 되돌릴 수 없어요.`,
      ),
      h(
        "ul",
        { class: "confirm-dialog__list" },
        h(
          "li",
          null,
          ui.resetIncludeHistory
            ? `뽑은 기록 ${drawCount}일과 의향 ${intentionCount}개, 섞인 덱 순서도 지워요. 오늘 카드를 다시 뽑을 수 있어요.`
            : "뽑은 기록·의향·덱 순서는 그대로 둬요. 오늘 카드는 다시 뽑을 수 없어요.",
        ),
        h(
          "li",
          null,
          ui.resetIncludeHistory
            ? "다른 카드 팩에 저장된 기록도 함께 지워요."
            : "도감은 모든 카드 팩에서 비우고, 뽑은 기록은 그대로 둬요.",
        ),
        h(
          "li",
          null,
          ui.resetIncludeSettings
            ? "화면 설정도 기본값으로 되돌려요. (종이 테마 · 기본 글자 크기 · 모션 줄이기 꺼짐)"
            : "화면 설정은 그대로 둬요.",
        ),
      ),
      h(
        "div",
        { class: "dialog__actions confirm-dialog__actions" },
        h(
          "button",
          {
            type: "button",
            class: "btn",
            autofocus: true,
            "data-testid": "reset-cancel",
            onclick: cancel,
          },
          "취소",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn btn--danger",
            "data-testid": "reset-confirm",
            onclick: confirm,
          },
          icon("trash"),
          h("span", null, "초기화하기"),
        ),
      ),
    ),
  );

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    cancel();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) cancel();
  });

  return {
    dialog,
    afterMount: () => {
      if (!dialog.open) dialog.showModal();
    },
  };
}

function buildImportDialog(
  ctx: ViewContext,
  pending: { backup: BackupFile; summary: BackupSummary },
): { dialog: HTMLDialogElement; afterMount: () => void } {
  const { summary } = pending;

  const cancel = () => {
    ctx.ui.pendingImport = null;
    ctx.ui.focusRequest = "backup-import-open";
    ctx.rerender();
  };

  const confirm = () => {
    const current = ctx.ui.pendingImport;
    if (!current) return;
    ctx.ui.pendingImport = null;
    ctx.ui.importError = null;
    ctx.ui.settingsStatus = "백업을 불러왔어요. 기록을 다시 채웠어요.";
    ctx.ui.focusRequest = "settings-status";
    ctx.store.importBackup(current.backup);
  };

  const dialog = h(
    "dialog",
    {
      class: "dialog confirm-dialog",
      "data-testid": "import-dialog",
      "aria-labelledby": "import-dialog-title",
      "aria-describedby": "import-dialog-desc",
    },
    h(
      "div",
      { class: "dialog__bar" },
      h("p", { class: "folio" }, "백업 불러오기"),
      h(
        "button",
        { type: "button", class: "icon-btn", "aria-label": "닫기", onclick: cancel },
        icon("close"),
      ),
    ),
    h(
      "div",
      { class: "dialog__body" },
      h("h2", { class: "confirm-dialog__title", id: "import-dialog-title" }, "백업을 불러올까요?"),
      h(
        "p",
        { class: "confirm-dialog__lead", id: "import-dialog-desc" },
        "지금 기록을 백업 파일 내용으로 덮어써요. 되돌릴 수 없어요.",
      ),
      h(
        "ul",
        { class: "confirm-dialog__list" },
        h("li", null, `「${summary.activePackTitle}」 팩이 기준이 돼요.`),
        h(
          "li",
          null,
          `카드 ${summary.totalCards}장, 뽑은 기록 ${summary.totalDraws}일, 의향 ${summary.totalIntentions}개, 팩 ${summary.packCount}개를 불러와요.`,
        ),
        h("li", null, "화면 설정도 백업에 저장된 값으로 바뀌어요."),
      ),
      h(
        "div",
        { class: "dialog__actions confirm-dialog__actions" },
        h(
          "button",
          {
            type: "button",
            class: "btn",
            autofocus: true,
            "data-testid": "import-cancel",
            onclick: cancel,
          },
          "취소",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn btn--primary",
            "data-testid": "import-confirm",
            onclick: confirm,
          },
          icon("upload"),
          h("span", null, "불러오기"),
        ),
      ),
    ),
  );

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    cancel();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) cancel();
  });

  return {
    dialog,
    afterMount: () => {
      if (!dialog.open) dialog.showModal();
    },
  };
}

export const settingsView: View = (ctx) => {
  const state = ctx.store.getState();
  const { settings, pack, today } = state;
  const { ui } = ctx;
  const met = collectionCount(state.collection, pack.cards);
  const drawCount = Object.keys(state.draws).length;
  const intentionCount = Object.keys(state.intentions).length;

  /* ------------------------------ 카드 팩 ------------------------------ */
  const packSummaries = ctx.store.getPackSummaries();
  const todayBlock = ctx.store.getTodayBlock();
  const switchPack = (packId: string, title: string) => {
    if (packId === ctx.store.getState().pack.id) return;
    ctx.ui.settingsStatus = `「${title}」 팩으로 바꿨어요.`;
    ctx.ui.importError = null;
    ctx.store.switchPack(packId);
  };

  const packPanel = h(
    "section",
    { class: "panel settings-panel", "aria-labelledby": "settings-pack-title", id: "pack-section" },
    h("h2", { class: "panel__title", id: "settings-pack-title" }, icon("grid"), "카드 팩"),
    h(
      "p",
      { class: "panel__text" },
      "팩을 바꾸면 그 팩만의 덱·도감·의향을 따로 관리해요. 하루 한 장은 모든 팩을 합쳐서 지켜요.",
    ),
    h(
      "div",
      { class: "pack-list", role: "radiogroup", "aria-label": "카드 팩 고르기" },
      packSummaries.map((summary) =>
        h(
          "label",
          {
            class: `pack-option${summary.active ? " is-active" : ""}`,
          },
          h("input", {
            type: "radio",
            name: "active-pack",
            value: summary.id,
            checked: summary.active,
            class: "choice__input",
            "data-testid": `pack-${summary.id}`,
            "data-focus-key": `pack-${summary.id}`,
            onchange: () => switchPack(summary.id, summary.title),
          }),
          h(
            "span",
            { class: "pack-option__icon", "aria-hidden": "true" },
            icon(packIcon(summary.id)),
          ),
          h(
            "span",
            { class: "pack-option__body" },
            h(
              "span",
              { class: "pack-option__head" },
              h("span", { class: "pack-option__title" }, summary.title),
              h("span", { class: "pack-option__kind" }, summary.kind === "base" ? "기본" : "계절"),
              summary.drawnToday
                ? h("span", { class: "pack-option__today" }, icon("check"), "오늘 뽑음")
                : null,
            ),
            h("span", { class: "pack-option__desc" }, summary.description),
            h(
              "span",
              { class: "pack-option__meta" },
              `카드 ${summary.total}장 · 도감 ${summary.owned}/${summary.total} · ${summary.cycle}바퀴째`,
            ),
          ),
        ),
      ),
    ),
    todayBlock
      ? h(
          "p",
          { class: "pack-note", "data-testid": "pack-today-note" },
          icon("info"),
          h(
            "span",
            null,
            `오늘 카드는 「${todayBlock.packTitle}」 팩에서 이미 뽑았어요. 다른 팩의 카드는 내일부터 뽑을 수 있어요.`,
          ),
        )
      : null,
  );

  /* ------------------------------ 최근 30일 돌아보기 ------------------------------ */
  const summary = summarizeIntentions(state.intentions, pack, today, 30);
  const totals = categoryTotals(pack);
  const statsCategories = CATEGORIES.filter((category) => totals[category] > 0);
  const statsLabel = `최근 30일 기록: 도전 표시 ${summary.plannedCount}일, 했어요 ${summary.doneCount}일, 아직이에요 ${summary.notYetCount}일, 건너뛰기 ${summary.skippedCount}일`;

  const statsPanel = h(
    "section",
    { class: "panel settings-panel", "aria-labelledby": "settings-stats-title" },
    h("h2", { class: "panel__title", id: "settings-stats-title" }, icon("sparkle"), "최근 30일 돌아보기"),
    h(
      "p",
      { class: "panel__text" },
      `「${pack.title}」 팩에서 남긴 도전 표시와 회고를 가볍게 모아 봤어요. 점수나 순위, 연속 일수는 매기지 않아요.`,
    ),
    summary.plannedCount === 0
      ? h(
          "p",
          { class: "stats-empty", "data-testid": "stats-empty" },
          "아직 돌아볼 기록이 없어요. 오늘 카드에 도전 표시를 남기면 여기에 하나씩 쌓여요.",
        )
      : h(
          "div",
          { class: "stats-body", "data-testid": "stats-body" },
          h(
            "ul",
            { class: "stats-numbers", "aria-label": "최근 30일 요약" },
            [
              { label: "도전 표시", value: summary.plannedCount, testId: "stats-planned" },
              { label: "했어요", value: summary.doneCount, testId: "stats-done" },
              { label: "아직이에요", value: summary.notYetCount, testId: "stats-not-yet" },
              { label: "건너뛰기", value: summary.skippedCount, testId: "stats-skipped" },
            ].map((item) =>
              h(
                "li",
                { class: "stats-number", "data-testid": item.testId },
                h("span", { class: "stats-number__value" }, String(item.value)),
                h("span", { class: "stats-number__label" }, item.label),
              ),
            ),
          ),
          h(
            "div",
            { class: "stats-days-wrap" },
            h("p", { class: "stats-days-title" }, "날짜별 기록"),
            h(
              "div",
              { class: "stats-days", role: "img", "aria-label": statsLabel, "data-testid": "stats-days" },
              summary.days.map((day) =>
                h("span", {
                  class: `stats-day stats-day--${day.state}`,
                  title: `${day.date} · ${DAY_STATE_LABEL[day.state]}`,
                }),
              ),
            ),
            h(
              "ul",
              { class: "stats-legend", "aria-hidden": "true" },
              (["done", "not-yet", "skipped", "planned", "none"] as DayState[]).map((dayState) =>
                h(
                  "li",
                  null,
                  h("span", { class: `stats-day stats-day--${dayState}` }),
                  DAY_STATE_LABEL[dayState],
                ),
              ),
            ),
          ),
          h(
            "div",
            { class: "stats-cats-wrap" },
            h("p", { class: "stats-days-title" }, "분류별 도전 수"),
            h(
              "ul",
              { class: "stats-cats" },
              statsCategories.map((category) =>
                h(
                  "li",
                  { class: "stats-cat", "data-category": category },
                  categoryBadge(pack, category),
                  h("progress", {
                    class: "stats-bar",
                    max: summary.maxCategory,
                    value: summary.byCategory[category],
                    "aria-label": `${pack.categories[category].label} 분류 도전 ${summary.byCategory[category]}번`,
                  }),
                  h("span", { class: "stats-cat__count" }, `${summary.byCategory[category]}번`),
                ),
              ),
            ),
          ),
        ),
  );

  /* ------------------------------ 기록 백업 ------------------------------ */
  const backupStatus = h("p", {
    class: "save-status",
    role: "status",
    "data-testid": "backup-status",
  });

  const fileInput = h("input", {
    type: "file",
    accept: "application/json,.json",
    class: "clipboard-helper",
    tabindex: -1,
    "aria-hidden": "true",
    "data-testid": "backup-file-input",
    onchange: async (event: Event) => {
      const input = event.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      input.value = "";
      if (!file) return;
      if (file.size > 512 * 1024) {
        ctx.ui.importError = "백업 파일이 너무 커요. 512KB 이하의 파일을 골라 주세요.";
        ctx.ui.pendingImport = null;
        ctx.rerender();
        return;
      }
      try {
        const text = await file.text();
        let raw: unknown;
        try {
          raw = JSON.parse(text);
        } catch {
          throw new Error("JSON 형식이 아니에요.");
        }
        const current = ctx.store.getState();
        const result = parseBackup(raw, current.packs, current.today);
        if (!result.ok) {
          ctx.ui.importError = `백업 파일을 불러오지 못했어요: ${result.errors[0]}`;
          ctx.ui.pendingImport = null;
          ctx.rerender();
          return;
        }
        ctx.ui.importError = null;
        ctx.ui.pendingImport = { backup: result.backup, summary: result.summary };
        ctx.rerender();
      } catch (error) {
        ctx.ui.importError = `백업 파일을 읽지 못했어요: ${error instanceof Error ? error.message : "알 수 없는 오류"}`;
        ctx.ui.pendingImport = null;
        ctx.rerender();
      }
    },
  });

  const backupPanel = h(
    "section",
    { class: "panel settings-panel", "aria-labelledby": "settings-backup-title" },
    h("h2", { class: "panel__title", id: "settings-backup-title" }, icon("download"), "기록 백업"),
    h(
      "p",
      { class: "panel__text" },
      "기록은 이 기기에만 저장돼요. 다른 기기로 옮기거나 지우기 전에 보관하려면 JSON 파일로 내보내 두세요. 파일은 이 브라우저 안에서만 만들어지고 어디에도 전송되지 않아요.",
    ),
    h(
      "div",
      { class: "settings-actions" },
      h(
        "button",
        {
          type: "button",
          class: "btn",
          "data-testid": "backup-export",
          "data-focus-key": "backup-export",
          onclick: () => {
            const backup = ctx.store.exportBackup();
            const filename = backupFilename(backup.exportedOn);
            triggerJsonDownload(filename, JSON.stringify(backup, null, 2));
            backupStatus.classList.remove("is-error");
            backupStatus.textContent = `백업 파일을 내보냈어요. (${filename})`;
          },
        },
        icon("download"),
        h("span", null, "파일로 내보내기"),
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn",
          "data-testid": "backup-import-open",
          "data-focus-key": "backup-import-open",
          onclick: () => fileInput.click(),
        },
        icon("upload"),
        h("span", null, "파일에서 불러오기"),
      ),
    ),
    fileInput,
    backupStatus,
    ui.importError
      ? h(
          "p",
          { class: "save-status is-error", role: "alert", "data-testid": "import-error" },
          ui.importError,
        )
      : null,
  );

  const root = h(
    "div",
    { class: "view view--settings" },
    h(
      "div",
      { class: "view-bar" },
      h(
        "a",
        { class: "text-link", href: hashForRoute("home"), "data-testid": "settings-home-link" },
        icon("arrow-left"),
        h("span", null, "홈으로"),
      ),
      h("span", { class: "folio" }, "이 기기에만 저장돼요"),
    ),
    h(
      "div",
      { class: "page-head" },
      h("p", { class: "folio" }, "화면과 기록"),
      h("h1", { class: "display display--lg", "data-page-focus": "", tabindex: -1 }, "설정"),
      h(
        "p",
        { class: "page-sub" },
        "바꾼 설정은 이 기기의 브라우저에만 저장돼요. 이름·학교·학년은 묻지 않아요.",
      ),
    ),
    ui.settingsStatus
      ? h(
          "p",
          {
            class: "settings-status",
            role: "status",
            tabindex: -1,
            "data-testid": "settings-status",
            "data-focus-key": "settings-status",
          },
          icon("check"),
          h("span", null, ui.settingsStatus),
        )
      : null,
    h(
      "section",
      { class: "panel settings-panel", "aria-labelledby": "settings-display-title" },
      h("h2", { class: "panel__title", id: "settings-display-title" }, icon("sun"), "화면"),
      h(
        "fieldset",
        { class: "fieldset" },
        h("legend", { class: "fieldset__legend" }, "테마"),
        h(
          "div",
          { class: "choice-row" },
          buildChoice(
            "theme",
            "paper",
            settings.theme === "paper",
            "sun",
            "종이",
            "따뜻한 종이빛 바탕에 또렷한 먹글씨",
            "theme-paper",
            () => ctx.store.updateSettings({ theme: "paper" }),
          ),
          buildChoice(
            "theme",
            "night",
            settings.theme === "night",
            "moon",
            "밤",
            "어두운 곳에서도 눈이 편한 어두운 바탕",
            "theme-night",
            () => ctx.store.updateSettings({ theme: "night" }),
          ),
        ),
      ),
      h(
        "fieldset",
        { class: "fieldset" },
        h("legend", { class: "fieldset__legend" }, "글자 크기"),
        h(
          "div",
          { class: "choice-row" },
          buildChoice(
            "fontSize",
            "md",
            settings.fontSize === "md",
            "book",
            "기본",
            "카드와 버튼을 기본 크기로 보여요",
            "font-md",
            () => ctx.store.updateSettings({ fontSize: "md" }),
          ),
          buildChoice(
            "fontSize",
            "lg",
            settings.fontSize === "lg",
            "sparkle",
            "크게",
            "글자를 조금 더 크게 보여줘요",
            "font-lg",
            () => ctx.store.updateSettings({ fontSize: "lg" }),
          ),
        ),
      ),
      h(
        "label",
        { class: "switch-row" },
        h(
          "span",
          { class: "switch-row__text" },
          h("span", { class: "switch-row__title" }, "모션 줄이기"),
          h(
            "span",
            { class: "switch-row__desc" },
            "켜면 카드 뒤집기와 반짝임이 즉시 멈춰요. 기기 설정에서 모션 줄이기를 켠 경우에도 자동으로 꺼져요.",
          ),
        ),
        h("input", {
          type: "checkbox",
          class: "switch__input",
          checked: settings.reducedMotion,
          "data-testid": "motion-toggle",
          "data-focus-key": "motion-toggle",
          onchange: (event: Event) =>
            ctx.store.updateSettings({
              reducedMotion: (event.currentTarget as HTMLInputElement).checked,
            }),
        }),
        h("span", { class: "switch__track", "aria-hidden": "true" }, h("span", { class: "switch__thumb" })),
      ),
    ),
    packPanel,
    statsPanel,
    backupPanel,
    h(
      "section",
      { class: "panel settings-panel settings-panel--reset", "aria-labelledby": "settings-reset-title" },
      h("h2", { class: "panel__title", id: "settings-reset-title" }, icon("trash"), "도감·기록 초기화"),
      h(
        "p",
        { class: "panel__text" },
        `지금까지 모은 카드 ${met}장, 뽑은 기록 ${drawCount}일, 의향 ${intentionCount}개가 이 기기에 있어요. 초기화는 되돌릴 수 없어요.`,
      ),
      h(
        "label",
        { class: "check-row" },
        h("input", {
          type: "checkbox",
          checked: ui.resetIncludeHistory,
          "data-testid": "reset-include-history",
          "data-focus-key": "reset-include-history",
          onchange: (event: Event) => {
            ctx.ui.resetIncludeHistory = (event.currentTarget as HTMLInputElement).checked;
          },
        }),
        h(
          "span",
          null,
          "뽑은 기록·의향·덱 순서도 함께 초기화",
          h("small", null, "끄면 오늘 뽑은 카드는 그대로 남고, 도감만 비워요."),
        ),
      ),
      h(
        "label",
        { class: "check-row" },
        h("input", {
          type: "checkbox",
          checked: ui.resetIncludeSettings,
          "data-testid": "reset-include-settings",
          "data-focus-key": "reset-include-settings",
          onchange: (event: Event) => {
            ctx.ui.resetIncludeSettings = (event.currentTarget as HTMLInputElement).checked;
          },
        }),
        h(
          "span",
          null,
          "설정도 기본값으로 되돌리기",
          h("small", null, "테마·글자 크기·모션 줄이기를 처음 상태로 돌려요."),
        ),
      ),
      h(
        "div",
        { class: "settings-actions" },
        h(
          "button",
          {
            type: "button",
            class: "btn btn--danger-outline",
            "data-testid": "reset-open",
            "data-focus-key": "reset-open",
            onclick: () => {
              ctx.ui.confirmReset = true;
              ctx.rerender();
            },
          },
          icon("trash"),
          h("span", null, "기록 초기화"),
        ),
        h(
          "a",
          { class: "btn btn--ghost", href: hashForRoute("help") },
          icon("help"),
          h("span", null, "도움말 보기"),
        ),
      ),
    ),
  );

  if (ui.confirmReset) {
    const { dialog, afterMount } = buildResetDialog(ctx);
    root.append(dialog);
    return { el: root, afterMount };
  }
  if (ui.pendingImport) {
    const { dialog, afterMount } = buildImportDialog(ctx, ui.pendingImport);
    root.append(dialog);
    return { el: root, afterMount };
  }

  return { el: root };
};
