import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { FIXED_TODAY_COOKIE } from "../data/fixed-today.ts";
import { insertE2eWeekPlan, resetE2eDatabase } from "../db/e2e/prepare.ts";

/**
 * F-06 장보기: 목록.
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다. 다른 날짜가 필요한 테스트는 쿠키로 바꾼다.
 * 시작 상태(확정된 주)는 be의 준비 함수로 만든다 (docs/api.md 15장).
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// 2026-11-30 주 (확정).
// - 목살은 월 점심 제육볶음 180 + 화 점심 돼지 목살 구이 200 + 수 점심 두부 김치찌개 130 = 510 g뿐 (B-15 1번)
// - 두부는 수 점심 1모 + 월 저녁 연어 구이 반 모 = 1.5모 → 2모 구매
// - 계란은 월 저녁 연어, 화 저녁 등심, 목 점심 안심, 토 저녁 등심 = 4개 → 10구 1판
const WEEK_1130: WeekSpec = {
  weekStart: "2026-11-30",
  status: "confirmed",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    tue: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
    wed: [
      "두부 김치찌개 + 밥",
      "셰이크 2스쿱 + 사과",
      "차돌박이 숙주볶음 + 밥",
    ],
    thu: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
    fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "skip"],
    sat: [
      "차돌박이 숙주볶음 + 밥",
      "셰이크 2스쿱 + 바나나",
      "소고기 등심 + 밥",
    ],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "eat_out"],
  },
};

// B-15 4번·5번을 함께 만족하는 주: 양파는 월 점심 제육볶음, 수 점심 두부 김치찌개, 목 저녁 차돌박이 숙주볶음 3끼뿐,
// 마늘은 화 점심·금 저녁 돼지 목살 구이 2끼뿐. 제육볶음과 두부 김치찌개에는 다진마늘이 든다
const WEEK_ONION_GARLIC: WeekSpec = {
  weekStart: "2026-11-30",
  status: "confirmed",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    tue: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    wed: [
      "두부 김치찌개 + 밥",
      "셰이크 2스쿱 + 사과",
      "닭가슴살 스테이크 + 밥",
    ],
    thu: [
      "소고기 안심 + 밥",
      "셰이크 2스쿱 + 바나나",
      "차돌박이 숙주볶음 + 밥",
    ],
    fri: ["새우 볶음 + 밥", "셰이크 2스쿱 + 사과", "돼지 목살 구이 + 밥"],
    sat: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "새우 + 두부 + 밥"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
};

// 기본 상시 재고 6개 (Q9)
const STAPLES = [
  "단백질 파우더",
  "김치",
  "다진마늘",
  "고추장",
  "올리브유",
  "소금·후추",
];

async function setToday(context: BrowserContext, page: Page, date: string) {
  await context.addCookies([
    { name: FIXED_TODAY_COOKIE, value: date, url: "http://localhost:3100" },
  ]);
  await page.clock.setFixedTime(new Date(`${date}T12:00:00+09:00`));
}

function main(page: Page) {
  return page.getByRole("main");
}

/** 품목 카드 하나. 체크박스의 이름("목살 집에 있음")으로 찾는다 */
function itemCard(page: Page, name: string) {
  return main(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("checkbox", {
        name: `${name} 집에 있음`,
        exact: true,
      }),
    });
}

/** 카드의 첫 줄 (이름, 살 양 또는 재고 확인) */
function firstLine(page: Page, name: string) {
  return itemCard(page, name).locator(".min-h-8");
}

test.beforeEach(async ({ context, page }) => {
  await resetE2eDatabase();
  await setToday(context, page, "2026-12-02");
});

test("F-06 1번: 세 묶음으로 나뉘고 어느 주인지 보이며, 품목마다 카드 한 장에 폭 전체 쿠팡 버튼이 있다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");

  await expect(
    main(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await expect(main(page).getByRole("heading", { level: 2 })).toHaveText([
    "단백질",
    "탄수화물",
    "채소·양념",
  ]);

  const cards = main(page).locator("li.rounded-card");
  const count = await cards.count();
  expect(count).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    const card = cards.nth(index);
    await expect(card.getByRole("checkbox")).toHaveCount(1);
    const link = card.getByRole("link", { name: /쿠팡에서 찾기, 새 탭$/ });
    await expect(link).toHaveCount(1);
    const cardBox = await card.boundingBox();
    const linkBox = await link.boundingBox();
    // 카드 안쪽 여백 좌우 16을 뺀 폭 전체 (docs/design.md 3.3). 테두리 1px씩도 뺀다
    expect(linkBox?.width).toBeCloseTo((cardBox?.width ?? 0) - 2 * 16 - 2, 0);
  }

  // 가로 스크롤이 없다 (fe 공통)
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

test("F-06 2번: 목살 카드에 510 g이 보이고, 펼치면 합산 내역 3줄이 보이며 다시 접힌다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");

  const pork = itemCard(page, "목살");
  await expect(pork).toContainText("510 g");
  const usages = pork.locator("details li");
  await expect(usages.first()).toBeHidden();

  await pork.locator("summary").click();
  await expect(usages).toHaveText([
    "월 점심 · 제육볶음 + 밥 · 180 g",
    "화 점심 · 돼지 목살 구이 + 밥 · 200 g",
    "수 점심 · 두부 김치찌개 + 밥 · 130 g",
  ]);
  // 키보드로도 접힌다
  await pork.locator("summary").press("Enter");
  await expect(usages.first()).toBeHidden();
});

test("F-06 3번: 두부는 필요 1.5모와 구매 2모, 계란은 필요 개수와 판 구성이 보인다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");

  const tofu = itemCard(page, "두부");
  await expect(firstLine(page, "두부")).toHaveText("두부2모");
  await expect(tofu.getByText(/^필요/)).toHaveText("필요 1.5모 → , 2모 구매");

  const egg = itemCard(page, "계란");
  await expect(firstLine(page, "계란")).toHaveText("계란10구 1판");
  await expect(egg.getByText(/^필요/)).toHaveText("필요 4개 → , 10구 1판 구매");
});

test("F-06 4번: 상시 재고 6개가 수량 대신 재고 확인으로 각 묶음 맨 뒤에 보인다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");

  for (const name of STAPLES) {
    await expect(itemCard(page, name)).toHaveCount(1);
    await expect(firstLine(page, name)).toHaveText(`${name}재고 확인`);
  }
  // 식단에 쓰이지 않은 상시 재고(소금·후추)는 펼칠 수 없다
  await expect(itemCard(page, "소금·후추").locator("details")).toHaveCount(0);
  // 각 묶음에서 일반 품목 뒤에 온다
  await expect(
    main(page)
      .locator("section")
      .filter({ hasText: "단백질" })
      .locator("li.rounded-card")
      .last(),
  ).toContainText("단백질 파우더");
  await expect(
    main(page).getByText(/^살 것 \d+ · 재고 확인 6 · 집에 있음 0$/),
  ).toBeVisible();
});

test("F-06 5번: 양파 3개, 마늘 20쪽, 다진마늘은 재고 확인", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_ONION_GARLIC);
  await page.goto("/shopping");

  await expect(firstLine(page, "양파")).toHaveText("양파3개");
  await expect(firstLine(page, "마늘")).toHaveText("마늘20쪽");
  await expect(itemCard(page, "다진마늘")).toContainText("재고 확인");
});

test("F-06 6번: 목살 카드의 쿠팡 버튼은 새 탭에서 돼지 목살 구이용 검색 결과를 연다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  // 테스트가 쿠팡에 실제로 요청을 보내지 않게 가로챈다
  await context.route("https://www.coupang.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "" }),
  );
  await page.goto("/shopping");

  const link = itemCard(page, "목살").getByRole("link", {
    name: "목살 쿠팡에서 찾기, 새 탭",
  });
  await expect(link).toHaveAttribute("target", "_blank");
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    link.click(),
  ]);
  const url = new URL(popup.url());
  expect(`${url.origin}${url.pathname}`).toBe(
    "https://www.coupang.com/np/search",
  );
  expect(url.searchParams.get("q")).toBe("돼지 목살 구이용");
  // 장보기 탭은 그대로 남는다
  await expect(page).toHaveURL(/\/shopping/);
});

test("F-06 7번: 확정된 식단이 없는 주는 빈 화면과 식단 화면으로 가는 버튼이 보인다", async ({
  page,
}) => {
  await page.goto("/shopping");
  await expect(
    main(page).getByText("이번 주 · 11.30(월) ~ 12.6(일)", { exact: true }),
  ).toBeVisible();
  await expect(
    main(page).getByRole("heading", {
      name: "이 주에는 확정한 식단이 없습니다",
    }),
  ).toBeVisible();
  await expect(
    main(page).getByText("식단을 짜고 확정하면 장보기 목록이 만들어집니다."),
  ).toBeVisible();
  await expect(main(page).getByText(/^살 것/)).toHaveCount(0);

  // 초안뿐인 주도 같다
  await insertE2eWeekPlan({ ...WEEK_1130, status: "draft" });
  await page.reload();
  await expect(
    main(page).getByRole("heading", {
      name: "이 주에는 확정한 식단이 없습니다",
    }),
  ).toBeVisible();

  await main(page).getByRole("link", { name: "식단 화면으로 가기" }).click();
  await expect(page).toHaveURL(/\/\?week=2026-11-30&on=2026-12-02$/);
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();
});

test("F-06 8번: 식단 화면에서 보던 확정된 주의 장보기로 가고, 주 없이 바로 열면 일요일에도 이번 주 목록이다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await insertE2eWeekPlan({ ...WEEK_ONION_GARLIC, weekStart: "2026-12-07" });

  await page.goto("/");
  await page.getByRole("button", { name: "다음 주" }).click();
  await expect(page.getByText("다음 주 · 확정됨")).toBeVisible();
  await main(page).getByRole("link", { name: "장보기 보기" }).click();
  await expect(
    main(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
  await expect(itemCard(page, "마늘")).toContainText("20쪽");

  await setToday(context, page, "2026-12-06");
  await page.goto("/shopping");
  await expect(
    main(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await expect(itemCard(page, "목살")).toContainText("510 g");
});

test("fe 공통: 과거 주의 목록은 보기 전용 표시와 문구가 보이고 체크박스를 누를 수 없다 (design.md 3.7)", async ({
  page,
}) => {
  await insertE2eWeekPlan({ ...WEEK_1130, weekStart: "2026-11-23" });
  await page.goto("/shopping?week=2026-11-23&on=2026-12-02");

  await expect(
    main(page).getByText("지난주 · 11.23(월) ~ 11.29(일) · 확정됨 · 보기 전용"),
  ).toBeVisible();
  await expect(
    main(page).getByText(
      "지난 주의 목록은 보기 전용입니다. 집에 있음 체크를 바꿀 수 없습니다.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "목살 집에 있음" }),
  ).toBeDisabled();
  // 합산 내역 펼치기와 쿠팡 버튼은 그대로다
  await itemCard(page, "목살").locator("summary").click();
  await expect(itemCard(page, "목살").locator("details li")).toHaveCount(3);
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fe 공통: 장보기 화면 접근성 자동 검사 (${colorScheme === "dark" ? "어두운" : "밝은"} 화면)`, () => {
    test.use({ colorScheme });

    test("목록·빈 화면·과거 주에서 axe 위반이 없다", async ({ page }) => {
      await insertE2eWeekPlan(WEEK_1130);
      await insertE2eWeekPlan({ ...WEEK_1130, weekStart: "2026-11-23" });

      await page.goto("/shopping");
      await itemCard(page, "목살").locator("summary").click();
      await expect(itemCard(page, "목살").locator("details li")).toHaveCount(3);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.goto("/shopping?week=2026-12-07&on=2026-12-02");
      await expect(
        main(page).getByRole("heading", {
          name: "이 주에는 확정한 식단이 없습니다",
        }),
      ).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.goto("/shopping?week=2026-11-23&on=2026-12-02");
      await expect(main(page).getByText(/보기 전용$/)).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
