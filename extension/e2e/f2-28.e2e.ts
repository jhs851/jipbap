/// <reference types="chrome" />
import type { Page } from "@playwright/test";
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import type { ShoppingListSuccess } from "../../domain/api-responses.ts";
import { formatPurchase } from "../src/content/shopping-format.ts";
import {
  API_BASE_URL,
  expect,
  REMOVES_UNKNOWN_PATH,
  test,
} from "./extension-test.ts";

/**
 * F2-28 쿠팡 확장 뼈대와 목록 읽기 (design-v2 20장). 서버의 오늘은 2026-12-06(일)이다 (playwright.config.ts).
 * 쿠팡은 가짜 페이지다 (e2e/extension-test.ts). 진짜 쿠팡에서 볼 것(2·5·6번의 실제 화면)은 심바 PC 확인 기록으로 한다.
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// e2e/f06-shopping-list.e2e.ts의 2026-11-30 주와 같은 식단 (목살 510 g, 두부 1.5모 → 2모, 계란 4개 → 10구 1판).
const DAYS: WeekSpec["days"] = {
  mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
  wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "차돌박이 숙주볶음 + 밥"],
  thu: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
  fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "skip"],
  sat: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "eat_out"],
};

function week(weekStart: string, status: WeekSpec["status"]): WeekSpec {
  return { weekStart, status, days: DAYS };
}

async function readShoppingList(weekStart: string) {
  const response = await fetch(
    `${API_BASE_URL}/api/weeks/${weekStart}/shopping-list`,
  );
  const body = (await response.json()) as ShoppingListSuccess;
  if (body.view.list === null) throw new Error(`${weekStart} 주에 목록이 없다`);
  return body.view.list.categories.flatMap((category) => category.items);
}

function handle(page: Page) {
  return page.getByRole("button", { name: /^장보기 목록 펼치기/ });
}

function panel(page: Page) {
  return page.getByRole("complementary", { name: "집밥 장보기 목록" });
}

async function openPanel(page: Page) {
  await handle(page).click();
  await expect(panel(page)).toBeVisible();
}

test.beforeEach(async () => {
  await resetE2eDatabase();
});

test("1번: 확장이 오류 없이 설치되고, 도구 막대 아이콘의 작은 창이 쿠팡이 아닌 탭에서 안내를 보인다", async ({
  context,
  serviceWorker,
}) => {
  const extensionId = new URL(serviceWorker.url()).host;
  const manifest = await serviceWorker.evaluate(() =>
    chrome.runtime.getManifest(),
  );
  expect(manifest.manifest_version).toBe(3);
  // web_accessible_resources가 없다 (쿠팡 페이지가 확장 파일을 시험해 볼 길을 주지 않는다, stack-v2 E.3)
  expect(manifest.web_accessible_resources).toBeUndefined();

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(
    popup.getByRole("heading", { name: "쿠팡에서 보입니다" }),
  ).toBeVisible();
  await expect(popup.getByRole("button", { name: "쿠팡 열기" })).toBeVisible();
});

test("2번: 다음 주가 확정이면 다음 주 목록이 끼워 넣어지고, 품목·구매량이 앱 장보기 API와 같다", async ({
  context,
}) => {
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  const page = await context.newPage();
  await page.goto("https://www.coupang.com/");

  // 처음 모양은 접힘 (design-v2 20.2)
  await expect(handle(page)).toHaveAccessibleName(
    /^장보기 목록 펼치기, 살 것 \d+$/,
  );
  await expect(panel(page)).toBeHidden();
  await openPanel(page);
  await expect(
    panel(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();

  const items = await readShoppingList("2026-12-07");
  const toBuy = items.filter((item) => !item.haveAtHome);
  await expect(panel(page).locator("li.item")).toHaveCount(toBuy.length);
  for (const item of toBuy) {
    const row = panel(page).locator(
      `li.item[data-ingredient-id="${item.ingredientId}"]`,
    );
    await expect(row).toContainText(item.name);
    await expect(row).toContainText(
      item.kind === "quantity"
        ? formatPurchase(item.purchase, item.unit)
        : "재고 확인",
    );
  }
  const quantityCount = toBuy.filter((item) => item.kind === "quantity").length;
  const stockCount = toBuy.length - quantityCount;
  await expect(
    panel(page).getByText(
      `살 것 ${quantityCount} · 재고 확인 ${stockCount} · 집에 있음 0`,
    ),
  ).toBeVisible();

  // 손으로 확인한 값 (e2e/f06의 같은 식단, B2-25 검색어 무게)
  const row = (name: string) =>
    panel(page).locator("li.item").filter({ hasText: name }).first();
  await expect(row("목살")).toContainText("510 g");
  await expect(row("목살")).toContainText("검색: 돼지 목살 구이용 500g");
  await expect(row("두부")).toContainText("2모");
  await expect(row("계란")).toContainText("10구 1판");
});

test("2번: 다음 주가 아직 초안이면 이번 주(11.30) 목록이 보인다", async ({
  context,
}) => {
  await insertE2eWeekPlan(week("2026-11-30", "confirmed"));
  await insertE2eWeekPlan(week("2026-12-07", "draft"));
  const page = await context.newPage();
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  await expect(
    panel(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
});

test("3번: 앱에서 목살을 집에 있음으로 체크하면 다시 열었을 때 집에 있음 묶음에 있다. 확장에는 체크를 바꾸는 곳이 없다", async ({
  context,
}) => {
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  const items = await readShoppingList("2026-12-07");
  const moksal = items.find((item) => item.name === "목살");
  if (moksal === undefined) throw new Error("목살이 없다");
  const saved = await fetch(
    `${API_BASE_URL}/api/weeks/2026-12-07/shopping-checks/${moksal.ingredientId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ haveAtHome: true }),
    },
  );
  expect(await saved.json()).toEqual({ ok: true });

  const page = await context.newPage();
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  await expect(
    panel(page).locator(`li.item[data-ingredient-id="${moksal.ingredientId}"]`),
  ).toHaveCount(0);
  const homeToggle = panel(page).getByRole("button", { name: "집에 있음 1" });
  await expect(homeToggle).toHaveAttribute("aria-expanded", "false");
  await homeToggle.click();
  await expect(
    panel(page).getByRole("listitem", { name: "목살, 집에 있음" }),
  ).toBeVisible();
  await expect(panel(page).getByRole("checkbox")).toHaveCount(0);
});

test("4번: 확정된 식단이 없으면 빈 화면, 손잡이는 –", async ({ context }) => {
  const page = await context.newPage();
  await page.goto("https://www.coupang.com/");
  await expect(handle(page)).toHaveAccessibleName(
    "장보기 목록 펼치기, 확정한 식단 없음",
  );
  await openPanel(page);
  await expect(
    panel(page).getByText("이 주에는 확정한 식단이 없습니다"),
  ).toBeVisible();
  await expect(
    panel(page).getByText("앱에서 식단을 확정하면 장보기 목록이 만들어집니다."),
  ).toBeVisible();
});

test("4번: 서버를 읽지 못하면 오류 화면과 다시 시도. 기억한 목록이 있으면 목록을 두고 알림", async ({
  context,
}) => {
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  await context.route(`${API_BASE_URL}/api/**`, (route) => route.abort());
  const page = await context.newPage();
  await page.goto("https://www.coupang.com/");
  await expect(handle(page)).toHaveAccessibleName(
    "장보기 목록 펼치기, 불러오지 못함",
  );
  await openPanel(page);
  await expect(
    panel(page).getByText("목록을 불러오지 못했습니다"),
  ).toBeVisible();

  await context.unroute(`${API_BASE_URL}/api/**`);
  await panel(page).getByRole("button", { name: "다시 시도" }).click();
  await expect(
    panel(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();

  // 목록을 한 번 읽은 뒤(서비스 워커가 기억함) 다시 못 읽으면: 목록을 그대로 두고 알림
  await context.route(`${API_BASE_URL}/api/**`, (route) => route.abort());
  await page.goto("https://www.coupang.com/np/search?q=x");
  await expect(
    panel(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
  await expect(
    panel(page).getByText(
      "새로 불러오지 못했습니다. 지금 보이는 목록은 마지막으로 불러온 것입니다.",
    ),
  ).toBeVisible();
});

test("5번(가짜 페이지): 첫 화면·검색 결과·상품·장바구니 주소마다 손잡이가 하나씩 붙고, 좁은 창에서는 펼치지 않는다", async ({
  context,
}) => {
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  const page = await context.newPage();
  for (const path of [
    "/",
    "/np/search?q=%EB%AA%A9%EC%82%B4",
    "/vp/products/1?itemId=2&vendorItemId=3",
    "/np/cart",
  ]) {
    await page.goto(`https://www.coupang.com${path}`);
    await expect(handle(page)).toBeVisible();
    await expect(page.locator("jipbap-shopping")).toHaveCount(1);
  }
  // 펼친 판은 창 오른쪽에 붙고 폭 360 (design-v2 20.2)
  await openPanel(page);
  // 밀려 나오는 움직임(200ms)이 끝난 뒤의 자리
  await expect
    .poll(async () => {
      const box = await panel(page).boundingBox();
      return box === null
        ? null
        : { width: box.width, right: box.x + box.width };
    })
    .toEqual({ width: 360, right: 1280 });

  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(panel(page)).toBeHidden();
  await handle(page).click();
  await expect(
    page.getByText(
      "창이 좁아 목록을 펼치지 않습니다. 창을 넓히거나 앱의 장보기 탭을 써 주세요.",
    ),
  ).toBeVisible();
  await expect(panel(page)).toBeHidden();
});

test("6번: 쿠팡이 목록을 계속 지우면 손을 떼고, 페이지는 그대로 동작하며, 아이콘에 ! 표시", async ({
  context,
  serviceWorker,
}) => {
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`https://www.coupang.com${REMOVES_UNKNOWN_PATH}`);
  await expect(page.locator("body")).toHaveAttribute(
    "data-page-still-works",
    "yes",
  );

  await expect
    .poll(() =>
      serviceWorker.evaluate(async () => {
        const [tab] = await chrome.tabs.query({
          url: "https://www.coupang.com/*",
        });
        return tab?.id === undefined
          ? null
          : chrome.action.getBadgeText({ tabId: tab.id });
      }),
    )
    .toBe("!");
  await expect(page.locator("jipbap-shopping")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test("7번: 쿠팡 안에서 화면을 옮겨도 펼침·보던 주·스크롤이 남고, 두 번 끼워 넣지 않는다", async ({
  context,
  serviceWorker,
}) => {
  await insertE2eWeekPlan(week("2026-11-30", "confirmed"));
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  await panel(page).getByRole("button", { name: "이전 주" }).click();
  await expect(
    panel(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  const scroll = panel(page).locator(".scroll");
  await scroll.evaluate((element) => {
    element.scrollTop = 120;
  });
  await page.waitForTimeout(500); // 스크롤 위치는 멈춘 뒤 0.3초에 기억한다

  await page.goto("https://www.coupang.com/vp/products/1");
  await expect(panel(page)).toBeVisible();
  await expect(
    panel(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await expect
    .poll(() => scroll.evaluate((element) => element.scrollTop))
    .toBe(120);
  await page.goBack();
  await expect(panel(page)).toBeVisible();
  await expect(page.locator("jipbap-shopping")).toHaveCount(1);

  // 도구 막대 아이콘(서비스 워커가 그 탭에 알림)으로 접고 편다
  const toggle = () =>
    serviceWorker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({
        url: "https://www.coupang.com/*",
      });
      if (tab?.id !== undefined)
        await chrome.tabs.sendMessage(tab.id, { type: "toggleExpanded" });
    });
  await toggle();
  await expect(panel(page)).toBeHidden();
  await toggle();
  await expect(panel(page)).toBeVisible();
});

test("8번: 앞 주로 넘기면 11.30 주, 확정된 식단이 없는 주로 넘기면 빈 화면. 지난 주는 보기 전용", async ({
  context,
}) => {
  await insertE2eWeekPlan(week("2026-11-30", "confirmed"));
  await insertE2eWeekPlan(week("2026-11-23", "confirmed"));
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  const page = await context.newPage();
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  const previous = panel(page).getByRole("button", { name: "이전 주" });

  await previous.click();
  await expect(
    panel(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await previous.click();
  await expect(
    panel(page).getByText(
      "지난주 · 11.23(월) ~ 11.29(일) · 확정됨 · 보기 전용",
    ),
  ).toBeVisible();
  await previous.click();
  await expect(
    panel(page).getByText("2주 전 · 11.16(월) ~ 11.22(일) · 보기 전용"),
  ).toBeVisible();
  await expect(
    panel(page).getByText("이 주에는 확정한 식단이 없습니다"),
  ).toBeVisible();
  await panel(page).getByRole("button", { name: "다음 주" }).click();
  await expect(
    panel(page).getByText(
      "지난주 · 11.23(월) ~ 11.29(일) · 확정됨 · 보기 전용",
    ),
  ).toBeVisible();
});
