import AxeBuilder from "@axe-core/playwright";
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
 * F-13 장보기: 쿠팡 "열어봄" 표시 (docs/design.md 3.4, V4, N7).
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다. 날짜를 바꿀 때는 쿠키(서버)와 시계(브라우저)를 함께 바꾼다.
 * 쿠팡으로 나가는 요청은 가로채 빈 페이지로 돌려준다 (실제 쿠팡에 요청하지 않는다).
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// F-07과 같은 주. 목살 510 g (B-15 1번)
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

const OPENED_TEXT = "열어봄 · 쿠팡에서 다시 찾기";
const STORAGE_KEY = "jipbap:coupang-opened";

async function setToday(context: BrowserContext, page: Page, date: string) {
  await context.addCookies([
    { name: FIXED_TODAY_COOKIE, value: date, url: "http://localhost:3100" },
  ]);
  await page.clock.setFixedTime(new Date(`${date}T12:00:00+09:00`));
}

async function blockCoupang(context: BrowserContext) {
  await context.route("https://www.coupang.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "" }),
  );
}

function main(page: Page) {
  return page.getByRole("main");
}

/** 품목 카드 하나 (집에 있음 체크박스 이름으로 찾는다) */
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

function coupangLink(page: Page, name: string) {
  return itemCard(page, name).getByRole("link", {
    name: new RegExp(`^${name}(,| )`),
  });
}

function openedLinks(page: Page) {
  return main(page).getByRole("link", {
    name: / 열어봄, 쿠팡에서 다시 찾기, /,
  });
}

function countLine(page: Page) {
  return main(page).getByText(/^살 것 \d+ · 재고 확인 \d+ · 집에 있음 \d+$/);
}

/** 쿠팡 버튼을 눌러 새 탭을 연 뒤 그 탭을 닫고 장보기 탭으로 돌아온다 */
async function openAndComeBack(
  context: BrowserContext,
  page: Page,
  link: Locator,
  press?: () => Promise<void>,
) {
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    press ? press() : link.click(),
  ]);
  await popup.close();
  await page.bringToFront();
}

async function expectOpened(page: Page, name: string) {
  const link = coupangLink(page, name);
  await expect(link).toHaveAccessibleName(
    `${name} 열어봄, 쿠팡에서 다시 찾기, 새 탭`,
  );
  await expect(link).toHaveText(OPENED_TEXT);
}

test.beforeEach(async ({ context, page }) => {
  await resetE2eDatabase();
  await setToday(context, page, "2026-12-02");
  await blockCoupang(context);
});

test('F-13 1·2번: 처음에는 "열어봄"이 없고, 목살의 쿠팡 버튼을 누르고 돌아오면 목살 카드에만 "열어봄"이 보인다', async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  await expect(coupangLink(page, "목살")).toBeVisible();

  // 1번: 어떤 품목에도 표시가 없다
  await expect(main(page).getByText(OPENED_TEXT)).toHaveCount(0);
  await expect(openedLinks(page)).toHaveCount(0);

  // 2번
  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await expectOpened(page, "목살");
  await expect(main(page).getByText(OPENED_TEXT)).toHaveCount(1);
  await expect(openedLinks(page)).toHaveCount(1);
  await expect(coupangLink(page, "등심")).toHaveAccessibleName(
    "등심 쿠팡에서 찾기, 새 탭",
  );

  // 다시 누르면 쿠팡이 또 열리고 표시는 그대로다 (3.4)
  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await expectOpened(page, "목살");
});

test('F-13 2번 (키보드): 쿠팡 버튼에 포커스를 두고 Enter를 누르면 열리고 "열어봄"이 된다', async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  const link = coupangLink(page, "두부");
  await link.focus();
  await openAndComeBack(context, page, link, () =>
    page.keyboard.press("Enter"),
  );
  await expectOpened(page, "두부");
  await expect(openedLinks(page)).toHaveCount(1);
});

test('F-13 3번: "열어봄"을 단 뒤 새로고침해도 목살 카드의 표시가 남아 있다', async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await expectOpened(page, "목살");

  await page.reload();
  await expectOpened(page, "목살");
  await expect(openedLinks(page)).toHaveCount(1);
});

test('fe 공통 (1.9): 하단 탭으로 떠났다 돌아와도 "열어봄" 표시는 남는다', async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await expectOpened(page, "목살");

  const tabs = page.getByRole("navigation", { name: "주요 화면" });
  await tabs.getByRole("link", { name: "설정" }).click();
  await expect(page).toHaveURL(/\/settings/);
  await tabs.getByRole("link", { name: "장보기" }).click();
  await expect(page).toHaveURL(/\/shopping/);
  await expectOpened(page, "목살");
  await expect(openedLinks(page)).toHaveCount(1);
});

test('F-13 4번: "열어봄"인 목살은 살 목록에 그대로 있고 "집에 있음" 체크와 개수 줄이 바뀌지 않는다', async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  const before = await countLine(page).textContent();

  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await expectOpened(page, "목살");
  const checkbox = main(page).getByRole("checkbox", {
    name: "목살 집에 있음",
    exact: true,
  });
  await expect(checkbox).not.toBeChecked();
  await expect(
    main(page).getByRole("heading", { name: /^집에 있음/ }),
  ).toHaveCount(0);
  await expect(countLine(page)).toHaveText(before ?? "");

  await page.reload();
  await expect(checkbox).not.toBeChecked();
  await expect(countLine(page)).toHaveText(before ?? "");
});

test('F-13 5번: 다른 브라우저(새 컨텍스트)에서 같은 주의 장보기를 열면 "열어봄"이 없다', async ({
  browser,
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await expectOpened(page, "목살");

  // 저장소를 함께 쓰지 않는 새 브라우저 컨텍스트 = 시크릿 창
  const other = await browser.newContext({
    baseURL: "http://localhost:3100",
    viewport: page.viewportSize(),
    isMobile: true,
    hasTouch: true,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  });
  try {
    const otherPage = await other.newPage();
    await setToday(other, otherPage, "2026-12-02");
    await otherPage.goto("/shopping");
    await expect(coupangLink(otherPage, "목살")).toHaveAccessibleName(
      "목살 쿠팡에서 찾기, 새 탭",
    );
    await expect(openedLinks(otherPage)).toHaveCount(0);
  } finally {
    await other.close();
  }
});

test('F-13 6번: 2026-12-07 주에서 목살을 열어 봐도 2026-11-30 주의 목살 카드에는 "열어봄"이 없다 (N7)', async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await insertE2eWeekPlan({ ...WEEK_1130, weekStart: "2026-12-07" });

  await page.goto("/shopping?week=2026-12-07&on=2026-12-02");
  await expect(
    main(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await expectOpened(page, "목살");

  await page.goto("/shopping");
  await expect(
    main(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await expect(coupangLink(page, "목살")).toHaveAccessibleName(
    "목살 쿠팡에서 찾기, 새 탭",
  );
  await expect(openedLinks(page)).toHaveCount(0);

  // 12-07 주로 돌아가면 그 주의 표시는 남아 있다
  await page.goto("/shopping?week=2026-12-07&on=2026-12-02");
  await expectOpened(page, "목살");
});

test('F-13 7번: 날짜가 바뀐 뒤(한국 시간) 같은 주의 장보기를 열면 "열어봄"이 모두 지워져 있다 (N7)', async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await openAndComeBack(context, page, coupangLink(page, "두부"));
  await expect(openedLinks(page)).toHaveCount(2);

  // 같은 주(2026-11-30 ~ 12-06) 안에서 다음 날로
  await setToday(context, page, "2026-12-03");
  await page.goto("/shopping");
  await expect(
    main(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await expect(coupangLink(page, "목살")).toHaveAccessibleName(
    "목살 쿠팡에서 찾기, 새 탭",
  );
  await expect(openedLinks(page)).toHaveCount(0);
  // 브라우저 저장소의 기록도 지워진다
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .toBeNull();
});

test('F-13 L4: 과거 주의 장보기에서도 쿠팡 버튼을 누를 수 있고 "열어봄"이 보인다 (docs/design.md 3.7)', async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan({ ...WEEK_1130, weekStart: "2026-11-23" });
  await page.goto("/shopping?week=2026-11-23&on=2026-12-02");
  await expect(main(page).getByText(/보기 전용$/)).toBeVisible();
  await openAndComeBack(context, page, coupangLink(page, "목살"));
  await expectOpened(page, "목살");
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fe 공통: "열어봄" 버튼 접근성 자동 검사 (${colorScheme === "dark" ? "어두운" : "밝은"} 화면)`, () => {
    test.use({ colorScheme });

    test('"열어봄" 버튼이 있는 목록에서 axe 위반이 없다', async ({
      context,
      page,
    }) => {
      await insertE2eWeekPlan(WEEK_1130);
      await page.goto("/shopping");
      await openAndComeBack(context, page, coupangLink(page, "목살"));
      await expectOpened(page, "목살");
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
