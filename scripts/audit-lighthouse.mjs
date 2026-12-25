#!/usr/bin/env node
/**
 * Lighthouse 접근성 점수 확인 (로컬 빌드 대상, 외부 전송 없음)
 * 사용: npm run audit:lighthouse  (먼저 빌드를 실행한다)
 * Playwright에 들어 있는 Chromium을 사용한다.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PORT = 4186;
const URL_TO_AUDIT = `http://127.0.0.1:${PORT}/`;

async function waitForServer(url, timeoutMs = 20_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // 아직 서버가 뜨지 않음
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error(`미리 보기 서버가 ${timeoutMs}ms 안에 뜨지 않았습니다: ${url}`);
}

if (!existsSync(resolve(root, "dist/index.html"))) {
  console.error("dist/index.html 이 없습니다. 먼저 npm run build 를 실행해 주세요.");
  process.exit(1);
}

const preview = spawn(
  process.execPath,
  [resolve(root, "node_modules/vite/bin/vite.js"), "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"],
  { cwd: root, stdio: "ignore" },
);

let chrome;
try {
  await waitForServer(URL_TO_AUDIT);
  const chromePath = chromium.executablePath();
  process.env.CHROME_PATH = chromePath;
  chrome = await chromeLauncher.launch({
    chromePath,
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"],
  });

  const result = await lighthouse(URL_TO_AUDIT, {
    port: chrome.port,
    output: "json",
    logLevel: "error",
    onlyCategories: ["accessibility"],
    formFactor: "desktop",
    screenEmulation: { disabled: true },
    throttlingMethod: "provided",
  });
  if (!result || !result.lhr) throw new Error("Lighthouse 결과를 받지 못했습니다.");
  const category = result.lhr.categories.accessibility;
  const score = Math.round((category?.score ?? 0) * 100);
  console.log(`Lighthouse 접근성 점수: ${score} / 100 (${URL_TO_AUDIT})`);

  const failed = category.auditRefs
    .filter((ref) => ref.weight > 0)
    .map((ref) => result.lhr.audits[ref.id])
    .filter((audit) => audit && audit.score !== null && audit.score < 1);
  for (const audit of failed) {
    console.log(`  - ${audit.id}: ${audit.title} (점수 ${audit.score})`);
  }

  if (score < 90) {
    console.error("접근성 점수가 90점보다 낮습니다.");
    process.exitCode = 1;
  }
} catch (error) {
  console.error("Lighthouse 검사를 마치지 못했습니다:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (chrome) {
    try {
      await chrome.kill();
    } catch {
      // 이미 종료됨
    }
  }
  preview.kill("SIGTERM");
}
