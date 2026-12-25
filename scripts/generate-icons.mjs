#!/usr/bin/env node
/**
 * PWA 아이콘 PNG를 만든다. (public/icons)
 * 사용: npm run icons
 * Playwright Chromium으로 SVG를 PNG로 렌더링한 뒤 브라우저를 닫는다.
 */
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../public/icons");
mkdirSync(outDir, { recursive: true });

/** maskable이면 안전 영역(가운데 80%) 안에 그림을 둔다. */
function iconSvg(size, maskable) {
  const inset = maskable ? size * 0.14 : 0;
  const scale = maskable ? 0.72 : 1;
  const content = `
    <rect x="4" y="4" width="56" height="56" rx="11" fill="#F2E9CF" stroke="#1B1A17" stroke-width="4"/>
    <path d="M6 20h52M6 44h52" stroke="#1B1A17" stroke-width="1.4" stroke-dasharray="2 4" opacity=".35"/>
    <path d="M32 50V29" fill="none" stroke="#1B1A17" stroke-width="4" stroke-linecap="round"/>
    <path d="M32 35c-9 0-14-5-15-13 9 0 14 4 15 13Z" fill="#2E8B57" stroke="#1B1A17" stroke-width="3" stroke-linejoin="round"/>
    <path d="M32 29c1-9 6-13 15-13-1 9-6 13-15 13Z" fill="#D95D1E" stroke="#1B1A17" stroke-width="3" stroke-linejoin="round"/>
    <path d="M20 50h24" fill="none" stroke="#1B1A17" stroke-width="4" stroke-linecap="round"/>
  `;
  const groupSize = 64 * scale;
  const translate = (size - groupSize) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <rect width="${size}" height="${size}" fill="#E8E0C0"/>
    <g transform="translate(${translate} ${translate}) scale(${scale})">${content}</g>
  </svg>`;
}

const targets = [
  { file: "icon-192.png", size: 192, maskable: false },
  { file: "icon-512.png", size: 512, maskable: false },
  { file: "icon-maskable-512.png", size: 512, maskable: true },
  { file: "apple-touch-icon.png", size: 180, maskable: false },
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
  for (const target of targets) {
    await page.setViewportSize({ width: target.size, height: target.size });
    await page.setContent(
      `<!doctype html><html><head><style>html,body{margin:0;padding:0;overflow:hidden;background:#E8E0C0}svg{display:block;width:100vw;height:100vh}</style></head><body>${iconSvg(target.size, target.maskable)}</body></html>`,
    );
    await page.screenshot({ path: resolve(outDir, target.file), type: "png" });
    console.log(`만듦: public/icons/${target.file} (${target.size}px${target.maskable ? ", maskable" : ""})`);
  }
} finally {
  await browser.close();
}
