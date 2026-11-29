import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { FIXED_TODAY_COOKIE } from "../data/fixed-today.ts";
import {
  insertE2eWeekPlan,
  resetE2eDatabase,
  updateE2eSettings,
} from "../db/e2e/prepare.ts";

/**
 * F-02 이번 주 식단: 요일 줄, 고른 하루, 하루 합계, 주 이동.
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다. 다른 날짜가 필요한 테스트는 쿠키로 바꾼다.
 * 시작 상태(특정 메뉴가 든 주)는 be의 준비 함수로 만든다 (docs/api.md 15장).
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// 2026-11-30 주. 월요일은 F-02 2번의 예, 화요일은 단백질 부족(1,765 kcal / 143 g), 일요일은 치팅이 있는 날
const WEEK_1130: WeekSpec = {
  weekStart: "2026-11-30",
  status: "confirmed",
  days: {
    mon: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
    tue: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "차돌박이 숙주볶음 + 밥"],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
    thu: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "eat_out"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "skip"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
};

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DATES_1130 = [
  "12월 1일 화요일",
  "12월 2일 수요일",
  "12월 3일 목요일",
  "12월 4일 금요일",
  "12월 5일 토요일",
  "12월 6일 일요일",
];
const KIND_TEXT = { cheat: "치팅밀", eat_out: "외식", skip: "스킵" } as const;

async function setToday(context: BrowserContext, page: Page, date: string) {
  await context.addCookies([
    { name: FIXED_TODAY_COOKIE, value: date, url: "http://localhost:3100" },
  ]);
  await page.clock.setFixedTime(new Date(`${date}T12:00:00+09:00`));
}

function weekRange(page: Page) {
  return page.getByRole("heading", { level: 2 });
}

function dayCell(page: Page, name: string | RegExp) {
  return page.getByRole("main").getByRole("button", { name });
}

function mealNames(page: Page) {
  return page.getByRole("main").locator("li.rounded-card p.text-title");
}

test.beforeEach(async ({ context, page }) => {
  await resetE2eDatabase();
  await setToday(context, page, "2026-12-02");
});

test("F-02 1번, 12번: 요일 줄에 7일이 보이고, 요일을 하나씩 골라 21칸을 모두 볼 수 있다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");

  await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");
  const cells = page.getByRole("main").getByRole("list").first();
  await expect(cells.getByRole("listitem")).toHaveCount(7);

  for (const [index, weekday] of WEEKDAYS.entries()) {
    const name = index === 0 ? "11월 30일 월요일" : DATES_1130[index - 1];
    await dayCell(page, new RegExp(`^\\S+ \\d+(?: \\S+)?, ${name}`)).click();
    await expect(
      dayCell(page, new RegExp(`^\\S+ \\d+(?: \\S+)?, ${name}.*선택됨`)),
    ).toBeVisible();
    const expected = WEEK_1130.days[weekday].map((meal) =>
      meal in KIND_TEXT ? KIND_TEXT[meal as keyof typeof KIND_TEXT] : meal,
    );
    await expect(mealNames(page)).toHaveText(expected);
  }

  // 12번: 칸마다 요일, 날짜, 상태. 단백질 부족과 기준 충족은 글자·모양이 다르다
  // 스크린리더 이름은 칸에 보이는 글자로 시작한다 (design.md 1.8, WCAG 2.5.3)
  const monday = dayCell(page, "월 30, 11월 30일 월요일, 기준 충족");
  const tuesday = dayCell(page, "화 1 단, 12월 1일 화요일, 단백질 부족");
  await expect(
    dayCell(page, "일 6 제외, 12월 6일 일요일, 판정 제외"),
  ).toBeVisible();
  await expect(monday).toContainText("월");
  await expect(monday).toContainText("30");
  await expect(tuesday).toContainText("단");
  await expect(monday).not.toContainText("단");

  await dayCell(page, /^\S+ \d+(?: \S+)?, 12월 2일 수요일/).click();
  await dayCell(page, /^\S+ \d+(?: \S+)?, 12월 3일 목요일/).click();
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 12월 3일 목요일.*선택됨/),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText("목 12.3");
});

test("F-02 2번, 4번: 월요일 합계 1,685 kcal / 161 g 기준 충족, 일요일은 판정 제외", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");

  await dayCell(page, /^\S+ \d+(?: \S+)?, 11월 30일 월요일/).click();
  await expect(page.getByText("1,685 kcal · 단백질 161 g")).toBeVisible();
  await expect(page.getByText("기준 충족", { exact: true })).toBeVisible();

  await dayCell(page, /^\S+ \d+(?: \S+)?, 12월 6일 일요일/).click();
  await expect(
    page.getByText("판정 제외 · 치팅·외식·스킵이 있는 날"),
  ).toBeVisible();
});

test("F-02 3번: 설정 칼로리 2,000이면 같은 월요일이 칼로리 부족으로 보인다", async ({
  page,
}) => {
  await updateE2eSettings({ dailyKcal: 2000 });
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");

  await dayCell(page, "월 30 칼, 11월 30일 월요일, 칼로리 부족").click();
  await expect(page.getByText("1,685 kcal · 단백질 161 g")).toBeVisible();
  await expect(
    page.getByRole("main").getByText(/^!\s*칼로리 부족$/),
  ).toBeVisible();
  await expect(page.getByText("기준 2,000 kcal · 165 g")).toBeVisible();
});

test("F-02 5번: 오늘(수)만 오늘로 강조되고 골라져 있다. 다른 요일을 골라도 강조는 남고, 다른 주에는 없다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");

  await expect(dayCell(page, /오늘/)).toHaveCount(1);
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 12월 2일 수요일, 오늘, .*선택됨/),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(
    "수 12.2 · 오늘",
  );

  await dayCell(page, /^\S+ \d+(?: \S+)?, 12월 4일 금요일/).click();
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 12월 2일 수요일, 오늘/),
  ).toBeVisible();
  await expect(dayCell(page, /선택됨/)).toHaveAccessibleName(/12월 4일/);

  await page.getByRole("button", { name: "다음 주" }).click();
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");
  await expect(page.getByRole("main").getByText(/오늘/)).toHaveCount(0);
});

test("F-02 6번, 7번: 주를 앞뒤로 제한 없이 넘기고, 이번 주로 돌아온다", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByRole("button", { name: "이전 주" }).click();
  await expect(weekRange(page)).toHaveText("11.23(월) ~ 11.29(일)");
  await page.getByRole("button", { name: "다음 주" }).click();
  await page.getByRole("button", { name: "다음 주" }).click();
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");

  await page.getByRole("button", { name: "이번 주로" }).click();
  await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");
  for (let count = 0; count < 10; count += 1) {
    await page.getByRole("button", { name: "이전 주" }).click();
  }
  await expect(weekRange(page)).toHaveText("9.21(월) ~ 9.27(일)");
  await expect(page.getByText("10주 전 · 식단 없음 · 보기 전용")).toBeVisible();

  await page.getByRole("button", { name: "이번 주로" }).click();
  await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");
  await expect(page.getByText("이번 주 · 식단 없음")).toBeVisible();
});

test("F-02 8번, 10번: 지난주의 확정 식단을 요일마다 볼 수 있고, 바꾸는 버튼은 없다", async ({
  page,
}) => {
  await insertE2eWeekPlan({ ...WEEK_1130, weekStart: "2026-11-23" });
  await page.goto("/");

  await page.getByRole("button", { name: "이전 주" }).click();
  await expect(page.getByText("지난주 · 확정됨 · 보기 전용")).toBeVisible();
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 11월 23일 월요일, 기준 충족/),
  ).toBeVisible();
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 11월 29일 일요일, 판정 제외/),
  ).toBeVisible();

  await dayCell(page, /^\S+ \d+(?: \S+)?, 11월 23일 월요일/).click();
  await expect(mealNames(page)).toHaveText(WEEK_1130.days.mon);
  await expect(page.getByText("1,685 kcal · 단백질 161 g")).toBeVisible();

  await expect(
    page.getByText("지난 주는 보기 전용입니다. 메뉴를 바꿀 수 없습니다."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /새로 짜기|확정|교체|외식|스킵/ }),
  ).toHaveCount(0);
});

test("F-02 9번, 10번: 식단이 없는 주의 빈 화면. 이번 주·미래 주에만 새로 짜기가 있다", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("이 주는 아직 식단이 없습니다")).toBeVisible();
  await expect(page.getByRole("button", { name: "새로 짜기" })).toBeVisible();

  await page.getByRole("button", { name: "다음 주" }).click();
  await expect(page.getByText("다음 주 · 식단 없음")).toBeVisible();
  await expect(page.getByRole("button", { name: "새로 짜기" })).toBeVisible();

  await page.getByRole("button", { name: "이번 주로" }).click();
  await page.getByRole("button", { name: "이전 주" }).click();
  await expect(page.getByText("이 주에는 식단이 없습니다")).toBeVisible();
  await expect(page.getByRole("button", { name: "새로 짜기" })).toHaveCount(0);
});

test("F-02 11번: 주를 싣지 않고 열면 일요일에도 이번 주이고, 다음 주로 가면 월요일이 골라져 있다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await insertE2eWeekPlan({ ...WEEK_1130, weekStart: "2026-12-07" });
  await setToday(context, page, "2026-12-06");
  await page.goto("/");

  await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 12월 6일 일요일, 오늘, .*선택됨/),
  ).toBeVisible();

  await page.getByRole("button", { name: "다음 주" }).click();
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 12월 7일 월요일, .*선택됨/),
  ).toBeVisible();

  await setToday(context, page, "2026-12-02");
  await page.goto("/");
  await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");
});

test("fe 공통: 날 이동 버튼의 스크린리더 이름은 보이는 글자로 시작한다 (design.md 2.4)", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");

  const previous = page.getByRole("button", {
    name: /^화 12\.1\s*, 이전 날, 12월 1일 화요일$/,
  });
  const next = page.getByRole("button", {
    name: /^목 12\.3\s*, 다음 날, 12월 3일 목요일$/,
  });
  await expect(previous).toBeVisible();
  await expect(next).toBeVisible();
  await previous.click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveText("화 12.1");
});

test("fe 공통: 높이 740px 폰에서 세 끼가 스크롤 없이 보이고, 가로 스크롤이 없다", async ({
  page,
}, testInfo) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");
  await expect(mealNames(page)).toHaveCount(3);

  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

  test.skip(
    testInfo.project.name !== "width-360",
    "높이 740은 폭 360에서 잰다",
  );
  // 아래 고정 영역(버튼 줄 64 + 하단 탭 56) 위로 보이는 높이 620 안에 세 번째 카드가 끝난다 (docs/design.md 2.2)
  const lastCard = await page
    .getByRole("main")
    .locator("li.rounded-card")
    .nth(2)
    .boundingBox();
  expect((lastCard?.y ?? 0) + (lastCard?.height ?? 0)).toBeLessThanOrEqual(620);
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fe 공통: 식단 화면 접근성 자동 검사 (${colorScheme === "dark" ? "어두운" : "밝은"} 화면)`, () => {
    test.use({ colorScheme });

    test("초안·확정·빈 주·과거 주에서 axe 위반이 없다", async ({ page }) => {
      await insertE2eWeekPlan(WEEK_1130);
      await insertE2eWeekPlan({
        ...WEEK_1130,
        weekStart: "2026-11-23",
        status: "draft",
      });

      await page.goto("/");
      await expect(page.getByText("이번 주 · 확정됨")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.getByRole("button", { name: "이전 주" }).click();
      await expect(page.getByText("지난주 · 초안 · 보기 전용")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.getByRole("button", { name: "다음 주" }).click();
      await page.getByRole("button", { name: "다음 주" }).click();
      await expect(page.getByText("다음 주 · 식단 없음")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
