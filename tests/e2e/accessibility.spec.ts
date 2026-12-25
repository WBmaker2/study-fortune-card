import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoSeriousViolations(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === "critical" || violation.impact === "serious")
    .map(
      (violation) =>
        `${violation.id} [${violation.impact}]: ${violation.help} → ${violation.nodes
          .slice(0, 3)
          .map((node) => node.target.join(" "))
          .join(", ")}`,
    );
  expect(serious, `${label} 접근성 위반`).toEqual([]);
}

test("주요 화면에 자동 접근성 검사(axe) 심각·중대 위반이 없다", async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date(2026, 11, 25, 9, 0, 0));
  // 색 전환 중간 상태(120ms transition)가 검사에 걸리지 않도록 모션 줄이기로 검사한다.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId("draw-button")).toBeVisible();
  await expectNoSeriousViolations(page, "홈(뽑기 전)");

  // 카드 뽑은 뒤 홈 + 카드 화면
  await page.getByTestId("draw-button").click();
  await expect(page.getByTestId("card-title")).toBeVisible();
  await page.waitForTimeout(600);
  await expectNoSeriousViolations(page, "오늘의 카드");
  await page.getByTestId("intent-toggle").click();
  await page.getByTestId("card-home-link").click();
  await expect(page.getByTestId("drawn-summary")).toBeVisible();
  await expectNoSeriousViolations(page, "홈(뽑은 뒤)");

  // 도감 + 상세 대화상자
  await page.locator('a[data-nav="collection"]').click();
  await expect(page.locator(".collection-grid")).toBeVisible();
  await expectNoSeriousViolations(page, "카드 도감");
  await page.locator(".tile--owned").first().click();
  await expect(page.getByTestId("collection-dialog")).toBeVisible();
  await expectNoSeriousViolations(page, "도감 상세 대화상자");
  await page.keyboard.press("Escape");

  // 미니 카드 인쇄 화면
  await page.getByTestId("print-sheet-link").click();
  await expect(page.locator("h1")).toHaveText("미니 카드 인쇄");
  await expectNoSeriousViolations(page, "미니 카드 인쇄");

  // 우리 반 카드 + 질문 크게 보기
  await page.locator('a[data-nav="class"]').click();
  await expect(page.getByTestId("class-card")).toBeVisible();
  await expectNoSeriousViolations(page, "우리 반 카드");
  await page.getByTestId("class-question-toggle").click();
  await expect(page.getByTestId("class-question-big")).toBeVisible();
  await expectNoSeriousViolations(page, "우리 반 카드 질문 크게 보기");

  // 설정(기본 테마·밤 테마)
  await page.locator('a[data-nav="settings"]').click();
  await expect(page.locator("h1")).toHaveText("설정");
  await expectNoSeriousViolations(page, "설정(종이)");
  await page.locator('label.choice:has([data-testid="theme-night"])').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await expectNoSeriousViolations(page, "설정(밤)");
  await page.locator('label.choice:has([data-testid="theme-paper"])').click();

  // 초기화 확인 대화상자
  await page.getByTestId("reset-open").click();
  await expect(page.getByTestId("reset-dialog")).toBeVisible();
  await expectNoSeriousViolations(page, "초기화 확인 대화상자");
  await page.getByTestId("reset-cancel").click();

  // 도움말 + 업데이트 내역 대화상자
  await page.getByRole("link", { name: "도움말 보기" }).click();
  await expect(page.locator("h1")).toHaveText("도움말");
  await expectNoSeriousViolations(page, "도움말");
  await page.getByTestId("update-log-open").click();
  await expect(page.getByTestId("update-log-dialog")).toBeVisible();
  await expectNoSeriousViolations(page, "업데이트 내역 대화상자");
  await page.keyboard.press("Escape");

  // 어제 미션 회고 배너
  await page.evaluate(() => {
    localStorage.setItem(
      "study-fortune:v1:intentions",
      JSON.stringify({ "2026-12-24": { cardId: "start-01", planned: true, answer: null, answeredAt: null } }),
    );
  });
  await page.locator(".brand").click();
  await page.reload();
  await expect(page.getByTestId("recall-banner")).toBeVisible();
  await expectNoSeriousViolations(page, "홈(어제 미션 회고)");
});
