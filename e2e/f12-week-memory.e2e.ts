import {
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { FIXED_TODAY_COOKIE } from "../data/fixed-today.ts";
import { insertE2eWeekPlan, resetE2eDatabase } from "../db/e2e/prepare.ts";

/**
 * F-12 보던 주 유지: 다시 로드, 날짜 바뀜, 화면 이동 (docs/design.md 1.2, N4, N6, F5, N8).
 * 서버의 오늘은 쿠키(e2e-today), 브라우저의 오늘은 시계 고정으로 함께 바꾼다 (docs/api.md 15장).
 *
 * "다시 로드 없이 그대로 나타난 탭"은 화면이 숨었다가 다시 보이는 이벤트(visibilitychange)나
 * 브라우저가 지난 페이지를 되살리는 이벤트(pageshow의 persisted)를 보내 흉내 낸다. 헤드리스 브라우저에서는
 * 탭을 실제로 뒤로 보낼 수 없어서다. 다시 로드되지 않았는지는 창에 붙여 둔 표시가 남아 있는지로 확인한다.
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

const DAYS: WeekSpec["days"] = {
  mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
  wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "차돌박이 숙주볶음 + 밥"],
  thu: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
  fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "skip"],
  sat: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "eat_out"],
};

function confirmedWeek(weekStart: string): WeekSpec {
  return { weekStart, status: "confirmed", days: DAYS };
}

const STAY_MARK = "__f12NotReloaded";

async function setToday(context: BrowserContext, page: Page, date: string) {
  await context.addCookies([
    { name: FIXED_TODAY_COOKIE, value: date, url: "http://localhost:3100" },
  ]);
  await page.clock.setFixedTime(new Date(`${date}T12:00:00+09:00`));
}

/** 다시 로드되면 사라지는 표시를 창에 붙여 둔다 */
async function markWindow(page: Page) {
  await page.evaluate((mark) => {
    Reflect.set(window, mark, true);
  }, STAY_MARK);
}

async function expectNotReloaded(page: Page) {
  expect(
    await page.evaluate(
      (mark) => Reflect.get(window, mark) === true,
      STAY_MARK,
    ),
  ).toBe(true);
}

/** 탭이 뒤로 갔다가 다시 앞으로 나온 것처럼 화면이 숨었다 보이는 이벤트를 보낸다 */
async function hideAndShowTab(page: Page) {
  await page.evaluate(() => {
    for (const state of ["hidden", "visible"] as const) {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }
  });
}

/** 브라우저가 지난 페이지를 메모리에서 그대로 되살린 것처럼 pageshow(persisted)를 보낸다 */
async function restoreFromMemory(page: Page) {
  await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
  });
}

function main(page: Page) {
  return page.getByRole("main");
}

function tab(page: Page, name: "식단" | "장보기" | "레시피" | "설정") {
  return page
    .getByRole("navigation", { name: "주요 화면" })
    .getByRole("link", { name, exact: true });
}

/** 주 이동 줄의 날짜 범위 (식단 화면에만 있다) */
function weekRange(page: Page) {
  return page.getByRole("heading", { level: 2, name: /\(월\) ~ / });
}

function selectedDay(page: Page) {
  return main(page).getByRole("button", { name: /선택됨/ });
}

function dayCell(page: Page, name: string) {
  return main(page).getByRole("button", {
    name: new RegExp(`^\\S+ \\d+(?: \\S+)?, ${name}`),
  });
}

function shoppingWeekLine(page: Page, text: string) {
  return main(page).getByText(text, { exact: true });
}

function checkbox(page: Page, name: string) {
  return main(page).getByRole("checkbox", {
    name: `${name} 집에 있음`,
    exact: true,
  });
}

/** 누르는 영역을 넓힌 라벨이 체크박스 위에 있어 라벨을 누른다 (f07-home-check.e2e.ts와 같다) */
function tap(box: Locator) {
  return box.locator("xpath=..").click();
}

async function goToNextWeek(page: Page, times = 1) {
  for (let count = 0; count < times; count += 1) {
    await page.getByRole("button", { name: "다음 주" }).click();
  }
}

test.beforeEach(async () => {
  await resetE2eDatabase();
});

test("F-12 1번: 일요일에 식단 화면에서 다음 주를 보다가 새로고침해도 다음 주가 그대로다", async ({
  context,
  page,
}) => {
  await setToday(context, page, "2026-12-06");
  await page.goto("/");
  await goToNextWeek(page);
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");
  await expect(page).toHaveURL(/week=2026-12-07/);

  await page.reload();
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");
});

test("F-12 2번: 다음 주(확정)를 보다가 하단 탭으로 장보기에 가서 새로고침해도 그 주의 목록이다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(confirmedWeek("2026-12-07"));
  await setToday(context, page, "2026-12-06");
  await page.goto("/");
  await goToNextWeek(page);
  await expect(page.getByText("다음 주 · 확정됨")).toBeVisible();

  await tab(page, "장보기").click();
  const line = shoppingWeekLine(
    page,
    "다음 주 · 12.7(월) ~ 12.13(일) · 확정됨",
  );
  await expect(line).toBeVisible();

  await page.reload();
  await expect(line).toBeVisible();
});

test("F-12 3번: 수요일에 2주 뒤를 보던 탭이 목요일에 다시 로드되면 오늘이 속한 주이고 목요일이 오늘로 골라져 있다", async ({
  context,
  page,
}) => {
  // 요일 칸은 식단이 있는 주에서만 버튼이다
  await insertE2eWeekPlan(confirmedWeek("2026-11-30"));
  await setToday(context, page, "2026-12-02");
  await page.goto("/");
  await goToNextWeek(page, 2);
  await expect(weekRange(page)).toHaveText("12.14(월) ~ 12.20(일)");

  await setToday(context, page, "2026-12-03");
  await page.reload();
  await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");
  await expect(main(page).getByRole("button", { name: /오늘/ })).toHaveCount(1);
  await expect(dayCell(page, "12월 3일 목요일, 오늘")).toBeVisible();
  await expect(selectedDay(page)).toHaveAccessibleName(/12월 3일 목요일/);
});

for (const [label, bringBack] of [
  ["화면이 다시 보임", hideAndShowTab],
  ["브라우저가 페이지를 되살림", restoreFromMemory],
] as const) {
  test(`F-12 3번: 수요일에 2주 뒤를 보던 탭이 목요일에 다시 로드 없이 나타나도 오늘이 속한 주로 바뀐다 (${label})`, async ({
    context,
    page,
  }) => {
    await insertE2eWeekPlan(confirmedWeek("2026-11-30"));
    await setToday(context, page, "2026-12-02");
    await page.goto("/");
    await goToNextWeek(page, 2);
    await expect(weekRange(page)).toHaveText("12.14(월) ~ 12.20(일)");
    await markWindow(page);

    await setToday(context, page, "2026-12-03");
    await bringBack(page);
    await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");
    await expect(dayCell(page, "12월 3일 목요일, 오늘")).toBeVisible();
    await expect(selectedDay(page)).toHaveAccessibleName(/12월 3일 목요일/);
    await expectNotReloaded(page);
  });
}

test("F-12 3번: 같은 날 안에서는 화면이 다시 보여도 보던 주가 그대로다", async ({
  context,
  page,
}) => {
  await setToday(context, page, "2026-12-02");
  await page.goto("/");
  await goToNextWeek(page, 2);
  await expect(weekRange(page)).toHaveText("12.14(월) ~ 12.20(일)");
  await expect(page).toHaveURL(/week=2026-12-14/);

  await hideAndShowTab(page);
  await restoreFromMemory(page);
  await expect(weekRange(page)).toHaveText("12.14(월) ~ 12.20(일)");
  await expect(page).toHaveURL(/week=2026-12-14/);
});

test("F-12 4번: 장보기에서 2주 뒤를 보던 탭이 목요일에 나타나면 오늘이 속한 주의 목록이고, 식단이 없으면 빈 화면이다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(confirmedWeek("2026-12-14"));
  await setToday(context, page, "2026-12-02");
  await page.goto("/");
  await goToNextWeek(page, 2);
  await expect(page.getByText("2주 뒤 · 확정됨")).toBeVisible();
  await tab(page, "장보기").click();
  await expect(
    shoppingWeekLine(page, "2주 뒤 · 12.14(월) ~ 12.20(일) · 확정됨"),
  ).toBeVisible();
  await markWindow(page);

  // 다시 로드 없이 나타남: 2026-11-30 주에 식단이 없어 빈 화면
  await setToday(context, page, "2026-12-03");
  await hideAndShowTab(page);
  await expect(
    shoppingWeekLine(page, "이번 주 · 11.30(월) ~ 12.6(일)"),
  ).toBeVisible();
  await expect(
    main(page).getByRole("link", { name: "식단 화면으로 가기" }),
  ).toBeVisible();
  await expectNotReloaded(page);
});

test("F-12 4번: 장보기에서 2주 뒤를 보던 탭이 목요일에 다시 로드되면 오늘이 속한 주의 확정 목록이다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(confirmedWeek("2026-11-30"));
  await insertE2eWeekPlan(confirmedWeek("2026-12-14"));
  await setToday(context, page, "2026-12-02");
  await page.goto("/");
  await goToNextWeek(page, 2);
  await tab(page, "장보기").click();
  await expect(
    shoppingWeekLine(page, "2주 뒤 · 12.14(월) ~ 12.20(일) · 확정됨"),
  ).toBeVisible();

  await setToday(context, page, "2026-12-03");
  await page.reload();
  await expect(
    shoppingWeekLine(page, "이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await expect(checkbox(page, "목살")).toBeVisible();
});

test('F-12 4번, F-13 7번: 장보기 탭이 날짜가 바뀐 뒤 다시 로드 없이 나타나면 "열어봄"이 새 오늘을 받아 지워진다', async ({
  context,
  page,
}) => {
  await context.route("https://www.coupang.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "" }),
  );
  await insertE2eWeekPlan(confirmedWeek("2026-11-30"));
  await setToday(context, page, "2026-12-02");
  await page.goto("/shopping");
  const porkCard = main(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("checkbox", { name: "목살 집에 있음", exact: true }),
    });
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    porkCard.getByRole("link", { name: /^목살 쿠팡에서 찾기/ }).click(),
  ]);
  await popup.close();
  await page.bringToFront();
  await expect(porkCard.getByText("열어봄 · 쿠팡에서 다시 찾기")).toBeVisible();
  await markWindow(page);

  await setToday(context, page, "2026-12-03");
  await hideAndShowTab(page);
  await expect(
    porkCard.getByRole("link", { name: "목살 쿠팡에서 찾기, 새 탭" }),
  ).toBeVisible();
  await expect(main(page).getByText("열어봄 · 쿠팡에서 다시 찾기")).toHaveCount(
    0,
  );
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("jipbap:coupang-opened")),
    )
    .toBeNull();
  await expectNotReloaded(page);
});

test("F-12 5번: 다음 주를 보다가 설정·레시피·장보기를 하단 탭으로 오가도 그 주가 보인다", async ({
  page,
}) => {
  // 오늘은 playwright.config.ts의 2026-12-02(수). 2026-12-07 주가 다음 주다
  await insertE2eWeekPlan(confirmedWeek("2026-12-07"));
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00+09:00"));
  await page.goto("/");
  await goToNextWeek(page);
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");

  // 식단 → 설정 → 식단
  await tab(page, "설정").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "설정" }),
  ).toBeVisible();
  await tab(page, "식단").click();
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");

  // 식단 → 레시피 → 장보기 → 식단
  await tab(page, "레시피").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "레시피" }),
  ).toBeVisible();
  await tab(page, "장보기").click();
  await expect(
    shoppingWeekLine(page, "다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
  await tab(page, "식단").click();
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");

  // 레시피 화면 안의 링크로 간 폼(주소에 주가 없음)에서도 하단 탭은 그 주를 싣는다
  await tab(page, "레시피").click();
  await main(page).getByRole("link", { name: "레시피 추가" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "레시피 추가" }),
  ).toBeVisible();
  await tab(page, "장보기").click();
  await expect(
    shoppingWeekLine(page, "다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
});

test("F-12 5번: 이번 주로 돌아오면 하단 탭도 다음 주를 싣지 않는다", async ({
  page,
}) => {
  await insertE2eWeekPlan(confirmedWeek("2026-11-30"));
  await insertE2eWeekPlan(confirmedWeek("2026-12-07"));
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00+09:00"));
  await page.goto("/");
  await goToNextWeek(page);
  await tab(page, "설정").click();
  await tab(page, "식단").click();
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");
  await page.getByRole("button", { name: "이번 주로" }).click();
  await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");

  await tab(page, "장보기").click();
  await expect(
    shoppingWeekLine(page, "이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
});

test('F-12 6번: 일요일에 주소의 주가 "abc"이면 오류 화면이 아니라 오늘이 속한 주가 보인다', async ({
  context,
  page,
}) => {
  await setToday(context, page, "2026-12-06");
  await page.goto("/?week=abc&on=2026-12-06");
  await expect(weekRange(page)).toHaveText("11.30(월) ~ 12.6(일)");
  await expect(
    page.getByRole("heading", { name: "화면을 불러오지 못했습니다" }),
  ).toHaveCount(0);

  await page.goto("/shopping?week=abc&on=2026-12-06");
  await expect(
    shoppingWeekLine(page, "이번 주 · 11.30(월) ~ 12.6(일)"),
  ).toBeVisible();
});

test("F-12 7번: 다음 주 목요일을 고르면 새로고침·설정 다녀오기에도 남고, 날짜가 바뀐 뒤 나타나면 오늘이 골라진다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(confirmedWeek("2026-12-07"));
  await setToday(context, page, "2026-12-06");
  await page.goto("/");
  await goToNextWeek(page);
  await dayCell(page, "12월 10일 목요일").click();
  await expect(selectedDay(page)).toHaveAccessibleName(/12월 10일 목요일/);

  await page.reload();
  await expect(weekRange(page)).toHaveText("12.7(월) ~ 12.13(일)");
  await expect(selectedDay(page)).toHaveAccessibleName(/12월 10일 목요일/);

  await tab(page, "설정").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "설정" }),
  ).toBeVisible();
  await tab(page, "식단").click();
  await expect(selectedDay(page)).toHaveAccessibleName(/12월 10일 목요일/);
  await markWindow(page);

  // 다음 날(월)이 되면 오늘이 속한 주가 마침 보던 주(2026-12-07)다. 그래도 오늘(월)이 골라진다
  await setToday(context, page, "2026-12-07");
  await hideAndShowTab(page);
  await expect(dayCell(page, "12월 7일 월요일, 오늘")).toBeVisible();
  await expect(selectedDay(page)).toHaveAccessibleName(/12월 7일 월요일/);
  await expect(page.getByText("이번 주 · 확정됨")).toBeVisible();
  await expectNotReloaded(page);
});

test("F-07 5번 (F-12에서 확인): 과거 주를 식단 화면에서 보다가 하단 탭으로 장보기에 가면 그 주의 목록과 저장한 체크가 보이고 바꿀 수 없다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(confirmedWeek("2026-11-23"));

  // 그 주가 이번 주였을 때(2026-11-25) 목살을 체크해 둔다
  await setToday(context, page, "2026-11-25");
  await page.goto("/shopping");
  await tap(checkbox(page, "목살"));
  await expect(checkbox(page, "목살")).toBeChecked();
  await page.reload();
  await expect(checkbox(page, "목살")).toBeChecked();

  await setToday(context, page, "2026-12-02");
  await page.goto("/");
  await page.getByRole("button", { name: "이전 주" }).click();
  await expect(weekRange(page)).toHaveText("11.23(월) ~ 11.29(일)");
  await tab(page, "장보기").click();

  await expect(
    shoppingWeekLine(
      page,
      "지난주 · 11.23(월) ~ 11.29(일) · 확정됨 · 보기 전용",
    ),
  ).toBeVisible();
  await expect(checkbox(page, "목살")).toBeChecked();
  const boxes = main(page).getByRole("checkbox");
  const boxCount = await boxes.count();
  expect(boxCount).toBeGreaterThan(0);
  for (let index = 0; index < boxCount; index += 1) {
    await expect(boxes.nth(index)).toBeDisabled();
  }
  await checkbox(page, "두부").click({ force: true });
  await expect(checkbox(page, "두부")).not.toBeChecked();
  await expect(checkbox(page, "목살")).toBeChecked();
});
