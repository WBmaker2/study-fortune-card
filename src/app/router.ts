export type RouteName =
  | "home"
  | "card"
  | "collection"
  | "class"
  | "settings"
  | "help"
  | "print";

export const ROUTE_PATHS: Record<RouteName, string> = {
  home: "/home",
  card: "/card",
  collection: "/collection",
  class: "/class",
  settings: "/settings",
  help: "/help",
  print: "/print",
};

export const ROUTE_TITLES: Record<RouteName, string> = {
  home: "오늘의 공부 카드",
  card: "오늘의 카드",
  collection: "카드 도감",
  class: "우리 반 카드",
  settings: "설정",
  help: "도움말",
  print: "미니 카드 인쇄",
};

const APP_TITLE = "오늘의 공부 운세 카드";

export function hashForRoute(route: RouteName): string {
  return `#${ROUTE_PATHS[route]}`;
}

/** 해시에서 경로를 읽는다. 모르는 경로면 null. */
export function parseRoute(hash: string): RouteName | null {
  const normalized = hash.replace(/^#/, "").split("?")[0].replace(/\/+$/, "") || "/";
  const found = (Object.keys(ROUTE_PATHS) as RouteName[]).find(
    (route) => ROUTE_PATHS[route] === normalized,
  );
  return found ?? null;
}

export function documentTitleFor(route: RouteName): string {
  return `${ROUTE_TITLES[route]} · ${APP_TITLE}`;
}

export interface Router {
  current(): RouteName;
  navigate(route: RouteName, options?: { replace?: boolean }): void;
  start(): () => void;
}

export function createRouter(onChange: (route: RouteName) => void): Router {
  function readLocation(): RouteName {
    const parsed = parseRoute(window.location.hash);
    if (parsed === null) {
      window.history.replaceState(null, "", hashForRoute("home"));
      return "home";
    }
    return parsed;
  }

  let currentRoute: RouteName = readLocation();

  function setRoute(route: RouteName): void {
    if (route === currentRoute) return;
    currentRoute = route;
    onChange(route);
  }

  function navigate(route: RouteName, options: { replace?: boolean } = {}): void {
    const hash = hashForRoute(route);
    if (window.location.hash === hash) {
      // 같은 경로를 다시 눌러도 화면은 그대로 둔다.
      return;
    }
    if (options.replace) {
      window.history.replaceState(null, "", hash);
      setRoute(route);
    } else {
      window.location.hash = hash;
    }
  }

  function handleHashChange(): void {
    const next = readLocation();
    setRoute(next);
  }

  return {
    current: () => currentRoute,
    navigate,
    start() {
      window.addEventListener("hashchange", handleHashChange);
      return () => window.removeEventListener("hashchange", handleHashChange);
    },
  };
}
