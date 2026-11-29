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
 * F-07 장보기: "집에 있음" 체크와 합산 내역.
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다. 다른 날짜가 필요한 테스트는 쿠키로 바꾼다.
 * 체크는 화면에서 직접 눌러 저장한다 (be의 준비 함수에는 체크를 넣는 함수가 없다).
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// 목살은 월 점심 제육볶음 180 + 화 점심 돼지 목살 구이 200 + 수 점심 두부 김치찌개 130 = 510 g (B-15 1번)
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

const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
const HELP_CURRENT = "집에 있는 품목은 체크하면 살 목록에서 빠집니다.";

async function setToday(context: BrowserContext, page: Page, date: string) {
  await context.addCookies([
    { name: FIXED_TODAY_COOKIE, value: date, url: "http://localhost:3100" },
  ]);
  await page.clock.setFixedTime(new Date(`${date}T12:00:00+09:00`));
}

function main(page: Page) {
  return page.getByRole("main");
}

function checkbox(page: Page, name: string) {
  return main(page).getByRole("checkbox", {
    name: `${name} 집에 있음`,
    exact: true,
  });
}

/**
 * 체크박스를 손가락으로 누른다. 누르는 영역을 44 × 44로 넓힌 라벨(docs/design.md 1.5)이 체크박스 위에 있어
 * 실제 손가락도 라벨을 누른다. 그래서 라벨의 가운데(= 체크박스의 가운데)를 누른다.
 */
function tap(box: Locator) {
  return box.locator("xpath=..").click();
}

/** 묶음 하나 (제목으로 찾는다) */
function group(page: Page, title: string | RegExp) {
  return main(page)
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title }) });
}

/** 묶음 안의 품목 카드 하나 */
function cardIn(page: Page, title: string | RegExp, name: string) {
  return group(page, title)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("checkbox", {
        name: `${name} 집에 있음`,
        exact: true,
      }),
    });
}

function countLine(page: Page) {
  return main(page).getByText(/^살 것 \d+ · 재고 확인 \d+ · 집에 있음 \d+$/);
}

/** 개수 줄의 세 숫자 */
async function counts(page: Page) {
  const text = (await countLine(page).textContent()) ?? "";
  return (text.match(/\d+/g) ?? []).map(Number);
}

/** 서버 액션(POST)을 끊는다. 돌려준 함수를 부르면 다시 통과시킨다 */
async function failSaves(page: Page) {
  const handler = (route: Parameters<Parameters<Page["route"]>[1]>[0]) =>
    route.request().method() === "POST" ? route.abort() : route.fallback();
  await page.route("**/*", handler);
  return () => page.unroute("**/*", handler);
}

test.beforeEach(async ({ context, page }) => {
  await resetE2eDatabase();
  await setToday(context, page, "2026-12-02");
});

test("F-07 1번: 목살을 체크하면 살 목록에서 빠져 집에 있음 묶음으로 가고, 새로고침해도 같은 주에서 빠져 있다 (N6)", async ({
  page,
}) => {
  // 기본으로 열리는 이번 주가 아닌 다음 주를 본다. 새로고침 뒤에도 그 주여야 한다
  await insertE2eWeekPlan(WEEK_1130);
  await insertE2eWeekPlan({ ...WEEK_1130, weekStart: "2026-12-07" });
  await page.goto("/");
  await page.getByRole("button", { name: "다음 주" }).click();
  await main(page).getByRole("link", { name: "장보기 보기" }).click();
  await expect(
    main(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
  const [buy, stock, home] = await counts(page);
  expect(home).toBe(0);

  await tap(checkbox(page, "목살"));
  // 서버를 기다리지 않고 옮겨 보인다 (3.5). 개수 줄도 바뀐다
  await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);
  await expect(cardIn(page, "단백질", "목살")).toHaveCount(0);
  await expect(checkbox(page, "목살")).toBeChecked();
  await expect(countLine(page)).toHaveText(
    `살 것 ${buy - 1} · 재고 확인 ${stock} · 집에 있음 1`,
  );
  // 집에 있음 카드: 살 양은 보이고 쿠팡 버튼은 없다
  await expect(cardIn(page, "집에 있음 1", "목살")).toContainText("510 g");
  await expect(
    cardIn(page, "집에 있음 1", "목살").getByRole("link"),
  ).toHaveCount(0);

  await page.reload();
  await expect(
    main(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
  await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);
  await expect(checkbox(page, "목살")).toBeChecked();

  // 주마다 따로다: 이번 주의 목살은 체크되지 않았다
  await page.goto("/shopping");
  await expect(
    main(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await expect(cardIn(page, "단백질", "목살")).toHaveCount(1);
  await expect(checkbox(page, "목살")).not.toBeChecked();
});

test("F-07 2번: 체크한 목살을 해제하면 살 목록의 원래 자리로 돌아오고, 새로고침해도 남는다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  await expect(checkbox(page, "목살")).toBeVisible();
  const proteinNames = await group(page, "단백질")
    .getByRole("checkbox")
    .evaluateAll((boxes) => boxes.map((box) => box.getAttribute("aria-label")));

  await tap(checkbox(page, "목살"));
  await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);
  await page.reload();
  await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);

  await tap(checkbox(page, "목살"));
  await expect(cardIn(page, "단백질", "목살")).toHaveCount(1);
  await expect(checkbox(page, "목살")).not.toBeChecked();
  await expect(group(page, /^집에 있음/)).toHaveCount(0);
  // 원래 자리: 단백질 묶음의 순서가 처음과 같다
  expect(
    await group(page, "단백질")
      .getByRole("checkbox")
      .evaluateAll((boxes) =>
        boxes.map((box) => box.getAttribute("aria-label")),
      ),
  ).toEqual(proteinNames);

  await page.reload();
  await expect(cardIn(page, "단백질", "목살")).toHaveCount(1);
  await expect(checkbox(page, "목살")).not.toBeChecked();
});

test("F-07 1·2번 (키보드): 스페이스로 체크·해제하고, 옮겨진 체크박스에 포커스가 남는다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");

  await checkbox(page, "두부").focus();
  await page.keyboard.press("Space");
  await expect(cardIn(page, "집에 있음 1", "두부")).toHaveCount(1);
  await expect(checkbox(page, "두부")).toBeFocused();

  await page.keyboard.press("Space");
  await expect(cardIn(page, "단백질", "두부")).toHaveCount(1);
  await expect(checkbox(page, "두부")).toBeFocused();
  await expect(checkbox(page, "두부")).not.toBeChecked();
});

test("F-07 3번: 모든 품목을 체크하면 살 것이 없습니다 화면이 보이고, 집에 있음 묶음에서 해제할 수 있다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  const [buy, stock] = await counts(page);
  const total = buy + stock;

  // 살 목록의 맨 앞 체크박스를 하나씩 누른다 (누르면 집에 있음 묶음으로 내려간다)
  for (let checked = 0; checked < total; checked += 1) {
    await tap(main(page).getByRole("checkbox", { checked: false }).first());
    await expect(countLine(page)).toHaveText(
      new RegExp(` · 집에 있음 ${checked + 1}$`),
    );
  }

  await expect(countLine(page)).toHaveText(
    `살 것 0 · 재고 확인 0 · 집에 있음 ${total}`,
  );
  await expect(
    main(page).getByRole("heading", { name: "살 것이 없습니다" }),
  ).toBeVisible();
  await expect(
    main(page).getByText("모든 품목을 집에 있음으로 표시했습니다."),
  ).toBeVisible();
  await expect(main(page).getByRole("heading", { level: 2 })).toHaveText([
    "살 것이 없습니다",
    `집에 있음 ${total}`,
  ]);

  // 새로고침해도 그대로이고, 집에 있음 묶음에서 해제할 수 있다
  await page.reload();
  await expect(
    main(page).getByRole("heading", { name: "살 것이 없습니다" }),
  ).toBeVisible();
  await tap(checkbox(page, "목살"));
  await expect(cardIn(page, "단백질", "목살")).toHaveCount(1);
  await expect(
    main(page).getByRole("heading", { name: "살 것이 없습니다" }),
  ).toHaveCount(0);
});

test("F-07 4번: 목살 카드의 합산 내역을 펼치면 날짜·끼니·메뉴·분량 줄이 보이고 다시 접힌다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");

  const pork = cardIn(page, "단백질", "목살");
  const usages = pork.locator("details li");
  await expect(usages.first()).toBeHidden();
  await pork.locator("summary").click();
  await expect(usages).toHaveText([
    "월 점심 · 제육볶음 + 밥 · 180 g",
    "화 점심 · 돼지 목살 구이 + 밥 · 200 g",
    "수 점심 · 두부 김치찌개 + 밥 · 130 g",
  ]);
  // 펼치기는 체크와 따로다: 펼쳐도 체크되지 않는다
  await expect(checkbox(page, "목살")).not.toBeChecked();
  await pork.locator("summary").click();
  await expect(usages.first()).toBeHidden();
});

test("F-07 5번: 과거 주의 장보기는 저장한 체크가 보이고 체크·해제할 수 없으며, 합산 내역은 펼쳐진다 (L4)", async ({
  context,
  page,
}) => {
  const PAST_WEEK = { ...WEEK_1130, weekStart: "2026-11-23" };
  await insertE2eWeekPlan(PAST_WEEK);

  // 그 주가 이번 주였을 때(2026-11-25) 목살을 체크해 둔다
  await setToday(context, page, "2026-11-25");
  await page.goto("/shopping");
  await expect(
    main(page).getByText("이번 주 · 11.23(월) ~ 11.29(일) · 확정됨"),
  ).toBeVisible();
  await tap(checkbox(page, "목살"));
  await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);
  // 서버에 저장될 때까지 기다린다
  await page.reload();
  await expect(checkbox(page, "목살")).toBeChecked();

  // 오늘이 2026-12-02. 식단 화면에서 그 주를 보다가 장보기로 가는 길(하단 탭이 보던 주를 싣는 것)은 F-12다.
  // 여기서는 그 탭이 만들 주소로 바로 연다
  await setToday(context, page, "2026-12-02");
  await page.goto("/shopping?week=2026-11-23&on=2026-12-02");

  await expect(
    main(page).getByText("지난주 · 11.23(월) ~ 11.29(일) · 확정됨 · 보기 전용"),
  ).toBeVisible();
  await expect(
    main(page).getByText(
      "지난 주의 목록은 보기 전용입니다. 집에 있음 체크를 바꿀 수 없습니다.",
    ),
  ).toBeVisible();
  await expect(main(page).getByText(HELP_CURRENT)).toHaveCount(0);
  // 저장해 둔 체크가 보인다
  await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);
  await expect(checkbox(page, "목살")).toBeChecked();
  // 모든 체크박스를 누를 수 없다 (살 목록과 집에 있음 묶음 모두)
  const boxes = main(page).getByRole("checkbox");
  const boxCount = await boxes.count();
  for (let index = 0; index < boxCount; index += 1) {
    await expect(boxes.nth(index)).toBeDisabled();
  }
  await checkbox(page, "두부").click({ force: true });
  await expect(checkbox(page, "두부")).not.toBeChecked();
  await expect(cardIn(page, "단백질", "두부")).toHaveCount(1);

  // 합산 내역은 펼쳐 볼 수 있다
  await cardIn(page, "단백질", "두부").locator("summary").click();
  await expect(
    cardIn(page, "단백질", "두부").locator("details li").first(),
  ).toBeVisible();
});

test("fe 공통 (3.7): 이번 주로 열어 둔 탭에서 날짜가 바뀐 뒤 체크하면 거절 문구가 카드 안에 보이고 원래 자리로 돌아간다", async ({
  context,
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await setToday(context, page, "2026-12-06");
  await page.goto("/shopping");
  await expect(
    main(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();

  // 서버의 오늘만 다음 날(월)로 넘긴다. 열어 둔 화면은 그대로 이번 주다
  await context.addCookies([
    {
      name: FIXED_TODAY_COOKIE,
      value: "2026-12-07",
      url: "http://localhost:3100",
    },
  ]);
  await tap(checkbox(page, "목살"));

  const pork = cardIn(page, "단백질", "목살");
  await expect(pork.getByRole("alert")).toHaveText(
    "지난 주의 목록은 보기 전용이라 바꿀 수 없습니다.",
  );
  await expect(checkbox(page, "목살")).not.toBeChecked();
  await expect(group(page, /^집에 있음/)).toHaveCount(0);
});

test("fe 공통 (V5, 3.5): 저장이 실패하면 원래 자리와 상태로 돌아가 그 카드 안에 문구가 보이고, 다시 눌러 성공하면 사라진다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");

  // 체크 실패: 살 목록 카드의 쿠팡 버튼 위
  const allowSaves = await failSaves(page);
  await tap(checkbox(page, "목살"));
  const pork = cardIn(page, "단백질", "목살");
  await expect(pork.getByRole("alert")).toHaveText(SAVE_FAILED);
  await expect(checkbox(page, "목살")).not.toBeChecked();
  await expect(group(page, /^집에 있음/)).toHaveCount(0);
  const alertBox = await pork.getByRole("alert").boundingBox();
  const linkBox = await pork.getByRole("link").boundingBox();
  expect(alertBox?.y ?? 0).toBeLessThan(linkBox?.y ?? 0);

  // 다시 눌러 성공하면 문구가 사라진다
  await allowSaves();
  await tap(checkbox(page, "목살"));
  await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);
  await expect(main(page).getByRole("alert")).toHaveCount(0);

  // 해제 실패: 집에 있음 카드의 이름 아래. 체크된 채로 남는다
  const allowAgain = await failSaves(page);
  await tap(checkbox(page, "목살"));
  const atHome = cardIn(page, "집에 있음 1", "목살");
  await expect(atHome.getByRole("alert")).toHaveText(SAVE_FAILED);
  await expect(checkbox(page, "목살")).toBeChecked();
  const nameBox = await atHome.getByText("목살", { exact: true }).boundingBox();
  const atHomeAlertBox = await atHome.getByRole("alert").boundingBox();
  expect(atHomeAlertBox?.y ?? 0).toBeGreaterThan(nameBox?.y ?? 0);
  expect(atHomeAlertBox?.x ?? 0).toBeCloseTo(nameBox?.x ?? 0, 0);
  // 화면은 오류 화면으로 바뀌지 않는다
  await expect(
    main(page).getByRole("heading", { name: "화면을 불러오지 못했습니다" }),
  ).toHaveCount(0);
  await allowAgain();
});

test("fe 공통 (1.9): 카드 안의 저장 실패 문구는 하단 탭으로 떠났다 돌아오면 사라진다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");

  const allowSaves = await failSaves(page);
  await tap(checkbox(page, "목살"));
  await expect(cardIn(page, "단백질", "목살").getByRole("alert")).toHaveText(
    SAVE_FAILED,
  );
  await allowSaves();

  const tabs = page.getByRole("navigation", { name: "주요 화면" });
  await tabs.getByRole("link", { name: "설정" }).click();
  await expect(page).toHaveURL(/\/settings/);
  await tabs.getByRole("link", { name: "장보기" }).click();
  await expect(page).toHaveURL(/\/shopping/);
  await expect(checkbox(page, "목살")).toBeVisible();
  await expect(main(page).getByRole("alert")).toHaveCount(0);
  await expect(checkbox(page, "목살")).not.toBeChecked();
});

test("fe 공통: 집에 있음 카드는 최소 높이 56이고, 이름이 길거나 알림이 붙어도 체크박스는 첫 줄 자리에 있다 (3.5)", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/shopping");
  await tap(checkbox(page, "목살"));
  const atHome = cardIn(page, "집에 있음 1", "목살");
  await expect(atHome).toHaveCount(1);
  const cardBox = await atHome.boundingBox();
  // 안쪽 12 + 첫 줄 32 + 12 = 56에 테두리 1px 위아래 (살 목록 카드의 112도 같다)
  expect(cardBox?.height).toBeCloseTo(56 + 2, 0);

  const allowSaves = await failSaves(page);
  await tap(checkbox(page, "목살"));
  await expect(atHome.getByRole("alert")).toBeVisible();
  const grownBox = await atHome.boundingBox();
  const boxBox = await checkbox(page, "목살").boundingBox();
  expect(grownBox?.height ?? 0).toBeGreaterThan(58);
  // 체크박스 위 = 카드 위 + 테두리 1 + 여백 12 + (32 - 24) / 2
  expect((boxBox?.y ?? 0) - (grownBox?.y ?? 0)).toBeCloseTo(1 + 12 + 4, 0);
  await allowSaves();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fe 공통: 집에 있음 체크 접근성 자동 검사 (${colorScheme === "dark" ? "어두운" : "밝은"} 화면)`, () => {
    test.use({ colorScheme });

    test("집에 있음 묶음, 실패 문구, 과거 주의 체크된 카드에서 axe 위반이 없다", async ({
      context,
      page,
    }) => {
      await insertE2eWeekPlan(WEEK_1130);
      await page.goto("/shopping");
      await tap(checkbox(page, "목살"));
      await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);
      await page.reload();
      await expect(cardIn(page, "집에 있음 1", "목살")).toHaveCount(1);

      const allowSaves = await failSaves(page);
      await tap(checkbox(page, "두부"));
      await tap(checkbox(page, "목살"));
      await expect(main(page).getByRole("alert")).toHaveCount(2);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await allowSaves();

      // 같은 주가 지난주가 된 날: 체크된 카드와 체크 안 된 카드 모두 누를 수 없는 모양이다
      await setToday(context, page, "2026-12-09");
      await page.goto("/shopping?week=2026-11-30&on=2026-12-09");
      await expect(main(page).getByText(/보기 전용$/)).toBeVisible();
      await expect(checkbox(page, "목살")).toBeChecked();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
