export type Child = Node | string | number | null | undefined | false | Child[];

export type AttrValue =
  | string
  | number
  | boolean
  | EventListener
  | undefined
  | null;

export type Attrs = Record<string, AttrValue>;

const PROPERTY_ATTRS = new Set(["value", "checked", "disabled", "selected", "open", "hidden"]);

function appendChildren(parent: Node, children: readonly Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) {
      appendChildren(parent, child);
    } else if (child instanceof Node) {
      parent.appendChild(child);
    } else {
      parent.appendChild(document.createTextNode(String(child)));
    }
  }
}

/**
 * 안전한 DOM 생성 도우미. 문자열은 항상 텍스트 노드로만 들어간다.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") {
        el.className = String(value);
        continue;
      }
      if (key === "text") {
        el.textContent = String(value);
        continue;
      }
      if (key.startsWith("on") && typeof value === "function") {
        el.addEventListener(key.slice(2).toLowerCase(), value);
        continue;
      }
      if (PROPERTY_ATTRS.has(key)) {
        (el as unknown as Record<string, unknown>)[key] = value;
        continue;
      }
      el.setAttribute(key, value === true ? "" : String(value));
    }
  }
  appendChildren(el, children);
  return el;
}
