import { expect, test } from "@playwright/test";
import type { ConsoleMessage, Page } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";

const DISCLAIMER = "재미와 응원을 위한 카드 · 미래를 예언하지 않아요";
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SHOTS_DIR = resolve(tmpdir(), "study-fortune-card-e2e");
mkdirSync(SHOTS_DIR, { recursive: true });

/* ------------------------------ 도우미 ------------------------------ */

function localDate(year: number, month: number, day: number, hour = 9): Date {
  return new Date(year, month - 1, day, hour, 0, 0, 0);
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    date.getHours(),
    date.getMinutes(),
    0,
    0,
  );
}

function ymd(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function compactYmd(date: Date): string {
  return ymd(date).replaceAll("-", "");
}

async function gotoAt(page: Page, date: Date, hash = "#/home"): Promise<void> {
  await page.clock.setFixedTime(date);
  await page.goto(`/${hash}`);
}

/** 날짜를 바꾸고 앱의 날짜 점검(focus)을 깨운다. 카드 화면이면 홈으로 돌아온다. */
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
    disclaimer: ((await page.getByTestId("card-disclaimer").textContent()) ?? "").trim(),
  };
}

async function drawToday(page: Page) {
  const started = Date.now();
  await page.getByTestId("draw-button").click();
  await expect(page.getByTestId("card-title")).toBeVisible();
  const elapsed = Date.now() - started;
  return { ...(await readCard(page)), elapsed };
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function switchDateWithoutReload(page: Page, date: Date): Promise<void> {
  await moveToDay(page, date);
}

async function expectNoOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => {
    const offenders: string[] = [];
    for (const el of document.querySelectorAll("body *")) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.right > window.innerWidth + 0.5) {
        offenders.push(
          `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} right=${Math.round(rect.right)}`,
        );
      }
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      bodyScrollWidth: document.body.scrollWidth,
      offenders: offenders.slice(0, 8),
      hash: window.location.hash,
    };
  });
  expect(
    metrics.scrollWidth,
    `가로 스크롤이 없어야 한다 (${metrics.hash}) 넘침: ${metrics.offenders.join(", ")}`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
  expect(metrics.bodyScrollWidth, "본문 가로 넘침이 없어야 한다").toBeLessThanOrEqual(metrics.innerWidth);
}

async function tabTo(page: Page, predicate: () => Promise<boolean>, maxPresses = 25): Promise<boolean> {
  for (let i = 0; i < maxPresses; i += 1) {
    if (await predicate()) return true;
    await page.keyboard.press("Tab");
  }
  return predicate();
}

/* ============================== 1. 홈·뽑기 ============================== */

test.describe("홈과 오늘의 카드", () => {
  test("홈 표시 → 뽑기 → 카드 공개·포커스·안내 → 새로고침 유지 → 의향 토글 @core", async ({
    page,
    browserName,
  }) => {
    const errors = trackErrors(page);
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    const day = localDate(2026, 12, 25);
    await gotoAt(page, day);

    await expect(page.locator("h1")).toHaveText("오늘의 공부 카드");
    await expect(page.getByTestId("home-date")).toHaveText("2026년 12월 25일 금요일");
    await expect(page.locator(".footer-disclaimer")).toHaveText(DISCLAIMER);
    await expect(page.getByTestId("home-progress")).toHaveText("0 / 48");
    await expect(page.getByTestId("home-cycle")).toHaveText("1바퀴째");
    await expect(page.locator(".footer-note")).toContainText("이름·학교·학년을 묻지 않아요");
    await expect(page.getByTestId("home-class-link")).toBeVisible();
    const drawButton = page.getByRole("button", { name: "오늘의 카드 뽑기" });
    await expect(drawButton).toBeVisible();
    await expect(page.locator(".btn-pulse")).toHaveCount(1);

    const card = await drawToday(page);
    expect(card.id).toMatch(/^(start|focus|rest|connect)-\d{2}$/);
    expect(["시작", "집중", "회복", "연결"]).toContain(card.category);
    expect(card.title.length).toBeGreaterThanOrEqual(2);
    expect(card.message.length).toBeGreaterThanOrEqual(30);
    expect(card.action.length).toBeGreaterThanOrEqual(4);
    expect(card.question.length).toBeGreaterThanOrEqual(6);
    expect(card.time).toMatch(/^약 \d+분$/);
    expect(card.disclaimer).toBe(DISCLAIMER);
    // 클릭 → 카드 표시 600ms 이내(Chromium 기준). WebKit·Firefox는 자동화 왕복 지연을 감안해 넉넉히 본다.
    expect(card.elapsed).toBeLessThan(browserName === "chromium" ? 600 : 2500);

    // 카드 공개 후 제목으로 포커스 이동 + 스크린리더 안내
    await expect(page.getByTestId("card-title")).toBeFocused();
    await expect(page.locator("#sr-announcer")).toHaveText(`${card.category} 분류, ${card.title} 카드가 나왔어요`);

    // 도감 자동 담김 + 다음 카드 안내
    await expect(page.getByTestId("collection-status")).toContainText("도감에 자동으로 담겼어요");
    await expect(page.getByTestId("collection-status")).toContainText("도감 1 / 48 보기");
    await expect(page.getByTestId("next-card-note")).toContainText("다음 카드는 내일이에요");

    // 의향 토글
    const toggle = page.getByTestId("intent-toggle");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("intent-state")).toContainText("도전 표시를 남겼어요");
    const intentions = await readStored<Record<string, { cardId: string; planned: boolean; answer: string | null }>>(
      page,
      "intentions",
    );
    expect(intentions["2026-12-25"]).toEqual({ cardId: card.id, planned: true, answer: null, answeredAt: null });

    // 다시 누르면 취소
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect((await readStored<Record<string, unknown>>(page, "intentions"))["2026-12-25"]).toBeUndefined();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");

    // 새로고침 후 같은 카드·같은 의향 유지
    await page.reload();
    await expect(page).toHaveURL(/#\/card$/);
    const afterReload = await readCard(page);
    expect(afterReload.id).toBe(card.id);
    expect(afterReload.title).toBe(card.title);
    await expect(page.getByTestId("intent-toggle")).toHaveAttribute("aria-pressed", "true");
    // 새로고침 뒤에는 뒤집기 애니메이션을 다시 재생하지 않는다.
    await expect(page.locator(".card-stage.is-revealing")).toHaveCount(0);

    // 홈으로 이동: 이미 뽑은 카드 요약, 다시 뽑기 없음
    await page.getByTestId("card-home-link").click();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByTestId("drawn-summary")).toBeVisible();
    await expect(page.getByTestId("ticket-title")).toHaveText(card.title);
    await expect(page.getByTestId("drawn-summary")).toContainText("오늘의 카드는 이미 뽑았어요");
    await expect(page.getByTestId("next-card-note")).toContainText("다음 카드는 내일이에요");
    await expect(page.getByTestId("draw-button")).toHaveCount(0);
    await expect(page.getByTestId("home-progress")).toHaveText("1 / 48");
    await expect(page.getByTestId("home-cycle")).toHaveText("1바퀴째");

    await page.reload();
    await expect(page.getByTestId("ticket-title")).toHaveText(card.title);
    await expect(page.getByTestId("draw-button")).toHaveCount(0);

    // 외부 요청 0건
    for (const url of requests) {
      expect(new URL(url).origin, `외부 요청: ${url}`).toBe("http://127.0.0.1:4173");
    }
    expect(errors).toEqual([]);
  });
});

/* ============================== 2. 회고·도감 ============================== */

test.describe("다음 날 회고와 도감", () => {
  test("어제 미션 회고(했어요/아직이에요/건너뛰기) + 두 번째 날 카드 + 도감 필터·상세 @core", async ({ page }) => {
    const errors = trackErrors(page);
    const day1 = localDate(2026, 12, 25);
    const day2 = addLocalDays(day1, 1);
    const day3 = addLocalDays(day1, 2);
    const day4 = addLocalDays(day1, 3);
    const day5 = addLocalDays(day1, 4);

    await gotoAt(page, day1);
    const first = await drawToday(page);
    await page.getByTestId("intent-toggle").click();
    await expect(page.getByTestId("intent-toggle")).toHaveAttribute("aria-pressed", "true");

    // 날짜 변경 → 카드 화면에서 홈으로 자동 이동, 회고 배너 표시
    await switchDateWithoutReload(page, day2);
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByTestId("home-date")).toHaveText("2026년 12월 26일 토요일");
    const banner = page.getByTestId("recall-banner");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("어제 미션 해봤어요?");
    await expect(banner).toContainText(first.title);
    await expect(banner).toContainText(first.action);
    await expect(page.getByTestId("home-progress")).toHaveText("1 / 48");

    // 했어요 → 부드러운 응답, 다시 묻지 않음
    await page.getByTestId("recall-done").click();
    await expect(page.getByTestId("recall-feedback")).toHaveText("멋져요! 작은 실천이 쌓이고 있어요.");
    await expect(page.getByTestId("recall-feedback")).toBeFocused();
    await expect(page.getByTestId("recall-banner")).toHaveCount(0);
    const intentionAfterDone = await readStored<Record<string, { answer: string; answeredAt: number }>>(
      page,
      "intentions",
    );
    expect(intentionAfterDone["2026-12-25"].answer).toBe("done");
    expect(intentionAfterDone["2026-12-25"].answeredAt).toBeGreaterThan(0);

    await page.reload();
    await expect(page.getByTestId("recall-banner")).toHaveCount(0);
    await expect(page.getByTestId("recall-feedback")).toHaveCount(0);
    await expect(page.getByTestId("draw-button")).toBeVisible();

    // 두 번째 날 카드: 같은 바퀴에서 첫 카드와 다름
    const second = await drawToday(page);
    expect(second.id).not.toBe(first.id);
    await expect(page.getByTestId("collection-status")).toContainText("도감 2 / 48");

    // 도감: 진행·바퀴·48칸·잠긴 카드
    await page.getByTestId("card-collection-link").click();
    await expect(page).toHaveURL(/#\/collection$/);
    await expect(page.getByTestId("collection-progress")).toHaveText("2 / 48");
    await expect(page.getByTestId("collection-cycle")).toHaveText("1바퀴째");
    await expect(page.locator(".collection-grid .collection-cell")).toHaveCount(48);
    await expect(page.locator(".tile--owned")).toHaveCount(2);
    await expect(page.locator(".tile--locked")).toHaveCount(46);
    await expect(page.locator(".tile--locked").first()).toHaveAttribute("aria-label", "잠긴 카드 — 아직 만나지 않은 카드");
    await expect(page.locator(".tile--locked").first()).toContainText("아직 만나지 않은 카드");
    const lockedText = await page.locator(".tile--locked").first().textContent();
    expect(lockedText).not.toContain(first.title);
    expect(lockedText).not.toContain(second.title);
    await expect(page.getByTestId(`tile-${first.id}`)).toContainText(first.title);
    await expect(page.getByTestId(`tile-${second.id}`)).toContainText(second.title);

    // 분류 필터
    await page.getByTestId("filter-focus").click();
    await expect(page.getByTestId("filter-focus")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("filter-all")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".collection-grid .collection-cell")).toHaveCount(12);
    await expect(page.getByTestId("filter-focus")).toContainText("집중");
    await page.getByTestId("filter-all").click();
    await expect(page.locator(".collection-grid .collection-cell")).toHaveCount(48);

    // 만난 카드 상세 열기 → 닫으면 타일로 포커스 복귀
    const secondTile = page.getByTestId(`tile-${second.id}`);
    await secondTile.click();
    const dialog = page.getByTestId("collection-dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("card-title")).toHaveText(second.title);
    await expect(dialog.getByTestId("card-message")).toHaveText(second.message);
    await expect(dialog.getByTestId("card-action")).toHaveText(second.action);
    await expect(dialog.getByTestId("card-question")).toHaveText(second.question);
    await expect(dialog.getByTestId("card-disclaimer")).toHaveText(DISCLAIMER);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(secondTile).toBeFocused();

    // 닫기 버튼으로도 닫힌다
    await secondTile.click();
    await expect(page.getByTestId("collection-dialog")).toBeVisible();
    await page.getByTestId("collection-dialog-close").click();
    await expect(page.getByTestId("collection-dialog")).toHaveCount(0);
    await expect(secondTile).toBeFocused();

    // 세 번째 날: 의향 없음 → 회고 없음, 뽑기 가능
    await page.getByTestId("collection-home-link").click();
    await switchDateWithoutReload(page, day3);
    await expect(page.getByTestId("home-date")).toHaveText("2026년 12월 27일 일요일");
    await expect(page.getByTestId("recall-banner")).toHaveCount(0);
    await expect(page.getByTestId("draw-button")).toBeVisible();

    // 아직이에요
    await drawToday(page);
    await page.getByTestId("intent-toggle").click();
    await switchDateWithoutReload(page, day4);
    await expect(page.getByTestId("recall-banner")).toBeVisible();
    await page.getByTestId("recall-not-yet").click();
    await expect(page.getByTestId("recall-feedback")).toHaveText("괜찮아요. 오늘 카드로 다시 시작해 봐요.");
    expect((await readStored<Record<string, { answer: string }>>(page, "intentions"))["2026-12-27"].answer).toBe("not-yet");

    // 건너뛰기
    await drawToday(page);
    await page.getByTestId("intent-toggle").click();
    await switchDateWithoutReload(page, day5);
    await expect(page.getByTestId("recall-banner")).toBeVisible();
    await page.getByTestId("recall-skipped").click();
    await expect(page.getByTestId("recall-feedback")).toHaveText("괜찮아요. 오늘 카드로 다시 시작해 봐요.");
    await page.reload();
    await expect(page.getByTestId("recall-banner")).toHaveCount(0);

    // 회고 답은 로컬에만 저장되고 연속 일수·압박 문구가 없다
    await expect(page.locator("body")).not.toContainText("연속");
    await expect(page.locator("body")).not.toContainText("남은 시간");
    expect(errors).toEqual([]);
  });
});

/* ============================== 3. 48일 순환 ============================== */

test("가짜 시계로 48일: 같은 바퀴 안 중복 없음, 49일째 2바퀴째", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  const day1 = localDate(2027, 1, 1);
  await gotoAt(page, day1);

  const seen = new Map<string, string>();
  for (let index = 0; index < 48; index += 1) {
    const date = addLocalDays(day1, index);
    if (index > 0) {
      await switchDateWithoutReload(page, date);
      await expect(page.getByTestId("draw-button")).toBeVisible();
    }
    const card = await drawToday(page);
    expect(seen.has(card.id), `48일 안에 같은 카드가 다시 나오면 안 된다: ${card.title} (${card.id})`).toBe(false);
    seen.set(card.id, card.title);
    await expect(page.getByTestId("collection-status")).toContainText(`도감 ${index + 1} / 48`);
    await expect(page.getByTestId("next-card-note")).toContainText("다음 카드는 내일이에요");

    const deck = await readStored<{ cycle: number; nextIndex: number; order: string[] }>(page, "deck");
    expect(deck.cycle).toBe(1);
    expect(deck.nextIndex).toBe(index + 1);
    expect(deck.order).toHaveLength(48);
  }
  expect(seen.size).toBe(48);

  // 48일째(48번째 카드)를 뽑은 직후: 아직 1바퀴째, 48/48
  await page.getByTestId("card-home-link").click();
  await expect(page.getByTestId("home-progress")).toHaveText("48 / 48");
  await expect(page.getByTestId("home-cycle")).toHaveText("1바퀴째");
  await expect(page.getByTestId("draw-button")).toHaveCount(0);

  // 49일째: 새로 섞어 2바퀴째
  const day49 = addLocalDays(day1, 48);
  await switchDateWithoutReload(page, day49);
  await expect(page.getByTestId("home-date")).toContainText("2027년 2월 18일");
  await expect(page.getByTestId("draw-button")).toBeVisible();
  const card49 = await drawToday(page);
  expect(card49.id).toMatch(/^(start|focus|rest|connect)-\d{2}$/);
  await expect(page.getByTestId("collection-status")).toContainText("도감 48 / 48");
  const deckAfter = await readStored<{ cycle: number; nextIndex: number; order: string[] }>(page, "deck");
  expect(deckAfter.cycle).toBe(2);
  expect(deckAfter.nextIndex).toBe(1);
  expect(deckAfter.order).toHaveLength(48);
  expect(new Set(deckAfter.order).size).toBe(48);
  expect(deckAfter.order[0]).toBe(card49.id);

  await page.getByTestId("card-collection-link").click();
  await expect(page.getByTestId("collection-progress")).toHaveText("48 / 48");
  await expect(page.getByTestId("collection-cycle")).toHaveText("2바퀴째");
  await expect(page.locator(".tile--owned")).toHaveCount(48);
  await expect(page.locator(".tile--locked")).toHaveCount(0);
  expect(errors).toEqual([]);
});

/* ============================== 4. PNG 저장 ============================== */

test("카드 이미지 저장(PNG)과 우리 반 카드 이미지 저장", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = trackErrors(page);
  const day = localDate(2026, 12, 25);
  await gotoAt(page, day);
  const card = await drawToday(page);

  const cardDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("save-png").click();
  const cardDownload = await cardDownloadPromise;
  expect(cardDownload.suggestedFilename()).toBe(`study-fortune-card_${compactYmd(day)}.png`);
  const cardPngPath = resolve(SHOTS_DIR, "card-export.png");
  await cardDownload.saveAs(cardPngPath);
  const cardPng = readFileSync(cardPngPath);
  expect(cardPng.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(cardPng.length).toBeGreaterThan(15_000);
  await expect(page.getByTestId("save-status")).toContainText("카드 이미지를 저장했어요");
  await expect(page.getByTestId("save-status")).toContainText(`study-fortune-card_${compactYmd(day)}.png`);

  // 우리 반 카드
  await page.locator('a[data-nav="class"]').click();
  await expect(page).toHaveURL(/#\/class$/);
  const classTitle = await page.getByTestId("class-card").getByTestId("card-title").textContent();
  expect(classTitle?.trim().length).toBeGreaterThan(0);
  const classDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("class-save-png").click();
  const classDownload = await classDownloadPromise;
  expect(classDownload.suggestedFilename()).toBe(`study-fortune-class_${compactYmd(day)}.png`);
  const classPngPath = resolve(SHOTS_DIR, "class-export.png");
  await classDownload.saveAs(classPngPath);
  const classPng = readFileSync(classPngPath);
  expect(classPng.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(classPng.length).toBeGreaterThan(15_000);
  await expect(page.getByTestId("class-status")).toContainText("우리 반 카드 이미지를 저장했어요");

  // 도감 상세에서도 저장할 수 있다
  await page.locator('a[data-nav="collection"]').click();
  await expect(page.getByTestId(`tile-${card.id}`)).toBeVisible();
  await page.getByTestId(`tile-${card.id}`).click();
  const dialogDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("dialog-save-png").click();
  const dialogDownload = await dialogDownloadPromise;
  expect(dialogDownload.suggestedFilename()).toBe(`study-fortune-card_${compactYmd(day)}.png`);
  await expect(page.getByTestId("dialog-save-status")).toContainText("카드 이미지를 저장했어요");

  expect(errors).toEqual([]);
});

/* ============================== 5. 우리 반 카드 ============================== */

test.describe("우리 반 카드", () => {
  test("다른 기기(컨텍스트)에서도 같은 날 같은 카드 + 도전 카운트 + 날짜 변경 초기화 + 질문 크게 보기 @core", async ({
    browser,
  }) => {
    const day1 = localDate(2026, 12, 25);
    const day2 = addLocalDays(day1, 1);
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const errors = trackErrors(pageA);

    await gotoAt(pageA, day1, "#/class");
    await gotoAt(pageB, day1, "#/class");

    await expect(pageA.getByTestId("class-date")).toHaveText("2026년 12월 25일 금요일");
    const titleA = ((await pageA.getByTestId("class-card").getByTestId("card-title").textContent()) ?? "").trim();

    await expect(pageB.getByTestId("class-date")).toHaveText("2026년 12월 25일 금요일");
    const titleB = ((await pageB.getByTestId("class-card").getByTestId("card-title").textContent()) ?? "").trim();
    expect(titleB).toBe(titleA);
    expect(titleA.length).toBeGreaterThan(0);

    // 개인 카드 뽑기와 무관: 아직 개인 카드를 뽑지 않았어도 학급 카드는 보인다.
    await pageA.getByTestId("class-home-link").click();
    await expect(pageA.getByTestId("draw-button")).toBeVisible();
    await expect(pageA.getByTestId("home-progress")).toHaveText("0 / 48");
    await pageA.locator('a[data-nav="class"]').click();
    await expect(pageA).toHaveURL(/#\/class$/);

    // 학급 카드 앞면 내용
    const projector = pageA.getByTestId("class-card");
    await expect(projector.getByTestId("card-category")).toBeVisible();
    await expect(projector.getByTestId("card-message")).not.toBeEmpty();
    await expect(projector.getByTestId("card-action")).not.toBeEmpty();
    await expect(projector.getByTestId("card-question")).not.toBeEmpty();
    await expect(projector.getByTestId("card-disclaimer")).toHaveText(DISCLAIMER);

    // 도전 카운트
    const count = pageA.getByTestId("class-count");
    const minus = pageA.getByTestId("class-minus");
    const plus = pageA.getByTestId("class-plus");
    await expect(count).toHaveText("0명");
    await expect(count).toHaveAttribute("aria-label", "도전 0명");
    await expect(minus).toBeDisabled();
    await expect(plus).toBeVisible();

    await plus.click();
    await expect(count).toHaveText("1명");
    await expect(count).toHaveAttribute("aria-label", "도전 1명");
    await expect(minus).toBeEnabled();
    await plus.click();
    await plus.click();
    await expect(count).toHaveText("3명");
    await expect(count).toHaveAttribute("aria-label", "도전 3명");
    await minus.click();
    await expect(count).toHaveText("2명");

    const storedCounts = await readStored<Record<string, unknown>>(pageA, "classCounts");
    expect(storedCounts).toEqual({ date: "2026-12-25", count: 2 });
    // 이름 등 개인 정보 없이 숫자만 저장한다.
    expect(Object.keys(storedCounts).sort()).toEqual(["count", "date"]);

    await pageA.reload();
    await expect(pageA.getByTestId("class-count")).toHaveText("2명");

    // 0 아래로 내려가지 않고, 0이 되면 − 버튼이 비활성화된다
    await pageA.getByTestId("class-minus").click();
    await pageA.getByTestId("class-minus").click();
    await expect(pageA.getByTestId("class-count")).toHaveText("0명");
    await expect(pageA.getByTestId("class-minus")).toBeDisabled();
    await expect(pageA.getByTestId("class-plus")).toBeFocused();
    await pageA.getByTestId("class-plus").click();
    await pageA.getByTestId("class-plus").click();
    await expect(pageA.getByTestId("class-count")).toHaveText("2명");

    // 날짜가 바뀌면 자동으로 0, 카드도 바뀐다
    await moveToDay(pageA, day2);
    await expect(pageA.getByTestId("class-date")).toHaveText("2026년 12월 26일 토요일");
    await expect(pageA.getByTestId("class-count")).toHaveText("0명");
    await expect(pageA.getByTestId("class-count")).toHaveAttribute("aria-label", "도전 0명");
    await expect(pageA.getByTestId("class-minus")).toBeDisabled();
    const titleNextA = ((await pageA.getByTestId("class-card").getByTestId("card-title").textContent()) ?? "").trim();
    expect(titleNextA).not.toBe(titleA);
    expect(await readStored(pageA, "classCounts")).toEqual({ date: "2026-12-26", count: 0 });

    // 다른 기기 B도 다음 날 같은 카드
    await moveToDay(pageB, day2);
    await expect(pageB.getByTestId("class-date")).toHaveText("2026년 12월 26일 토요일");
    const titleNextB = ((await pageB.getByTestId("class-card").getByTestId("card-title").textContent()) ?? "").trim();
    expect(titleNextB).toBe(titleNextA);

    // 질문 크게 보기
    const questionText = ((await pageB.getByTestId("card-question").textContent()) ?? "").trim();
    const toggleQuestion = pageB.getByTestId("class-question-toggle");
    await expect(toggleQuestion).toHaveAttribute("aria-pressed", "false");
    await toggleQuestion.click();
    await expect(toggleQuestion).toHaveAttribute("aria-pressed", "true");
    const bigQuestion = pageB.getByTestId("class-question-big");
    await expect(bigQuestion).toBeVisible();
    await expect(bigQuestion).toContainText(questionText);
    await expect(bigQuestion).toContainText(DISCLAIMER);
    await pageB.getByTestId("class-question-back").click();
    await expect(pageB.getByTestId("class-question-big")).toHaveCount(0);
    await expect(pageB.getByTestId("class-card")).toBeVisible();

    // 도구 버튼 존재
    await expect(pageB.getByTestId("class-fullscreen")).toBeVisible();
    await expect(pageB.getByTestId("class-save-png")).toBeVisible();

    expect(errors).toEqual([]);
    await contextA.close();
    await contextB.close();
  });
});

/* ============================== 6. 오프라인 PWA ============================== */

test("PWA: 첫 방문 후 오프라인 새로고침에서도 전체 기능(뽑기·의향·PNG)이 동작하고 외부 요청이 없다", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = trackErrors(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  const day = localDate(2026, 12, 25);
  await gotoAt(page, day);

  // CSP 메타 태그가 빌드에 들어 있다
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    "content",
    /default-src 'self'.*connect-src 'none'/,
  );

  // 서비스 워커가 앱 셸을 미리 캐시하고 페이지를 제어할 때까지 기다린다
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        if (navigator.serviceWorker.controller) {
          resolve();
          return;
        }
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
      });
    }
    void registration;
  });
  await expect
    .poll(async () => page.evaluate(async () => (await caches.keys()).join(",")))
    .toContain("study-fortune-shell-");

  // 온라인에서 한 번 뽑아 기록을 만든다 (오프라인에서도 같은 카드 유지 확인용)
  const onlineCard = await drawToday(page);
  await page.getByTestId("intent-toggle").click();

  // 오프라인으로 전환 후 새로고침
  await context.setOffline(true);
  await page.reload({ waitUntil: "load" });
  await expect(page).toHaveURL(/#\/card$/);
  const offlineCard = await readCard(page);
  expect(offlineCard.id).toBe(onlineCard.id);
  await expect(page.getByTestId("intent-toggle")).toHaveAttribute("aria-pressed", "true");

  // 이미 뽑은 카드의 의향을 오프라인에서 취소·재설정
  await page.getByTestId("intent-toggle").click();
  await expect(page.getByTestId("intent-toggle")).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("intent-toggle").click();
  await expect(page.getByTestId("intent-toggle")).toHaveAttribute("aria-pressed", "true");

  // 오프라인에서도 PNG 저장(지연 로딩 청크가 캐시에서 온다)
  const offlineDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("save-png").click();
  const offlineDownload = await offlineDownloadPromise;
  expect(offlineDownload.suggestedFilename()).toBe(`study-fortune-card_${compactYmd(day)}.png`);
  await expect(page.getByTestId("save-status")).toContainText("카드 이미지를 저장했어요");

  // 오프라인 도감·우리 반 카드 화면
  await page.locator('a[data-nav="collection"]').click();
  await expect(page.getByTestId("collection-progress")).toHaveText("1 / 48");
  await expect(page.locator(".tile--owned")).toHaveCount(1);
  await page.locator('a[data-nav="class"]').click();
  await expect(page.getByTestId("class-card")).toBeVisible();
  await page.locator('a[data-nav="settings"]').click();
  await expect(page.locator("h1")).toHaveText("설정");

  // 다음 날 오프라인에서도 새 카드 뽑기 가능
  await context.setOffline(true);
  await page.locator(".brand").click();
  await expect(page).toHaveURL(/#\/home$/);
  await moveToDay(page, addLocalDays(day, 1));
  await expect(page.getByTestId("recall-banner")).toBeVisible();
  await page.getByTestId("recall-done").click();
  await expect(page.getByTestId("draw-button")).toBeVisible();
  const nextCard = await drawToday(page);
  expect(nextCard.id).not.toBe(onlineCard.id);
  await expect(page.getByTestId("collection-status")).toContainText("도감 2 / 48");

  // 요청은 모두 같은 출처(127.0.0.1:4173)에서만 일어난다
  expect(requests.length).toBeGreaterThan(0);
  for (const url of requests) {
    expect(new URL(url).origin, `외부 요청: ${url}`).toBe("http://127.0.0.1:4173");
  }
  expect(errors).toEqual([]);
  await context.close();
});

/* ============================== 7. 설정·초기화·도움말 ============================== */

test.describe("설정·초기화·도움말·업데이트 내역", () => {
  test("테마·글자 크기·모션 줄이기 저장, 2차 확인 초기화(범위 선택), 도움말, 업데이트 내역 모달 @core", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const day = localDate(2026, 12, 25);
    await gotoAt(page, day);

    // 홈에서 뽑고 의향 저장
    const card = await drawToday(page);
    await page.getByTestId("intent-toggle").click();
    await page.locator('a[data-nav="settings"]').click();
    await expect(page.locator("h1")).toHaveText("설정");
    await expect(page.getByText("지금까지 모은 카드 1장, 뽑은 기록 1일, 의향 1개")).toBeVisible();

    // 테마·글자 크기·모션 줄이기
    await page.locator('label.choice:has([data-testid="theme-night"])').click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    await page.locator('label.choice:has([data-testid="theme-paper"])').click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "paper");
    await page.locator('label.choice:has([data-testid="theme-night"])').click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    await page.locator('label.choice:has([data-testid="font-lg"])').click();
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "lg");
    await page.locator(".switch-row").click();
    await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "true");
    await expect(page.getByTestId("motion-toggle")).toBeChecked();

    const settings = await readStored<Record<string, unknown>>(page, "settings");
    expect(settings).toEqual({ theme: "night", fontSize: "lg", reducedMotion: true });

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "lg");
    await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "true");
    await expect(page.getByTestId("motion-toggle")).toBeChecked();

    // 초기화 1단계: 열기만 해서는 지워지지 않는다
    await expect(page.getByTestId("reset-include-history")).toBeChecked();
    await expect(page.getByTestId("reset-include-settings")).not.toBeChecked();
    await page.getByTestId("reset-open").click();
    const resetDialog = page.getByTestId("reset-dialog");
    await expect(resetDialog).toBeVisible();
    await expect(resetDialog).toContainText("정말 초기화할까요?");
    await expect(resetDialog).toContainText("되돌릴 수 없어요");
    await expect(resetDialog).toContainText("뽑은 기록 1일과 의향 1개");
    await expect(resetDialog).toContainText("화면 설정은 그대로 둬요");
    await page.getByTestId("reset-cancel").click();
    await expect(resetDialog).toHaveCount(0);
    await expect(page.getByTestId("reset-open")).toBeFocused();
    expect(await readStored<string[]>(page, "collection")).toEqual([card.id]);

    // 2단계: 확인하면 도감·기록·의향이 지워지고 설정은 유지된다
    await page.getByTestId("reset-open").click();
    await page.getByTestId("reset-confirm").click();
    await expect(page.getByTestId("reset-dialog")).toHaveCount(0);
    await expect(page.getByTestId("settings-status")).toContainText("초기화를 마쳤어요");
    await expect(page.getByTestId("settings-status")).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    expect(await readStored<string[]>(page, "collection")).toEqual([]);
    expect(await readStored<Record<string, unknown>>(page, "draws")).toEqual({});
    expect(await readStored<Record<string, unknown>>(page, "intentions")).toEqual({});

    // 같은 날 다시 뽑을 수 있다
    await page.locator(".brand").click();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByTestId("draw-button")).toBeVisible();
    await drawToday(page);

    // 도감만 초기화(기록·의향 유지)
    await page.getByTestId("intent-toggle").click();
    await page.locator('a[data-nav="settings"]').click();
    await page.locator(".check-row:has([data-testid='reset-include-history'])").click();
    await expect(page.getByTestId("reset-include-history")).not.toBeChecked();
    await page.getByTestId("reset-open").click();
    await expect(page.getByTestId("reset-dialog")).toContainText("뽑은 기록·의향·덱 순서는 그대로 둬요");
    await page.getByTestId("reset-confirm").click();
    await expect(page.getByTestId("settings-status")).toContainText("초기화를 마쳤어요");
    expect(await readStored<string[]>(page, "collection")).toEqual([]);
    expect(Object.keys(await readStored<Record<string, unknown>>(page, "draws"))).toEqual(["2026-12-25"]);
    expect((await readStored<Record<string, unknown>>(page, "intentions"))["2026-12-25"]).toBeDefined();
    await page.locator(".brand").click();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByTestId("drawn-summary")).toBeVisible();
    await expect(page.getByTestId("draw-button")).toHaveCount(0);

    // 설정까지 기본값으로 초기화
    await page.locator('a[data-nav="settings"]').click();
    await page.locator(".check-row:has([data-testid='reset-include-history'])").click();
    await page.locator(".check-row:has([data-testid='reset-include-settings'])").click();
    await expect(page.getByTestId("reset-include-settings")).toBeChecked();
    await page.getByTestId("reset-open").click();
    await expect(page.getByTestId("reset-dialog")).toContainText("화면 설정도 기본값으로 되돌려요");
    await page.getByTestId("reset-confirm").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "paper");
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "md");
    await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "false");
    expect(await readStored(page, "settings")).toEqual({ theme: "paper", fontSize: "md", reducedMotion: false });
    await expect(page.getByTestId("motion-toggle")).not.toBeChecked();

    // 도움말
    await page.getByRole("link", { name: "도움말 보기" }).click();
    await expect(page).toHaveURL(/#\/help$/);
    await expect(page.locator("h1")).toHaveText("도움말");
    await expect(page.locator(".help-panel--lead")).toContainText("이 앱은 점술이 아니에요");
    await expect(page.locator(".help-panel--care")).toContainText("가까운 어른이나 선생님과 이야기해 주세요");
    await expect(page.locator(".category-guide__item")).toHaveCount(4);
    for (const name of ["시작", "집중", "회복", "연결"]) {
      await expect(page.locator(".category-guide")).toContainText(name);
    }
    await expect(page.locator(".view--help")).toContainText("기기 시간을 바꾸면");
    await expect(page.locator(".view--help")).toContainText("이름·학교·학년·생년월일·위치를 묻지 않고 저장하지 않아요");
    await expect(page.locator(".footer-disclaimer")).toHaveText(DISCLAIMER);

    // 업데이트 내역 버튼 → 모달 (홈이 아닌 화면의 공용 바닥글에서도 열린다)
    const updateButton = page.getByTestId("update-log-open");
    await updateButton.click();
    const updateDialog = page.getByTestId("update-log-dialog");
    await expect(updateDialog).toBeVisible();
    await expect(updateDialog).toContainText("업데이트 내역");
    await expect(updateDialog).toContainText("2026-12-25");
    await expect(updateDialog.locator(".log-entry").first()).toContainText("48장");
    await page.keyboard.press("Escape");
    await expect(updateDialog).toHaveCount(0);
    await expect(updateButton).toBeFocused();

    // 업데이트 내역은 홈(랜딩)에서도 열린다
    await page.locator(".brand").click();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByTestId("update-log-open")).toBeVisible();
    await page.getByTestId("update-log-open").click();
    await expect(page.getByTestId("update-log-dialog")).toBeVisible();
    await page.getByTestId("update-log-close").click();
    await expect(page.getByTestId("update-log-dialog")).toHaveCount(0);

    expect(errors).toEqual([]);
  });
});

/* ============================== 8. 키보드·모션 줄이기 ============================== */

test.describe("키보드 접근성과 모션 줄이기", () => {
  test("키보드만으로 뽑기·의향 토글·도감 필터·설정 변경이 되고, 모션 줄이기에서 애니메이션이 꺼진다 @core", async ({
    browser,
    browserName,
  }) => {
    test.skip(
      browserName === "webkit",
      "WebKit은 기본 설정에서 Tab 키로 버튼을 이동하지 않아(Safari 설정) 이 테스트는 Chromium·Firefox에서만 확인한다.",
    );
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = trackErrors(page);
    await gotoAt(page, localDate(2026, 12, 25));

    // 펄스 링이 꺼져 있다
    const pulseAfter = await page
      .getByTestId("draw-button")
      .evaluate((el) => getComputedStyle(el, "::after").display);
    expect(pulseAfter).toBe("none");

    // 첫 Tab은 건너뛰기 버튼
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();

    // Tab만으로 뽑기 버튼까지 이동해서 Enter로 실행
    const reachedDraw = await tabTo(page, async () =>
      page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "draw-button"),
    );
    expect(reachedDraw).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("card-title")).toBeVisible();
    await expect(page.getByTestId("card-title")).toBeFocused();

    // 모션 줄이기: 뒤집기 애니메이션이 꺼져 있다
    const revealAnimation = await page.getByTestId("card-face").evaluate((el) => {
      const style = getComputedStyle(el);
      return { name: style.animationName, duration: style.animationDuration };
    });
    expect(revealAnimation.name).toBe("none");

    // 카드 제목 다음 Tab → 의향 토글, Space로 켜기
    await page.keyboard.press("Tab");
    await expect(page.getByTestId("intent-toggle")).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("intent-toggle")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("intent-toggle")).toBeFocused();

    // Tab으로 도감 링크까지 이동해서 Enter
    const reachedCollection = await tabTo(page, async () =>
      page.evaluate(() =>
        Boolean(document.activeElement?.closest("[data-testid='collection-status']")),
      ),
    );
    expect(reachedCollection).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#\/collection$/);
    await expect(page.locator("h1")).toBeFocused();

    // 필터: Tab으로 집중 필터까지 이동 후 Enter
    const reachedFocusFilter = await tabTo(page, async () =>
      page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "filter-focus"),
    );
    expect(reachedFocusFilter).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("filter-focus")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".collection-grid .collection-cell")).toHaveCount(12);
    await expect(page.getByTestId("filter-focus")).toBeFocused();

    // 설정 화면으로 이동해 키보드로 밤 테마 선택
    await page.goto("/#/home");
    await expect(page.locator("h1")).toHaveText("오늘의 공부 카드");
    await page.locator("body").click({ position: { x: 2, y: 2 } });
    const reachedSettings = await tabTo(page, async () =>
      page.evaluate(() => {
        const active = document.activeElement;
        return active?.getAttribute("data-nav") === "settings";
      }),
    );
    expect(reachedSettings).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#\/settings$/);
    await expect(page.locator("h1")).toHaveText("설정");
    await expect(page.locator("h1")).toBeFocused();

    // 라디오 그룹은 Tab으로 현재 선택된 항목에 간 뒤 화살표로 옮긴다
    const reachedTheme = await tabTo(page, async () =>
      page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "theme-paper"),
    );
    expect(reachedTheme).toBe(true);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    await expect(page.getByTestId("theme-night")).toBeChecked();
    await expect(page.getByTestId("theme-night")).toBeFocused();

    expect(errors).toEqual([]);
    await context.close();
  });
});

/* ============================== 9. 320px·큰 글자·프로젝터 ============================== */

test.describe("반응형 레이아웃과 가독성", () => {
  test("320px 폭 + 큰 글자 + 밤 테마에서 모든 화면에 가로 넘침·버튼 겹침이 없고 카드 글이 잘리지 않는다 @core", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 320, height: 720 });
    const day = localDate(2026, 12, 25);
    await gotoAt(page, day, "#/settings");

    // 큰 글자 + 밤 테마
    await page.locator('label.choice:has([data-testid="font-lg"])').click();
    await page.locator('label.choice:has([data-testid="theme-night"])').click();
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "lg");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    await expectNoOverflow(page);

    const expectButtonsInViewport = async () => {
      const boxes = await page.evaluate(() =>
        [...document.querySelectorAll("main .btn, main .filter-btn, main .tile--owned")]
          .filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          })
          .map((el) => {
            const rect = el.getBoundingClientRect();
            return { left: rect.left, right: rect.right, height: rect.height, label: el.textContent?.trim().slice(0, 20) };
          }),
      );
      for (const box of boxes) {
        expect(box.left, `${box.label} 왼쪽 넘침`).toBeGreaterThanOrEqual(-0.5);
        expect(box.right, `${box.label} 오른쪽 넘침`).toBeLessThanOrEqual(320.5);
        expect(box.height).toBeGreaterThanOrEqual(47.5);
      }
    };

    // 홈
    await page.locator(".brand").click();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.locator("h1")).toHaveText("오늘의 공부 카드");
    await expectNoOverflow(page);
    await expectButtonsInViewport();

    // 카드 뽑기 → 카드 화면
    await page.getByTestId("draw-button").click();
    await expect(page.getByTestId("card-title")).toBeVisible();
    await expectNoOverflow(page);
    await expectButtonsInViewport();

    for (const testId of ["card-title", "card-message", "card-action", "card-question", "card-disclaimer"]) {
      const metrics = await page.getByTestId(testId).evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        };
      });
      expect(metrics.left, `${testId} 왼쪽`).toBeGreaterThanOrEqual(0);
      expect(metrics.right, `${testId} 오른쪽`).toBeLessThanOrEqual(320);
      expect(metrics.scrollWidth, `${testId} 가로 잘림`).toBeLessThanOrEqual(metrics.clientWidth + 1);
    }

    // 홈(뽑은 뒤 티켓)
    await page.getByTestId("card-home-link").click();
    await expect(page.getByTestId("drawn-summary")).toBeVisible();
    await expectNoOverflow(page);
    await expectButtonsInViewport();

    // 도감
    await page.locator('a[data-nav="collection"]').click();
    await expect(page.locator("h1")).toHaveText("카드 도감");
    await expectNoOverflow(page);
    await expectButtonsInViewport();
    await expect(page.locator(".collection-grid .collection-cell")).toHaveCount(48);
    const tileBoxes = await page.locator(".tile").evaluateAll((els) =>
      els.map((el) => {
        const rect = el.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width };
      }),
    );
    for (const box of tileBoxes) {
      expect(box.width).toBeGreaterThan(80);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(320);
    }
    const ownedTile = page.locator(".tile--owned").first();
    await ownedTile.click();
    await expect(page.getByTestId("collection-dialog")).toBeVisible();
    const dialogOverflow = await page.evaluate(() => {
      const dialog = document.querySelector("dialog[open]");
      if (!dialog) return 999;
      const rect = dialog.getBoundingClientRect();
      return Math.max(rect.left, window.innerWidth - rect.right);
    });
    expect(dialogOverflow).toBeGreaterThanOrEqual(-0.5);
    await page.keyboard.press("Escape");

    // 우리 반 카드
    await page.locator('a[data-nav="class"]').click();
    await expect(page.locator("h1")).toHaveText("우리 반 카드");
    await expectNoOverflow(page);
    await expectButtonsInViewport();
    await page.getByTestId("class-question-toggle").click();
    await expect(page.getByTestId("class-question-big")).toBeVisible();
    await expectNoOverflow(page);
    await expectButtonsInViewport();
    await page.getByTestId("class-question-back").click();

    // 설정·도움말
    await page.locator('a[data-nav="settings"]').click();
    await expectNoOverflow(page);
    await expectButtonsInViewport();
    await page.getByRole("link", { name: "도움말 보기" }).click();
    await expect(page.locator("h1")).toHaveText("도움말");
    await expectNoOverflow(page);
    await expectButtonsInViewport();

    // 미니 카드 인쇄 화면도 좁은 화면에서 넘치지 않는다
    await page.locator('a[data-nav="collection"]').click();
    await page.getByTestId("print-sheet-link").click();
    await expect(page.locator("h1")).toHaveText("미니 카드 인쇄");
    await expectNoOverflow(page);
    await expectButtonsInViewport();

    expect(errors).toEqual([]);
  });

  test("프로젝터(1920px)에서 우리 반 카드 글자가 크고 잘리지 않는다", async ({ page }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 1920, height: 1080 });
    const day = localDate(2026, 12, 25);
    await gotoAt(page, day, "#/class");
    await expect(page.getByTestId("class-card")).toBeVisible();
    await expectNoOverflow(page);

    const sizes = await page.evaluate(() => {
      const px = (selector: string) => {
        const el = document.querySelector(selector);
        return el ? parseFloat(getComputedStyle(el).fontSize) : 0;
      };
      return {
        title: px(".card-face--projector .card-face__title"),
        message: px(".card-face--projector .card-face__message"),
        action: px(".card-face--projector .card-face__action"),
        question: px(".card-face--projector .card-face__question"),
        count: px(".class-count__num"),
      };
    });
    expect(sizes.title).toBeGreaterThanOrEqual(80);
    expect(sizes.message).toBeGreaterThanOrEqual(28);
    expect(sizes.action).toBeGreaterThanOrEqual(32);
    expect(sizes.question).toBeGreaterThanOrEqual(28);
    expect(sizes.count).toBeGreaterThanOrEqual(56);

    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll(".card-face--projector .card-face__title, .card-face--projector .card-face__message, .card-face--projector .card-face__action, .card-face--projector .card-face__question")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className),
    );
    expect(clipped).toEqual([]);
    expect(errors).toEqual([]);
  });
});


test("1366×768 노트북 화면에서 홈·카드·우리 반 카드·미니 카드 인쇄가 넘치지 않는다", async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  const day = localDate(2026, 12, 25);
  await gotoAt(page, day);
  await expect(page.getByTestId("draw-button")).toBeVisible();
  await expectNoOverflow(page);
  await drawToday(page);
  await expectNoOverflow(page);
  await page.locator('a[data-nav="class"]').click();
  await expect(page.getByTestId("class-card")).toBeVisible();
  await expectNoOverflow(page);
  await page.locator('a[data-nav="collection"]').click();
  await page.getByTestId("print-sheet-link").click();
  await expect(page.locator("h1")).toHaveText("미니 카드 인쇄");
  await expectNoOverflow(page);
  const cardWidth = await page.locator(".mini-card").first().evaluate((el) => el.getBoundingClientRect().width);
  expect(cardWidth).toBeGreaterThan(200);
  expect(errors).toEqual([]);
});
