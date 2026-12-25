export type IconName =
  | "sprout"
  | "lamp"
  | "wave"
  | "bridge"
  | "home"
  | "grid"
  | "users"
  | "sliders"
  | "help"
  | "info"
  | "check"
  | "close"
  | "plus"
  | "minus"
  | "download"
  | "image"
  | "arrow-left"
  | "arrow-right"
  | "fullscreen"
  | "history"
  | "lock"
  | "sparkle"
  | "clock"
  | "question"
  | "trash"
  | "sun"
  | "moon"
  | "book"
  | "copy"
  | "printer"
  | "volume"
  | "pause"
  | "play"
  | "refresh"
  | "upload"
  | "timer";

type ShapeTag = "path" | "circle" | "rect" | "line" | "polyline";
type Shape = readonly [tag: ShapeTag, attrs: Record<string, string | number>];

/**
 * 직접 그린 인라인 SVG 아이콘 모음.
 * `<use>` 외부 참조 없이 실제 도형을 넣어 PNG 저장(html-to-image)에서도 그대로 보인다.
 */
const ICON_SHAPES: Record<IconName, readonly Shape[]> = {
  sprout: [
    ["path", { d: "M12 21v-8.2" }],
    ["path", { d: "M12 13.4c-4.1 0-6.4-2.2-6.7-5.9 4.1-.2 6.4 1.9 6.7 5.9Z" }],
    ["path", { d: "M12 11.2c.2-3.9 2.6-6 6.9-5.8-.3 4.1-2.7 6-6.9 5.8Z" }],
    ["path", { d: "M7 21h10" }],
  ],
  lamp: [
    ["path", { d: "M9.1 13.9a5.4 5.4 0 1 1 5.8 0c-.5.9-.8 1.8-.9 2.8h-4c-.1-1-.4-1.9-.9-2.8Z" }],
    ["path", { d: "M9.9 19.2h4.2" }],
    ["path", { d: "M10.7 21.2h2.6" }],
    ["path", { d: "M12 1.8v1.3" }],
    ["path", { d: "M4.4 4.6 5.4 5.6" }],
    ["path", { d: "M19.6 4.6l-1 1" }],
    ["path", { d: "M2.6 10.3h1.5" }],
    ["path", { d: "M19.9 10.3h1.5" }],
  ],
  wave: [
    ["path", { d: "M2 7c.6.5 1.2 1 2.5 1C7 8 7 6 9.5 6c2.6 0 2.4 2 5 2 1.3 0 1.9-.5 2.5-1" }],
    ["path", { d: "M2 13c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 1.3 0 1.9-.5 2.5-1" }],
    ["path", { d: "M2 19c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 1.3 0 1.9-.5 2.5-1" }],
  ],
  bridge: [
    ["path", { d: "M2.5 14.5h19" }],
    ["path", { d: "M3 13.8C3 8.6 7 5 12 5s9 3.6 9 8.8" }],
    ["path", { d: "M7.5 14.5v-3.4" }],
    ["path", { d: "M12 14.5V5.2" }],
    ["path", { d: "M16.5 14.5v-3.4" }],
    ["path", { d: "M3 19.2c1.4-.9 2.8-.9 4.2 0s2.8.9 4.2 0 2.8-.9 4.2 0 2.8.9 4.2 0 1.4-.6 2.2-.3" }],
  ],
  home: [
    ["path", { d: "M3.5 11.2 12 4l8.5 7.2" }],
    ["path", { d: "M5.8 9.6V20h12.4V9.6" }],
    ["path", { d: "M10 20v-5.2h4V20" }],
  ],
  grid: [
    ["rect", { x: 3.5, y: 3.5, width: 7, height: 7, rx: 1.4 }],
    ["rect", { x: 13.5, y: 3.5, width: 7, height: 7, rx: 1.4 }],
    ["rect", { x: 3.5, y: 13.5, width: 7, height: 7, rx: 1.4 }],
    ["rect", { x: 13.5, y: 13.5, width: 7, height: 7, rx: 1.4 }],
  ],
  users: [
    ["circle", { cx: 9, cy: 8, r: 3.2 }],
    ["path", { d: "M2.8 20c.4-3.4 2.8-5.2 6.2-5.2s5.8 1.8 6.2 5.2" }],
    ["path", { d: "M15.8 4.9a3.2 3.2 0 0 1 0 6.2" }],
    ["path", { d: "M17.8 15.2c2 .6 3.2 2.2 3.5 4.8" }],
  ],
  sliders: [
    ["path", { d: "M4 7h9" }],
    ["circle", { cx: 16, cy: 7, r: 2.2 }],
    ["path", { d: "M18.2 7H20" }],
    ["path", { d: "M4 17h2" }],
    ["circle", { cx: 8.5, cy: 17, r: 2.2 }],
    ["path", { d: "M10.7 17H20" }],
  ],
  help: [
    ["circle", { cx: 12, cy: 12, r: 9 }],
    ["path", { d: "M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.2-2.6 3.8" }],
    ["path", { d: "M12 17.2v.2" }],
  ],
  info: [
    ["circle", { cx: 12, cy: 12, r: 9 }],
    ["path", { d: "M12 11v5.2" }],
    ["path", { d: "M12 7.6v.2" }],
  ],
  check: [["path", { d: "M4.5 12.6l5 5 10-11.2" }]],
  close: [
    ["path", { d: "M6 6l12 12" }],
    ["path", { d: "M18 6 6 18" }],
  ],
  plus: [
    ["path", { d: "M12 5v14" }],
    ["path", { d: "M5 12h14" }],
  ],
  minus: [["path", { d: "M5 12h14" }]],
  download: [
    ["path", { d: "M12 3.5v11.2" }],
    ["path", { d: "M7.5 10.4 12 14.9l4.5-4.5" }],
    ["path", { d: "M4.2 19.8h15.6" }],
  ],
  image: [
    ["rect", { x: 3, y: 4.5, width: 18, height: 15, rx: 2.4 }],
    ["circle", { cx: 8.5, cy: 10, r: 1.6 }],
    ["path", { d: "M4.2 17.6l4.4-4 3.9 3.4 2.5-2.2 4.8 4" }],
  ],
  "arrow-left": [
    ["path", { d: "M19 12H5" }],
    ["path", { d: "M11 6l-6 6 6 6" }],
  ],
  "arrow-right": [
    ["path", { d: "M5 12h14" }],
    ["path", { d: "M13 6l6 6-6 6" }],
  ],
  fullscreen: [
    ["path", { d: "M4 9.5V4h5.5" }],
    ["path", { d: "M20 9.5V4h-5.5" }],
    ["path", { d: "M4 14.5V20h5.5" }],
    ["path", { d: "M20 14.5V20h-5.5" }],
  ],
  history: [
    ["path", { d: "M3.6 12a8.4 8.4 0 1 0 2.6-6.1" }],
    ["path", { d: "M3.6 4.4v4h4" }],
    ["path", { d: "M12 7.4V12l3.1 2" }],
  ],
  lock: [
    ["rect", { x: 5, y: 10.8, width: 14, height: 9.6, rx: 2.2 }],
    ["path", { d: "M8.2 10.8V8a3.8 3.8 0 0 1 7.6 0v2.8" }],
    ["path", { d: "M12 14.8v2.2" }],
  ],
  sparkle: [
    ["path", { d: "M11 2.8l2 5.7 5.7 2-5.7 2-2 5.7-2-5.7-5.7-2 5.7-2Z" }],
    ["path", { d: "M19 3.2v3" }],
    ["path", { d: "M17.5 4.7h3" }],
    ["path", { d: "M19.2 16.5v2.6" }],
    ["path", { d: "M17.9 17.8h2.6" }],
  ],
  clock: [
    ["circle", { cx: 12, cy: 12, r: 8.6 }],
    ["path", { d: "M12 7.2V12l3.2 2" }],
  ],
  question: [
    ["path", { d: "M4.5 5.5h15A1.5 1.5 0 0 1 21 7v8a1.5 1.5 0 0 1-1.5 1.5H11l-4.8 3.6v-3.6H4.5A1.5 1.5 0 0 1 3 15V7a1.5 1.5 0 0 1 1.5-1.5Z" }],
    ["path", { d: "M8 9.4h8" }],
    ["path", { d: "M8 12.4h5" }],
  ],
  trash: [
    ["path", { d: "M4 7h16" }],
    ["path", { d: "M9 7V4.6h6V7" }],
    ["path", { d: "M6.4 7l1 12.4h9.2l1-12.4" }],
    ["path", { d: "M10 11v5.2" }],
    ["path", { d: "M14 11v5.2" }],
  ],
  sun: [
    ["circle", { cx: 12, cy: 12, r: 4 }],
    ["path", { d: "M12 2.8v2.2" }],
    ["path", { d: "M12 19v2.2" }],
    ["path", { d: "M2.8 12H5" }],
    ["path", { d: "M19 12h2.2" }],
    ["path", { d: "M5.5 5.5 7 7" }],
    ["path", { d: "M17 17l1.5 1.5" }],
    ["path", { d: "M18.5 5.5 17 7" }],
    ["path", { d: "M7 17l-1.5 1.5" }],
  ],
  moon: [["path", { d: "M20.2 14.6A8.6 8.6 0 0 1 9.4 3.8a8.6 8.6 0 1 0 10.8 10.8Z" }]],
  book: [
    ["path", { d: "M4 5.4c2.8-.8 5.4-.5 8 1 2.6-1.5 5.2-1.8 8-1v13.4c-2.8-.8-5.4-.5-8 1-2.6-1.5-5.2-1.8-8-1Z" }],
    ["path", { d: "M12 6.4V19.8" }],
  ],
  copy: [
    ["rect", { x: 8.5, y: 8.5, width: 11.5, height: 11.5, rx: 2 }],
    ["path", { d: "M5 15.5H4.6A1.6 1.6 0 0 1 3 13.9V4.6A1.6 1.6 0 0 1 4.6 3h9.3A1.6 1.6 0 0 1 15.5 4.6V5" }],
  ],
  printer: [
    ["path", { d: "M7 8V3.6h10V8" }],
    ["rect", { x: 3.6, y: 8, width: 16.8, height: 8.4, rx: 2 }],
    ["rect", { x: 7, y: 14, width: 10, height: 6.4, rx: 1.2 }],
    ["path", { d: "M16.6 11.4h.2" }],
  ],
  volume: [
    ["path", { d: "M4 9.5h3l4.5-4.2v13.4L7 14.5H4Z" }],
    ["path", { d: "M15.2 9.2a4 4 0 0 1 0 5.6" }],
    ["path", { d: "M17.8 6.6a7.6 7.6 0 0 1 0 10.8" }],
  ],
  pause: [
    ["path", { d: "M9 5.2v13.6" }],
    ["path", { d: "M15 5.2v13.6" }],
  ],
  play: [["path", { d: "M8.2 5.4v13.2L18 12Z" }]],
  refresh: [
    ["path", { d: "M20 12a8 8 0 1 1-2.4-5.7" }],
    ["path", { d: "M20 4.6V9h-4.4" }],
  ],
  upload: [
    ["path", { d: "M12 15.6V4.4" }],
    ["path", { d: "M7.5 8.9 12 4.4l4.5 4.5" }],
    ["path", { d: "M4.2 19.8h15.6" }],
  ],
  timer: [
    ["circle", { cx: 12, cy: 13.2, r: 7.8 }],
    ["path", { d: "M12 9.2v4l2.7 1.6" }],
    ["path", { d: "M9.5 2.6h5" }],
  ],
};

const PACK_ICONS: Record<string, IconName> = {
  base: "book",
  exam: "lamp",
  vacation: "wave",
  "new-term": "sprout",
  recharge: "sparkle",
};

/** 카드 팩 ID에 어울리는 아이콘 (모르는 팩은 격자) */
export function packIcon(packId: string): IconName {
  return PACK_ICONS[packId] ?? "grid";
}

const SVG_NS = "http://www.w3.org/2000/svg";

export function icon(name: IconName, className = ""): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", `icon${className ? ` ${className}` : ""}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const [tag, attrs] of ICON_SHAPES[name]) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
      node.setAttribute(key, String(value));
    }
    svg.append(node);
  }
  return svg;
}

export function categoryIcon(category: "start" | "focus" | "rest" | "connect"): SVGSVGElement {
  const name: Record<typeof category, IconName> = {
    start: "sprout",
    focus: "lamp",
    rest: "wave",
    connect: "bridge",
  };
  return icon(name[category]);
}
