import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { resetE2eDatabase } from "../db/e2e/prepare.ts";

/**
 * F-08 레시피 풀: 목록과 비활성화.
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다. 레시피는 시드 19개(점심 8, 저녁 7, 간식 4)다.
 */

const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

const DAY_NAMES = [
  "11월 30일 월요일",
  "12월 1일 화요일",
  "12월 2일 수요일",
  "12월 3일 목요일",
  "12월 4일 금요일",
  "12월 5일 토요일",
  "12월 6일 일요일",
];

function main(page: Page) {
  return page.getByRole("main");
}

/** 슬롯 묶음 하나 (제목으로 찾는다) */
function group(page: Page, title: string) {
  return main(page)
    .locator("section")
    .filter({
      has: page.getByRole("heading", { level: 2, name: title, exact: true }),
    });
}

function card(page: Page, name: string) {
  return main(page).getByRole("link", { name: `${name} 수정`, exact: true });
}

/** 서버 액션(POST)을 끊는다. 돌려준 함수를 부르면 다시 통과시킨다 */
async function failSaves(page: Page) {
  const handler = (route: Parameters<Parameters<Page["route"]>[1]>[0]) =>
    route.request().method() === "POST" ? route.abort() : route.fallback();
  await page.route("**/*", handler);
  return () => page.unroute("**/*", handler);
}

test.beforeEach(async ({ page }) => {
  await resetE2eDatabase();
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00+09:00"));
});

test("F-08 1번: 시드 직후 점심 8, 저녁 7, 간식 4개가 슬롯별로 보이고 각 줄에 이름, 주 단백질, 칼로리, 단백질이 보인다", async ({
  page,
}) => {
  await page.goto("/recipes");
  await expect(
    main(page).getByRole("heading", { level: 1, name: "레시피" }),
  ).toBeVisible();
  await expect(
    main(page).getByRole("link", { name: "레시피 추가" }),
  ).toBeVisible();

  // 묶음 순서: 점심, 저녁, 간식
  await expect(main(page).getByRole("heading", { level: 2 })).toHaveText([
    "점심",
    "저녁",
    "간식",
  ]);
  await expect(group(page, "점심").getByRole("listitem")).toHaveCount(8);
  await expect(group(page, "저녁").getByRole("listitem")).toHaveCount(7);
  await expect(group(page, "간식").getByRole("listitem")).toHaveCount(4);
  await expect(group(page, "점심")).toContainText("활성 8 / 전체 8");
  await expect(group(page, "저녁")).toContainText("활성 7 / 전체 7");
  await expect(group(page, "간식")).toContainText("활성 4 / 전체 4");

  // 점심·저녁은 `주 단백질 · 칼로리 · 단백질`, 간식은 주 단백질 없이
  // "소고기 등심 + 밥"은 점심과 저녁에 하나씩 있다
  await expect(
    group(page, "점심").getByRole("link", { name: "소고기 등심 + 밥 수정" }),
  ).toHaveAccessibleDescription("소 · 720 kcal · 단백질 60 g");
  await expect(card(page, "제육볶음 + 밥")).toHaveAccessibleDescription(
    "돼지 · 700 kcal · 단백질 45 g",
  );
  await expect(card(page, "연어 구이 + 밥")).toHaveAccessibleDescription(
    "해산물 · 675 kcal · 단백질 55 g",
  );
  await expect(card(page, "셰이크 2스쿱 + 바나나")).toHaveAccessibleDescription(
    "340 kcal · 단백질 50 g",
  );
  // 화면에 보이는 아랫줄도 같다
  await expect(card(page, "셰이크 2스쿱 + 바나나")).toContainText(
    "340 kcal · 단백질 50 g",
  );

  // 카드를 누르면 그 레시피의 수정 폼으로 간다. 키보드(Tab, Enter)로도 간다
  await group(page, "점심")
    .getByRole("link", { name: "소고기 등심 + 밥 수정" })
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    main(page).getByRole("heading", { level: 1, name: "레시피 수정" }),
  ).toBeVisible();
  await expect(main(page).getByLabel("이름")).toHaveValue("소고기 등심 + 밥");
  await page.goBack();
  await expect(group(page, "점심").getByRole("listitem")).toHaveCount(8);

  // 접근성 검사 (WCAG 2.2 AA 규칙)
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});

test("F-08 2번: 제육볶음을 비활성화하면 목록에서 비활성으로 구분돼 보이고, 이후 새로 짜기 결과에 나오지 않는다", async ({
  page,
}) => {
  await page.goto("/recipes");
  await card(page, "제육볶음 + 밥").click();
  const activeCard = main(page)
    .locator("section")
    .filter({ hasText: "식단에 쓰기" });
  await expect(activeCard).toContainText(
    "지금은 활성입니다. 비활성화하면 새로 짜기와 교체 후보에 나오지 않습니다. 이미 저장된 식단에는 그대로 남습니다.",
  );
  await expect(activeCard).toContainText(
    "위에서 고친 내용은 저장을 눌러야 반영됩니다.",
  );
  await activeCard.getByRole("button", { name: "비활성화" }).click();

  // 저장되면 목록으로 돌아간다. 자리는 그대로(점심의 3번째)이고 "비활성" 글자로 구분된다
  await expect(page).toHaveURL(/\/recipes$/);
  const lunchCards = group(page, "점심").getByRole("link");
  await expect(lunchCards.nth(2)).toHaveAccessibleName("제육볶음 + 밥 수정");
  await expect(lunchCards.nth(2)).toHaveAccessibleDescription(
    /^비활성 돼지 · /,
  );
  await expect(lunchCards.nth(2)).toContainText("비활성");
  await expect(lunchCards.nth(0)).not.toContainText("비활성");
  await expect(group(page, "점심")).toContainText("활성 7 / 전체 8");
  // 목록 → 폼 → 목록으로 기록이 쌓이지 않는다: 뒤로 가기는 목록 앞의 화면이다
  expect(await page.evaluate(() => window.navigation.currentEntry?.index)).toBe(
    0,
  );

  // 새로 짜기 결과의 7일 어디에도 나오지 않는다
  await page.getByRole("link", { name: "식단" }).click();
  await main(page).getByRole("button", { name: "새로 짜기" }).click();
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();
  for (const name of DAY_NAMES) {
    await main(page)
      .getByRole("button", {
        name: new RegExp(`^\\S+ \\d+(?: \\S+)?, ${name}`),
      })
      .click();
    // 앞서 본 화면(레시피 목록·폼)이 숨은 채 main 안에 남아 있으므로 끼니 카드의 메뉴 이름만 본다
    const meals = main(page).locator("li.rounded-card p.text-title");
    await expect(meals).toHaveCount(3);
    expect(await meals.allTextContents()).not.toContain("제육볶음 + 밥");
  }
});

test("F-08 3번: 비활성 레시피를 다시 활성화하면 일반 상태로 돌아온다", async ({
  page,
}) => {
  await page.goto("/recipes");
  await card(page, "제육볶음 + 밥").click();
  await main(page).getByRole("button", { name: "비활성화" }).click();
  await expect(group(page, "점심")).toContainText("활성 7 / 전체 8");

  await card(page, "제육볶음 + 밥").click();
  await expect(main(page)).toContainText(
    "지금은 비활성입니다. 새로 짜기와 교체 후보에 나오지 않습니다. 다시 활성화하면 다시 나옵니다.",
  );
  await main(page).getByRole("button", { name: "다시 활성화" }).click();

  await expect(page).toHaveURL(/\/recipes$/);
  await expect(group(page, "점심")).toContainText("활성 8 / 전체 8");
  await expect(card(page, "제육볶음 + 밥")).not.toContainText("비활성");
  await expect(card(page, "제육볶음 + 밥")).toHaveAccessibleDescription(
    /^돼지 · /,
  );
});

test("F-08 공통: 비활성화가 예상 못 한 오류로 실패하면 카드 안에 저장 실패 문구가 나오고 활성 상태는 그대로다 (V5)", async ({
  page,
}) => {
  await page.goto("/recipes");
  await card(page, "제육볶음 + 밥").click();
  await expect(main(page).getByLabel("이름")).toHaveValue("제육볶음 + 밥");
  await main(page).getByLabel("이름").fill("제육볶음 + 밥 (고치는 중)");

  const restore = await failSaves(page);
  await main(page).getByRole("button", { name: "비활성화" }).click();
  const activeCard = main(page)
    .locator("section")
    .filter({ hasText: "식단에 쓰기" });
  await expect(activeCard.getByRole("alert")).toHaveText(SAVE_FAILED);
  // 화면은 그대로, 입력하던 값도 그대로, 활성 상태도 그대로
  await expect(page).toHaveURL(/\/recipes\/edit\?id=\d+$/);
  await expect(main(page).getByLabel("이름")).toHaveValue(
    "제육볶음 + 밥 (고치는 중)",
  );
  await expect(
    activeCard.getByRole("button", { name: "비활성화" }),
  ).toBeEnabled();
  await restore();

  await page.goto("/recipes");
  await expect(group(page, "점심")).toContainText("활성 8 / 전체 8");
});
