import updateLogRaw from "../../docs/UPDATELOG.md?raw";
import { h } from "./dom";
import { icon } from "./icons";

export interface UpdateLogItem {
  text: string;
  children: string[];
}

export interface UpdateLogSection {
  date: string;
  items: UpdateLogItem[];
}

function cleanInline(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`/g, "")
    .replace(/\*\*/g, "")
    .trim();
}

/** docs/UPDATELOG.md의 간단한 Markdown을 날짜별 목록으로 바꾼다. */
export function parseUpdateLog(markdown: string): UpdateLogSection[] {
  const sections: UpdateLogSection[] = [];
  let current: UpdateLogSection | null = null;
  let lastItem: UpdateLogItem | null = null;

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+$/, "");
    const heading = /^##\s+(.+)$/.exec(line);
    if (heading) {
      current = { date: cleanInline(heading[1]), items: [] };
      sections.push(current);
      lastItem = null;
      continue;
    }
    if (!current) continue;

    const nested = /^\s{2,}[-*]\s+(.+)$/.exec(line);
    if (nested && lastItem) {
      lastItem.children.push(cleanInline(nested[1]));
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      lastItem = { text: cleanInline(bullet[1]), children: [] };
      current.items.push(lastItem);
      continue;
    }
    if (line.trim() === "") continue;
    const paragraph = cleanInline(line);
    if (lastItem) lastItem.text = `${lastItem.text} ${paragraph}`;
    else if (current.items.length === 0) {
      lastItem = { text: paragraph, children: [] };
      current.items.push(lastItem);
    }
  }

  return sections.filter((section) => section.items.length > 0);
}

/** 업데이트 내역을 모달로 보여 준다. (홈·공용 바닥글의 버튼에서 호출) */
export function openUpdateLogDialog(
  mount: HTMLElement,
  markdown: string = updateLogRaw,
  trigger?: HTMLElement | null,
): void {
  const sections = parseUpdateLog(markdown);
  const returnFocusTo = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  const dialog = h(
    "dialog",
    {
      class: "dialog update-dialog",
      "data-testid": "update-log-dialog",
      "aria-labelledby": "update-log-title",
    },
    h(
      "div",
      { class: "dialog__bar" },
      h("p", { class: "folio" }, "지금까지의 이야기"),
      h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          "aria-label": "닫기",
          autofocus: true,
          "data-testid": "update-log-close",
          onclick: () => dialog.close(),
        },
        icon("close"),
      ),
    ),
    h(
      "div",
      {
        class: "dialog__body update-dialog__body",
        tabindex: 0,
        role: "region",
        "aria-label": "업데이트 내역 내용",
      },
      h("h2", { class: "update-dialog__title", id: "update-log-title" }, "업데이트 내역"),
      h(
        "p",
        { class: "update-dialog__sub" },
        "오늘의 공부 운세 카드가 어떤 과정으로 바뀌어 왔는지 날짜별로 모았어요.",
      ),
      sections.length === 0
        ? h("p", null, "아직 기록이 없어요.")
        : h(
            "div",
            { class: "log-list" },
            sections.map((section) =>
              h(
                "section",
                { class: "log-entry" },
                h("h3", { class: "log-date" }, section.date),
                h(
                  "ul",
                  { class: "log-items" },
                  section.items.map((item) =>
                    h(
                      "li",
                      null,
                      item.text,
                      item.children.length > 0
                        ? h(
                            "ul",
                            { class: "log-subitems" },
                            item.children.map((child) => h("li", null, child)),
                          )
                        : null,
                    ),
                  ),
                ),
              ),
            ),
          ),
    ),
  );

  dialog.addEventListener("close", () => {
    dialog.remove();
    if (returnFocusTo && returnFocusTo.isConnected) returnFocusTo.focus();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  mount.append(dialog);
  dialog.showModal();
}
