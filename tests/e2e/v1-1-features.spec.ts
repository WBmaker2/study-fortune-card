import { expect, test } from "@playwright/test";
import type { ConsoleMessage, Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const DISCLAIMER = "재미와 응원을 위한 카드 · 미래를 예언하지 않아요";
const SHOTS_DIR = resolve(tmpdir(), "study-fortune-card-e2e");
mkdirSync(SHOTS_DIR, { recursive: true });

function localDate(year: number, month: number, day: number, hour = 9): Date {
  return new Date(year, month - 1, day, hour, 0, 0, 0);
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes(), 0, 0);
}

async function gotoAt(page: Page, date: Date, hash = "#/home"): Promise<void> {
  await page.clock.setFixedTime(date);
  await page.goto(`/${hash}`);
}

async function moveToDay(page: Page, date: Date): Promise<void> {
  await page.clock.setFixedTime(date);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

async function readStored<T>(page: Page, key: string): Promise<T> {
  return (await page.evaluate(
    (storageKey) => JSON.parse(localStorage.getItem(`study-fortune:v1:${storageKey}`) ?? "null"),
    key,
  )) as T;
}

async function readCard(page: Page) {
  const face = page.getByTestId("card-face");
  await expect(face).toBeVisible();
  return {
    id: (await face.getAttribute("data-card-id")) ?? "",
    category: ((await page.getByTestId("card-category").textContent()) ?? "").trim(),
    title: ((await page.getByTestId("card-title").textContent()) ?? "").trim(),
    message: ((await page.getByTestId("card-message").textContent()) ?? "").trim(),
    action: ((await page.getByTestId("card-action").textContent()) ?? "").trim(),
    question: ((await page.getByTestId("card-question").textContent()) ?? "").trim(),
    time: ((await page.getByTestId("card-time").textContent()) ?? "").trim(),
  };
}

async function drawToday(page: Page) {
  await page.getByTestId("draw-button").click();
  await expect(page.getByTestId("card-title")).toBeVisible();
  return readCard(page);
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

/* ============================== A. 카드 팩 ============================== */

test("카드 팩 전환·하루 한 장 잠금·계절 팩 12일 완주 축하 @core", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  const day1 = localDate(2026, 12, 25);
  const day2 = addLocalDays(day1, 1);
  await gotoAt(page, day1);
  await expect(page.getByTestId("home-pack")).toContainText("기본 48장 팩");
  const baseCard = await drawToday(page);

  // 설정에서 팩 고르기
  await page.locator('a[data-nav="settings"]').click();
  await expect(page.locator("h1")).toHaveText("설정");
  await expect(page.locator(".pack-option")).toHaveCount(5);
  await expect(page.getByTestId("pack-base")).toBeChecked();
  await page.locator('.pack-option:has([data-testid="pack-exam"])').click();
  await expect(page.getByTestId("pack-exam")).toBeChecked();
  await expect(page.getByTestId("settings-status")).toContainText("「시험 기간」 팩으로 바꿨어요");
  await expect(page.getByTestId("pack-today-note")).toContainText("기본 48장");
  expect(await readStored<{ active: string; lastDraw: { date: string; packId: string } }>(page, "packs")).toMatchObject({
    active: "exam",
    lastDraw: { date: "2026-12-25", packId: "base" },
  });

  // 하루 한 장은 모든 팩을 합쳐서 지킨다
  await page.locator(".brand").click();
  await expect(page).toHaveURL(/#\/home$/);
  await expect(page.getByTestId("home-pack")).toContainText("시험 기간 팩");
  await expect(page.getByTestId("draw-blocked")).toContainText("「기본 48장」 팩에서 오늘 카드를 뽑았어요");
  await expect(page.getByTestId("draw-button")).toHaveCount(0);
  await page.getByTestId("blocked-return").click();
  await expect(page.getByTestId("ticket-title")).toHaveText(baseCard.title);
  await expect(page.getByTestId("home-pack")).toContainText("기본 48장 팩");

  // 다시 시험 기간 팩으로 바꾸고 다음 날 뽑기
  await page.locator('a[data-nav="settings"]').click();
  await page.locator('.pack-option:has([data-testid="pack-exam"])').click();
  await page.locator(".brand").click();
  await moveToDay(page, day2);
  await expect(page.getByTestId("home-date")).toHaveText("2026년 12월 26일 토요일");
  await expect(page.getByTestId("draw-blocked")).toHaveCount(0);
  const examFirst = await drawToday(page);
  await expect(page.locator(".view-bar .folio")).toContainText("시험 기간");
  await expect(page.getByTestId("collection-status")).toContainText("도감 1 / 12 보기");
  await expect(page.getByTestId("cycle-complete")).toHaveCount(0);

  // 12일 동안 시험 기간 팩 카드를 모두 모은다
  const seen = new Set<string>([examFirst.id]);
  for (let index = 1; index < 12; index += 1) {
    await moveToDay(page, addLocalDays(day2, index));
    await expect(page.getByTestId("draw-button")).toBeVisible();
    await page.getByTestId("draw-button").click();
    await expect(page.getByTestId("card-title")).toBeVisible();
    const card = await readCard(page);
    expect(seen.has(card.id), `같은 바퀴에서 중복: ${card.title}`).toBe(false);
    seen.add(card.id);
    await expect(page.getByTestId("collection-status")).toContainText(`도감 ${index + 1} / 12`);
    if (index === 11) {
      await expect(page.getByTestId("cycle-complete")).toContainText("「시험 기간」 팩의 카드 12장을 모두 모았어요!");
    } else {
      await expect(page.getByTestId("cycle-complete")).toHaveCount(0);
    }
  }
  expect(seen.size).toBe(12);

  // 도감 완성 표시
  await page.getByTestId("card-collection-link").click();
  await expect(page.getByTestId("collection-progress")).toHaveText("12 / 12");
  await expect(page.getByTestId("collection-cycle")).toHaveText("1바퀴째");
  await expect(page.getByTestId("collection-complete")).toContainText("「시험 기간」 팩의 카드 12장을 모두 모았어요");
  await expect(page.locator(".tile--owned")).toHaveCount(12);
  await expect(page.locator(".tile--locked")).toHaveCount(0);
  await page.getByTestId("collection-home-link").click();
  await expect(page.getByTestId("home-progress")).toHaveText("12 / 12");

  // 13일째: 새 바퀴, 축하 배너 없음
  await moveToDay(page, addLocalDays(day2, 12));
  await expect(page.getByTestId("draw-button")).toBeVisible();
  await drawToday(page);
  await expect(page.getByTestId("cycle-complete")).toHaveCount(0);
  await expect(page.getByTestId("collection-status")).toContainText("도감 12 / 12");

  // 우리 반 카드도 지금 고른 팩 기준
  await page.locator('a[data-nav="class"]').click();
  await expect(page.locator(".class-footnote")).toContainText("시험 기간");
  await expect(page.getByTestId("class-card").getByTestId("card-title")).not.toBeEmpty();

  // 새로고침해도 팩과 기록 유지
  await page.reload();
  await expect(page.getByTestId("class-card").getByTestId("card-title")).not.toBeEmpty();
  expect(errors).toEqual([]);
});

/* ============================== B. 복사·TTS·인쇄 ============================== */

test("문장 복사·카드 읽어주기·인쇄 스타일과 미니 카드 인쇄", async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  await context.addInitScript(() => {
    const w = window as unknown as {
      __speechCalls: string[];
      SpeechSynthesisUtterance: unknown;
      speechSynthesis: unknown;
    };
    w.__speechCalls = [];
    class FakeUtterance {
      text: string;
      lang = "";
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    w.SpeechSynthesisUtterance = FakeUtterance;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speak(utterance: FakeUtterance) {
          w.__speechCalls.push(`speak:${utterance.text}`);
          window.setTimeout(() => utterance.onend?.(), 350);
        },
        cancel() {
          w.__speechCalls.push("cancel");
        },
        getVoices() {
          return [];
        },
      },
    });
  });
  const page = await context.newPage();
  const errors = trackErrors(page);
  await gotoAt(page, localDate(2026, 12, 25));
  const card = await drawToday(page);

  // 문장 복사
  await page.getByTestId("copy-card").click();
  await expect(page.getByTestId("save-status")).toContainText("카드 문장을 복사했어요");
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain(`[오늘의 공부 카드 · ${card.category}] ${card.title}`);
  expect(clip).toContain(card.message);
  expect(clip).toContain(`오늘의 미션: ${card.action} (${card.time})`);
  expect(clip).toContain(`생각해 보기: ${card.question}`);
  expect(clip).toContain(DISCLAIMER);

  // 카드 읽어주기 (가짜 speechSynthesis)
  const tts = page.getByTestId("tts-button");
  await expect(tts).toBeVisible();
  await tts.click();
  await expect(tts).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("save-status")).toContainText("카드를 읽어 주고 있어요");
  const spoken = await page.evaluate(
    () => (window as unknown as { __speechCalls: string[] }).__speechCalls.find((call) => call.startsWith("speak:")) ?? "",
  );
  expect(spoken).toContain(card.title);
  expect(spoken).toContain(card.action);
  expect(spoken).toContain(DISCLAIMER);
  await expect(tts).toHaveAttribute("aria-pressed", "false", { timeout: 4000 });
  await expect(page.getByTestId("save-status")).toContainText("카드 읽어주기를 마쳤어요");

  // 인쇄 미디어: 카드만 밝은 종이 테마로
  await expect(page.getByTestId("print-card")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const cardPrint = await page.evaluate(() => ({
    header: getComputedStyle(document.querySelector(".site-header")!).display,
    footer: getComputedStyle(document.querySelector(".site-footer")!).display,
    side: getComputedStyle(document.querySelector(".card-side")!).display,
    face: getComputedStyle(document.querySelector(".card-face")!).display,
    bg: getComputedStyle(document.body).backgroundColor,
  }));
  expect(cardPrint.header).toBe("none");
  expect(cardPrint.footer).toBe("none");
  expect(cardPrint.side).toBe("none");
  expect(cardPrint.face).not.toBe("none");
  expect(cardPrint.bg).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({ media: "screen" });

  // 도감 → 미니 카드 인쇄 화면
  await page.getByTestId("card-collection-link").click();
  await expect(page.getByTestId("collection-print")).toBeVisible();
  await page.getByTestId("print-sheet-link").click();
  await expect(page).toHaveURL(/#\/print$/);
  await expect(page.locator("h1")).toHaveText("미니 카드 인쇄");
  await expect(page.getByTestId("mini-card")).toHaveCount(48);
  await expect(page.getByTestId("print-sheet-page")).toHaveCount(6);
  await expect(page.getByTestId("print-sheet-page").first().getByTestId("mini-card")).toHaveCount(8);
  await expect(page.getByTestId("print-sheet-summary")).toContainText("카드 48장 · A4 6쪽");
  await expect(page.getByTestId("mini-card").first()).toContainText(DISCLAIMER);
  await expect(page.getByTestId("mini-card").first()).toContainText("오늘의 미션");

  await page.emulateMedia({ media: "print" });
  const sheetPrint = await page.evaluate(() => {
    const sheet = document.querySelector(".print-sheet")!;
    return {
      header: getComputedStyle(document.querySelector(".site-header")!).display,
      toolbar: getComputedStyle(document.querySelector(".print-toolbar")!).display,
      sheets: getComputedStyle(document.querySelector(".print-sheets")!).display,
      pageBreak: getComputedStyle(sheet).getPropertyValue("break-after"),
    };
  });
  expect(sheetPrint.header).toBe("none");
  expect(sheetPrint.toolbar).toBe("none");
  expect(sheetPrint.sheets).toBe("block");
  expect(["page", "always"]).toContain(sheetPrint.pageBreak);
  await page.emulateMedia({ media: "screen" });

  // 인쇄 버튼이 다른 화면에도 있다
  await page.locator('a[data-nav="class"]').click();
  await expect(page.getByTestId("class-print")).toBeVisible();
  await page.locator('a[data-nav="settings"]').click();
  await page.getByRole("link", { name: "도움말 보기" }).click();
  await expect(page.getByTestId("help-print")).toBeVisible();

  expect(errors).toEqual([]);
  await context.close();
});

/* ============================== C. 백업 ============================== */

test("백업 내보내기와 불러오기(2차 확인·잘못된 파일 안내)", async ({ browser }) => {
  test.setTimeout(90_000);
  const day1 = localDate(2026, 12, 25);
  const day2 = addLocalDays(day1, 1);
  const contextA = await browser.newContext();
  const pageA = await contextA.newPage();
  const errorsA = trackErrors(pageA);

  await gotoAt(pageA, day1);
  const baseCard = await drawToday(pageA);
  await pageA.getByTestId("intent-toggle").click();
  await pageA.locator('a[data-nav="settings"]').click();
  await pageA.locator('.pack-option:has([data-testid="pack-exam"])').click();
  await pageA.locator(".brand").click();
  await moveToDay(pageA, day2);
  const examCard = await drawToday(pageA);
  await pageA.getByTestId("intent-toggle").click();
  await pageA.locator('a[data-nav="settings"]').click();
  await pageA.locator('label.choice:has([data-testid="theme-night"])').click();
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "night");

  const downloadPromise = pageA.waitForEvent("download");
  await pageA.getByTestId("backup-export").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("study-fortune-backup_20261226.json");
  const backupPath = resolve(SHOTS_DIR, "backup-export.json");
  await download.saveAs(backupPath);
  const rawBackup = JSON.parse(readFileSync(backupPath, "utf8"));
  expect(rawBackup.app).toBe("study-fortune-card");
  expect(rawBackup.schemaVersion).toBe(2);
  expect(rawBackup.activePackId).toBe("exam");
  expect(rawBackup.packs.base.collection).toEqual([baseCard.id]);
  expect(rawBackup.packs.exam.collection).toEqual([examCard.id]);
  expect(rawBackup.settings.theme).toBe("night");
  expect(rawBackup.lastDraw).toEqual({ date: "2026-12-26", packId: "exam" });
  await expect(pageA.getByTestId("backup-status")).toContainText("백업 파일을 내보냈어요");

  // 다른 기기(새 컨텍스트)에서 불러오기
  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  const errorsB = trackErrors(pageB);
  await gotoAt(pageB, day2, "#/settings");
  const input = pageB.getByTestId("backup-file-input");

  await input.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{not json") });
  await expect(pageB.getByTestId("import-error")).toContainText("JSON 형식이 아니에요");
  await input.setInputFiles({
    name: "other.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ app: "other", schemaVersion: 2, packs: {} })),
  });
  await expect(pageB.getByTestId("import-error")).toContainText("백업 파일이 아니에요");
  await expect(pageB.getByTestId("import-dialog")).toHaveCount(0);

  await input.setInputFiles(backupPath);
  const dialog = pageB.getByTestId("import-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("「시험 기간」 팩이 기준이 돼요");
  await expect(dialog).toContainText("카드 2장, 뽑은 기록 2일, 의향 2개, 팩 2개");
  await pageB.getByTestId("import-cancel").click();
  await expect(dialog).toHaveCount(0);
  await expect(pageB.getByTestId("backup-import-open")).toBeFocused();
  expect(await readStored<{ active: string }>(pageB, "packs")).toMatchObject({ active: "base" });

  await input.setInputFiles(backupPath);
  await expect(dialog).toBeVisible();
  await pageB.getByTestId("import-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(pageB.getByTestId("settings-status")).toContainText("백업을 불러왔어요");
  await expect(pageB.getByTestId("settings-status")).toBeFocused();
  await expect(pageB.locator("html")).toHaveAttribute("data-theme", "night");

  // 오늘 카드·팩·도감이 되살아난다
  await pageB.locator(".brand").click();
  await expect(pageB.getByTestId("ticket-title")).toHaveText(examCard.title);
  await expect(pageB.getByTestId("home-pack")).toContainText("시험 기간 팩");
  await expect(pageB.getByTestId("home-progress")).toHaveText("1 / 12");

  await pageB.locator('a[data-nav="settings"]').click();
  await expect(pageB.locator('.pack-option:has([data-testid="pack-base"])')).toContainText("도감 1/48");
  await pageB.locator('.pack-option:has([data-testid="pack-base"])').click();
  await expect(pageB.locator(".pack-option.is-active")).toContainText("기본 48장");
  await pageB.locator(".brand").click();
  await expect(pageB.getByTestId("draw-blocked")).toContainText("시험 기간");

  await pageB.reload();
  await expect(pageB.locator("html")).toHaveAttribute("data-theme", "night");
  await expect(pageB.getByTestId("home-pack")).toContainText("기본 48장 팩");

  expect(errorsA).toEqual([]);
  expect(errorsB).toEqual([]);
  await contextA.close();
  await contextB.close();
});

/* ============================== D. 탭 동기화·업데이트 배너 ============================== */

test("여러 탭 상태 동기화와 새 버전 업데이트 배너", async ({ browser }) => {
  const context = await browser.newContext();
  const pageA = await context.newPage();
  const pageB = await context.newPage();
  const errors = trackErrors(pageA);
  await gotoAt(pageA, localDate(2026, 12, 25));
  await pageB.clock.setFixedTime(localDate(2026, 12, 25));
  await pageB.goto("/");
  await expect(pageB.getByTestId("draw-button")).toBeVisible();

  // 탭 A에서 뽑으면 탭 B도 새로고침 없이 같은 카드를 보여 준다
  const card = await drawToday(pageA);
  await expect(pageB.getByTestId("ticket-title")).toHaveText(card.title);
  await expect(pageB.getByTestId("home-progress")).toHaveText("1 / 48");

  // 설정 변경·팩 전환도 탭 B에 반영된다
  await pageA.locator('a[data-nav="settings"]').click();
  await pageA.locator('label.choice:has([data-testid="theme-night"])').click();
  await expect(pageB.locator("html")).toHaveAttribute("data-theme", "night");
  await pageA.locator('.pack-option:has([data-testid="pack-exam"])').click();
  await expect(pageB.getByTestId("draw-blocked")).toContainText("기본 48장");
  await expect(pageB.getByTestId("home-pack")).toContainText("시험 기간 팩");

  // 업데이트 배너
  const banner = pageB.locator("#update-banner");
  await expect(banner).toBeHidden();
  await pageB.evaluate(() => window.dispatchEvent(new Event("study-fortune:update-ready")));
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("새 버전이 준비됐어요");
  await pageB.getByTestId("update-dismiss").click();
  await expect(banner).toBeHidden();

  await pageB.evaluate(() => window.dispatchEvent(new Event("study-fortune:update-ready")));
  await expect(banner).toBeVisible();
  await Promise.all([pageB.waitForEvent("load"), pageB.getByTestId("update-reload").click()]);
  await expect(pageB.locator("h1")).toHaveText("오늘의 공부 카드");
  await expect(pageB.locator("html")).toHaveAttribute("data-theme", "night");
  await expect(pageB.locator("#update-banner")).toBeHidden();

  expect(errors).toEqual([]);
  await context.close();
});

/* ============================== E. 교실 도구·돌아보기 ============================== */

test("질문 타이머·도전 카운트 0으로·최근 30일 돌아보기·수업 꾸러미 @core", async ({ page }) => {
  const errors = trackErrors(page);
  const day = localDate(2026, 12, 25);
  await gotoAt(page, day, "#/class");

  // 도전 카운트 0으로 되돌리기
  await page.getByTestId("class-plus").click();
  await page.getByTestId("class-plus").click();
  await page.getByTestId("class-plus").click();
  await expect(page.getByTestId("class-count")).toHaveText("3명");
  await expect(page.getByTestId("class-count-reset")).toBeEnabled();
  await page.getByTestId("class-count-reset").click();
  await expect(page.getByTestId("class-count")).toHaveText("0명");
  await expect(page.getByTestId("class-count-reset")).toBeDisabled();
  await expect(page.getByTestId("class-plus")).toBeFocused();
  expect(await readStored(page, "classCounts")).toEqual({ date: "2026-12-25", count: 0 });

  // 질문 크게 보기 + 이야기 타이머
  await page.getByTestId("class-question-toggle").click();
  await expect(page.getByTestId("class-timer")).toBeVisible();
  const display = page.getByTestId("class-timer-display");
  await expect(display).toHaveText("03:00");
  await page.getByTestId("class-timer-1").click();
  await expect(display).toHaveText("01:00");
  await expect(page.getByTestId("class-timer-1")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("class-timer-toggle").click();
  await expect(page.getByTestId("class-timer-toggle")).toContainText("일시정지");

  // 가짜 시계로 61초 뒤로 이동하면 실제 타이머 tick이 0을 감지한다
  await page.clock.setFixedTime(new Date(day.getTime() + 61_000));
  await expect(display).toHaveText("00:00", { timeout: 5000 });
  await expect(page.getByTestId("class-timer-status")).toHaveText("시간이 다 됐어요. 이야기를 나눠 봐요.");
  await page.getByTestId("class-timer-toggle").click();
  await expect(page.getByTestId("class-timer-toggle")).toContainText("일시정지");
  await page.getByTestId("class-timer-reset").click();
  await expect(display).toHaveText("01:00");
  await expect(page.getByTestId("class-timer-toggle")).toContainText("시작");
  await page.getByTestId("class-timer-3").click();
  await expect(display).toHaveText("03:00");
  await expect(page.getByTestId("class-question-print")).toBeVisible();

  // 질문 인쇄: 질문 패널만 남기고 타이머·카운터·버튼은 숨긴다
  await page.emulateMedia({ media: "print" });
  const printHidden = await page.evaluate(() => ({
    timer: getComputedStyle(document.querySelector(".class-timer")!).display,
    counter: getComputedStyle(document.querySelector(".class-counter")!).display,
    actions: getComputedStyle(document.querySelector(".class-question__actions")!).display,
    question: getComputedStyle(document.querySelector(".class-question")!).display,
  }));
  expect(printHidden.timer).toBe("none");
  expect(printHidden.counter).toBe("none");
  expect(printHidden.actions).toBe("none");
  expect(printHidden.question).not.toBe("none");
  await page.emulateMedia({ media: "screen" });

  // 최근 30일 돌아보기: 기록을 심고 설정에서 확인
  await page.evaluate(() => {
    const intentions = {
      "2026-12-20": { cardId: "start-01", planned: true, answer: "done", answeredAt: 1 },
      "2026-12-21": { cardId: "focus-01", planned: true, answer: "not-yet", answeredAt: 1 },
      "2026-12-22": { cardId: "rest-01", planned: true, answer: "skipped", answeredAt: 1 },
      "2026-12-24": { cardId: "focus-02", planned: true, answer: null, answeredAt: null },
    };
    localStorage.setItem("study-fortune:v1:intentions", JSON.stringify(intentions));
  });
  await page.locator('a[data-nav="settings"]').click();
  await page.reload();
  await expect(page.getByTestId("stats-body")).toBeVisible();
  await expect(page.getByTestId("stats-planned")).toContainText("4");
  await expect(page.getByTestId("stats-done")).toContainText("1");
  await expect(page.getByTestId("stats-not-yet")).toContainText("1");
  await expect(page.getByTestId("stats-skipped")).toContainText("1");
  await expect(page.getByTestId("stats-days").locator(".stats-day")).toHaveCount(30);
  await expect(page.getByTestId("stats-days")).toHaveAttribute("aria-label", /했어요 1일, 아직이에요 1일, 건너뛰기 1일/);
  await expect(page.locator('.stats-cat[data-category="focus"] .stats-cat__count')).toHaveText("2번");
  await expect(page.locator('.stats-cat[data-category="start"] .stats-cat__count')).toHaveText("1번");
  await expect(page.locator('.stats-cat[data-category="connect"] .stats-cat__count')).toHaveText("0번");

  // 기록이 없으면 빈 안내
  await page.evaluate(() => localStorage.removeItem("study-fortune:v1:intentions"));
  await page.reload();
  await expect(page.getByTestId("stats-empty")).toContainText("아직 돌아볼 기록이 없어요");

  // 수업 꾸러미·가정 연계 안내
  await page.getByRole("link", { name: "도움말 보기" }).click();
  await expect(page.locator(".view--help")).toContainText("수업에서 이렇게 써 보세요");
  await expect(page.locator(".view--help")).toContainText("도입 (3분)");
  await expect(page.locator(".view--help")).toContainText("가정 연계");
  await expect(page.locator(".pack-guide__item")).toHaveCount(5);
  await expect(page.getByTestId("help-print")).toBeVisible();

  expect(errors).toEqual([]);
});
