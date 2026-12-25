import "./styles/main.css";
import { PACKS } from "./data/packs";
import { createRouter, documentTitleFor, hashForRoute } from "./app/router";
import type { RouteName } from "./app/router";
import { assertPackShape, createStore } from "./app/store";
import { createUiState, resetTransientUi } from "./app/ui-state";
import type { View, ViewContext } from "./app/view-context";
import type { Settings } from "./domain/types";
import { STORAGE_PREFIX } from "./storage/local";
import { cardView } from "./ui/card-view";
import { classView } from "./ui/class-view";
import { collectionView } from "./ui/collection";
import { h } from "./ui/dom";
import { helpView } from "./ui/help";
import { classTimer } from "./ui/class-timer";
import { homeView } from "./ui/home";
import { icon } from "./ui/icons";
import type { IconName } from "./ui/icons";
import { printView } from "./ui/print";
import { settingsView } from "./ui/settings";
import { openUpdateLogDialog } from "./ui/update-log";

const VIEWS: Record<RouteName, View> = {
  home: homeView,
  card: cardView,
  collection: collectionView,
  class: classView,
  settings: settingsView,
  help: helpView,
  print: printView,
};

const NAV_ITEMS: { route: RouteName; icon: IconName; label: string }[] = [
  { route: "collection", icon: "grid", label: "도감" },
  { route: "class", icon: "users", label: "우리 반 카드" },
  { route: "settings", icon: "sliders", label: "설정" },
];

assertPackShape(PACKS);

const store = createStore({ packs: PACKS });
const ui = createUiState();
let route: RouteName = "home";
let announceTimer: number | undefined;

const app = document.getElementById("app");
if (!app) throw new Error("#app 요소를 찾지 못했습니다.");

/* ---------------------------------- 셸 ---------------------------------- */

const skipButton = h(
  "button",
  {
    type: "button",
    class: "skip-link",
    onclick: () => {
      main.focus();
      main.scrollIntoView({ block: "start" });
    },
  },
  "본문으로 건너뛰기",
);

const brand = h(
  "a",
  { class: "brand", href: hashForRoute("home") },
  h("span", { class: "brand__stamp", "aria-hidden": "true" }, "공"),
  h(
    "span",
    { class: "brand__text" },
    h("span", { class: "brand__title" }, "오늘의 공부 운세 카드"),
    h("span", { class: "brand__sub", "aria-hidden": "true" }, "매일 한 장, 가벼운 시작"),
  ),
);

const navLinks = new Map<RouteName, HTMLAnchorElement>();
const nav = h(
  "nav",
  { class: "site-nav", "aria-label": "주요 메뉴" },
  NAV_ITEMS.map((item) => {
    const link = h(
      "a",
      { class: "nav-link", href: hashForRoute(item.route), "data-nav": item.route },
      icon(item.icon),
      h("span", null, item.label),
    );
    navLinks.set(item.route, link);
    return link;
  }),
);

const header = h(
  "header",
  { class: "site-header" },
  h("div", { class: "site-header__inner" }, brand, nav),
);

const persistBanner = h("div", {
  id: "persist-banner",
  class: "persist-banner",
  role: "status",
  hidden: true,
});

const updateBanner = h(
  "div",
  { id: "update-banner", class: "update-banner", role: "status", hidden: true },
  icon("refresh"),
  h("span", { class: "update-banner__text" }, "새 버전이 준비됐어요. 새로고침하면 최신 내용으로 열려요."),
  h(
    "button",
    {
      type: "button",
      class: "btn btn--sm btn--primary",
      "data-testid": "update-reload",
      onclick: () => window.location.reload(),
    },
    "새로고침",
  ),
  h(
    "button",
    {
      type: "button",
      class: "btn btn--sm btn--ghost",
      "data-testid": "update-dismiss",
      "aria-label": "업데이트 안내 닫기",
      onclick: () => {
        updateBanner.hidden = true;
      },
    },
    "나중에",
  ),
);

function showUpdateBanner(): void {
  updateBanner.hidden = false;
}

window.addEventListener("study-fortune:update-ready", showUpdateBanner);

const main = h("main", { id: "main", class: "site-main", tabindex: -1 });
const dialogRoot = h("div", { id: "dialog-root" });
const live = h("div", {
  id: "sr-announcer",
  class: "sr-only",
  "aria-live": "polite",
  "aria-atomic": "true",
});

const updateLogButton = h(
  "button",
  {
    type: "button",
    class: "footer-link",
    "data-testid": "update-log-open",
    onclick: () => openUpdateLogDialog(dialogRoot, undefined, updateLogButton),
  },
  icon("history"),
  h("span", null, "업데이트 내역"),
);

const footer = h(
  "footer",
  { class: "site-footer" },
  h(
    "div",
    { class: "site-footer__inner" },
    h("p", { class: "footer-disclaimer" }, PACKS[0].disclaimer),
    h(
      "div",
      { class: "footer-row" },
      h(
        "p",
        { class: "footer-note" },
        "이름·학교·학년을 묻지 않아요 · 기록은 이 기기에만 저장돼요 · 광고·결제 없음",
      ),
      h(
        "div",
        { class: "footer-links" },
        h(
          "a",
          { class: "footer-link", href: hashForRoute("help"), "data-testid": "footer-help-link" },
          icon("help"),
          h("span", null, "도움말"),
        ),
        updateLogButton,
      ),
    ),
  ),
);

app.append(skipButton, header, updateBanner, persistBanner, main, footer);
document.body.append(live, dialogRoot);

/* -------------------------------- 렌더링 -------------------------------- */

function applySettingsToDocument(settings: Settings): void {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.fontSize = settings.fontSize;
  root.dataset.reducedMotion = settings.reducedMotion ? "true" : "false";
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute("content", settings.theme === "night" ? "#14141C" : "#E8E0C0");
  }
}

function cssEscape(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
  return value.replace(/["\\]/g, "\\$&");
}

const viewContext: ViewContext = {
  store,
  ui,
  rerender: () => renderApp({ routeChanged: false }),
  announce: (message: string) => {
    window.clearTimeout(announceTimer);
    live.textContent = "";
    announceTimer = window.setTimeout(() => {
      live.textContent = message;
    }, 80);
  },
};

let currentDestroy: (() => void) | null = null;

function renderApp(options: { routeChanged: boolean }): void {
  const state = store.getState();

  if (route === "card" && !store.todayCard()) {
    router.navigate("home", { replace: true });
    return;
  }

  if (options.routeChanged) resetTransientUi(ui, route);

  if (currentDestroy) {
    currentDestroy();
    currentDestroy = null;
  }
  if (options.routeChanged && route !== "class") classTimer.dispose();

  const active = document.activeElement as HTMLElement | null;
  const previousFocusKey = active?.dataset?.focusKey ?? null;

  applySettingsToDocument(state.settings);

  for (const [navRoute, link] of navLinks) {
    if (navRoute === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  persistBanner.hidden = !state.persistError;
  persistBanner.textContent = state.persistError
    ? "이 브라우저에서는 기록을 저장할 수 없어요. 창을 닫으면 오늘 뽑은 카드와 도감이 사라질 수 있어요."
    : "";

  document.title = documentTitleFor(route);

  const view = VIEWS[route](viewContext);
  main.replaceChildren(view.el);

  if (options.routeChanged) window.scrollTo({ top: 0, behavior: "auto" });

  const focusKey = ui.focusRequest;
  ui.focusRequest = null;

  let target: HTMLElement | null = null;
  if (focusKey) {
    target = main.querySelector<HTMLElement>(`[data-focus-key="${cssEscape(focusKey)}"]`);
  } else if (options.routeChanged) {
    target = main.querySelector<HTMLElement>("[data-page-focus]") ?? main;
  } else if (previousFocusKey) {
    target = main.querySelector<HTMLElement>(`[data-focus-key="${cssEscape(previousFocusKey)}"]`);
  }

  if (target && !(target as HTMLButtonElement).disabled) {
    if (!focusKey && !options.routeChanged) target.focus({ preventScroll: true });
    else target.focus();
  }

  view.afterMount?.();
  currentDestroy = view.destroy ?? null;
}

/* -------------------------------- 라우터 -------------------------------- */

const router = createRouter((next) => {
  route = next;
  renderApp({ routeChanged: true });
});

store.subscribe(() => {
  renderApp({ routeChanged: false });
});

/* ------------------------------ 날짜·수명주기 ----------------------------- */

function syncDate(): void {
  store.refreshDate();
}

window.addEventListener("focus", syncDate);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") syncDate();
});
window.setInterval(syncDate, 30_000);

// 다음 자정 직후에 날짜를 한 번 더 확인한다. (자정을 넘겨 켜 둔 화면 대비)
let midnightTimer: number | undefined;
function scheduleMidnightSync(): void {
  window.clearTimeout(midnightTimer);
  const now = new Date();
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2, 0);
  midnightTimer = window.setTimeout(() => {
    syncDate();
    scheduleMidnightSync();
  }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
}
scheduleMidnightSync();

/* ------------------------------ 서비스 워커 ------------------------------ */

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const swUrl = new URL("sw.js", document.baseURI);
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .register(swUrl, { updateViaCache: "none" })
      .then((registration) => {
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              showUpdateBanner();
            }
          });
        });
        if (hadController) {
          navigator.serviceWorker.addEventListener("controllerchange", showUpdateBanner);
        }
      })
      .catch(() => {
        // 오프라인 캐시 없이도 앱의 모든 기능은 그대로 동작한다.
      });
  });
}

/* --------------------------- 여러 탭 상태 동기화 --------------------------- */

window.addEventListener("storage", (event) => {
  if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) {
    store.reloadFromStorage();
  }
});

/* -------------------------------- 시작 -------------------------------- */

route = router.current();
renderApp({ routeChanged: false });
router.start();
