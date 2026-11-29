import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { insertE2eWeekPlan, resetE2eDatabase } from "../db/e2e/prepare.ts";

/**
 * F-04 이번 주 식단: 끼니 교체 (바텀 시트).
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다. 후보는 be가 식단과 함께 준 것을 그대로 보인다.
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// 월: 점심 제육볶음 (F-04 1번). 화: 1,495 kcal / 146 g로 칼로리·단백질 부족, 점심 후보는 모두 간식이 함께 바뀐다 (3번).
// 수: 1,765 kcal / 150 g 기준 충족, 점심 후보에 간식 변경이 없다 (2번). 일: 점심 치팅 (5번)
const WEEK_1130: WeekSpec = {
  weekStart: "2026-11-30",
  status: "draft",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
    tue: [
      "두부 김치찌개 + 밥",
      "셰이크 1스쿱 + 삶은 계란",
      "닭가슴살 스테이크 + 밥",
    ],
    wed: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    thu: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
};

function main(page: Page) {
  return page.getByRole("main");
}

function dayCell(page: Page, name: string | RegExp) {
  return main(page).getByRole("button", { name });
}

function mealNames(page: Page) {
  return main(page).locator("li.rounded-card p.text-title");
}

function sheet(page: Page, title = "점심 교체") {
  return page.getByRole("dialog", { name: title });
}

function candidateNames(page: Page) {
  return sheet(page).locator("li span.font-semibold");
}

test.beforeEach(async ({ page }) => {
  await resetE2eDatabase();
  await insertE2eWeekPlan(WEEK_1130);
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00+09:00"));
});

test("F-04 1번: 월요일 점심이 제육볶음이면 화요일 점심 후보에 제육볶음이 없다", async ({
  page,
}) => {
  await page.goto("/");
  await dayCell(page, /^12월 1일 화요일/).click();
  await page.getByRole("button", { name: "점심 교체" }).click();

  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page)).toContainText(
    "화 12.1 · 지금 메뉴: 두부 김치찌개 + 밥",
  );
  await expect(candidateNames(page).first()).toBeVisible();
  expect(await candidateNames(page).allTextContents()).not.toContain(
    "제육볶음 + 밥",
  );
});

test("F-04 2번: 후보를 고르면 메뉴·합계·상태가 바로 바뀌고, 고른 요일은 그대로이며, 새로고침해도 남는다", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("1,765 kcal · 단백질 150 g")).toBeVisible();

  await page.getByRole("button", { name: "점심 교체" }).click();
  await expect(sheet(page)).toContainText(
    "이틀 연속 금지, 같은 날 단백질 겹침, 하루 기준을 지키는 메뉴만 나옵니다.",
  );
  await sheet(page)
    .getByRole("button", {
      name: /^소고기 등심 \+ 밥\s*,\s*720 kcal/,
    })
    .click();

  await expect(sheet(page)).toBeHidden();
  await expect(mealNames(page).first()).toHaveText("소고기 등심 + 밥");
  await expect(page.getByText("1,735 kcal · 단백질 165 g")).toBeVisible();
  await expect(page.getByText("기준 충족", { exact: true })).toBeVisible();
  await expect(
    dayCell(page, /^12월 2일 수요일, 오늘, 기준 충족, 선택됨/),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.has("swap")).toBe(false);

  await page.reload();
  await expect(mealNames(page).first()).toHaveText("소고기 등심 + 밥");
  await expect(page.getByText("1,735 kcal · 단백질 165 g")).toBeVisible();
});

test("F-04 3번: 간식이 함께 바뀌는 후보는 줄에 알리고, 고르면 간식 카드에 안내가 보이며 간식도 바뀐다", async ({
  page,
}) => {
  await page.goto("/");
  await dayCell(page, /^12월 1일 화요일/).click();
  await page.getByRole("button", { name: "점심 교체" }).click();

  const row = sheet(page).getByRole("button", { name: /^소고기 안심 \+ 밥/ });
  await expect(row).toContainText("간식도 함께 바뀜 → 셰이크 2스쿱 + 바나나");
  await row.click();

  await expect(sheet(page)).toBeHidden();
  await expect(mealNames(page)).toHaveText([
    "소고기 안심 + 밥",
    "셰이크 2스쿱 + 바나나",
    "닭가슴살 스테이크 + 밥",
  ]);
  const snackCard = main(page).locator("li.rounded-card").nth(1);
  await expect(snackCard).toContainText(
    "점심을 바꾸면서 간식도 바뀌었습니다: 셰이크 1스쿱 + 삶은 계란 → 셰이크 2스쿱 + 바나나",
  );
  await expect(
    dayCell(page, /^12월 1일 화요일, 기준 충족, 선택됨/),
  ).toBeVisible();

  // 요일을 바꾸면 안내는 사라진다
  await dayCell(page, /^12월 2일 수요일/).click();
  await dayCell(page, /^12월 1일 화요일/).click();
  await expect(main(page).getByText(/간식도 바뀌었습니다/)).toHaveCount(0);
});

// 기본 설정과 시드 풀로는 후보가 0개인 칸을 준비 함수만으로 만들기 어렵다. 기준 단백질 200 g에서 생긴다(fe가 손으로 확인).
// 설정 화면(F-10)이 생기면 화면으로 기준을 바꿔 확인한다.
test.fixme('F-04 4번: 후보가 0개인 칸은 "후보 없음" 문구가 보이고 기존 메뉴는 그대로다', () => {});

test("F-04 5번: 치팅 칸에는 교체 버튼이 없다", async ({ page }) => {
  await page.goto("/");
  await dayCell(page, /^12월 6일 일요일/).click();
  await expect(mealNames(page).first()).toHaveText("치팅밀");
  await expect(
    main(page).locator("li.rounded-card").first().getByRole("button"),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "저녁 교체" })).toBeVisible();
});

// 설정 화면(F-10)이 생기면 기준 단백질 200 g으로 바꿔 확인한다 (fe가 손으로 확인한 결과는 보고에 있다)
test.fixme("F-04 6번: 기준 벗어남인 날의 후보가 구분돼 보이고, 고른 뒤에도 기준 벗어남과 사유가 보인다", () => {});

test("fe 공통: 시트는 닫기·Esc·뒤로 가기로 닫히고, 열린 주소로 다시 로드하면 열린 채다. 키보드로 조작된다", async ({
  page,
}) => {
  await page.goto("/");
  const swapButton = page.getByRole("button", { name: "점심 교체" });

  // 키보드로 열기 → 포커스는 시트 안 → Esc로 닫으면 교체 버튼으로 돌아온다
  await swapButton.focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toBeVisible();
  await expect
    .poll(() =>
      sheet(page).evaluate((element) =>
        element.contains(document.activeElement),
      ),
    )
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(swapButton).toBeFocused();

  // 닫기 버튼
  await swapButton.click();
  await sheet(page).getByRole("button", { name: "닫기" }).click();
  await expect(sheet(page)).toBeHidden();

  // 뒤로 가기: 시트만 닫히고 식단 화면에 남는다
  await swapButton.click();
  await expect(sheet(page)).toBeVisible();
  expect(new URL(page.url()).searchParams.get("swap")).toBe("lunch");
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();

  // 열린 주소로 다시 로드
  await swapButton.click();
  await page.reload();
  await expect(sheet(page)).toBeVisible();
  await sheet(page).getByRole("button", { name: "닫기" }).click();
  await expect(sheet(page)).toBeHidden();
  expect(new URL(page.url()).searchParams.has("swap")).toBe(false);

  // 다른 화면에 다녀오면 열린 채 남지 않는다
  await swapButton.click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "장보기" }).click();
  await page.getByRole("link", { name: "식단" }).click();
  await expect(sheet(page)).toBeHidden();
});

test("fe 공통: 교체 저장이 실패하면 시트는 열린 채 문구가 보이고 메뉴는 그대로다", async ({
  page,
}) => {
  await page.goto("/");
  await page.route("**/*", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
  await page.getByRole("button", { name: "점심 교체" }).click();
  await sheet(page)
    .getByRole("button", { name: /^소고기 등심/ })
    .click();

  await expect(sheet(page).getByRole("alert")).toHaveText(
    "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
  );
  await expect(sheet(page)).toContainText("지금 메뉴: 차돌박이 숙주볶음 + 밥");
  await expect(
    sheet(page).getByRole("button", { name: /^제육볶음/ }),
  ).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(mealNames(page).first()).toHaveText("차돌박이 숙주볶음 + 밥");
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fe 공통: 교체 시트 접근성 자동 검사 (${colorScheme === "dark" ? "어두운" : "밝은"} 화면)`, () => {
    test.use({ colorScheme });

    test("기준 충족인 날과 기준 벗어남인 날의 시트에서 axe 위반이 없다", async ({
      page,
    }) => {
      await page.goto("/");
      await page.getByRole("button", { name: "점심 교체" }).click();
      await expect(candidateNames(page).first()).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.keyboard.press("Escape");

      await dayCell(page, /^12월 1일 화요일/).click();
      await page.getByRole("button", { name: "점심 교체" }).click();
      await expect(
        sheet(page).getByText("넣으면 기준 충족").first(),
      ).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
