import type { BrowserContext, Page } from "@playwright/test";
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import type { ShoppingListSuccess } from "../../domain/api-responses.ts";
import {
  API_BASE_URL,
  expect,
  PRODUCT_GONE_PATH,
  PRODUCT_WITHOUT_QUANTITY_PATH,
  test,
} from "./extension-test.ts";
import { handle, openPanel, panel, week } from "./locators.ts";

/**
 * F2-39 저장한 상품 화면 열고 수량 채우기 (design-v2 20.7, Q-EXT3).
 * 쿠팡 상품 화면은 가짜 페이지이고, 수량 칸 부분만 심바 PC에서 받은 쿠팡 HTML 구조를 따랐다 (e2e/fixtures/coupang-product-page.html).
 * 진짜 쿠팡에서의 확인은 심바 PC 기록으로 한다.
 */

const SAVED =
  "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455";

async function ingredientId(name: string): Promise<number> {
  const response = await fetch(
    `${API_BASE_URL}/api/weeks/2026-12-07/shopping-list`,
  );
  const body = (await response.json()) as ShoppingListSuccess;
  const item = body.view.list?.categories
    .flatMap((c) => c.items)
    .find((i) => i.name === name);
  if (item === undefined) throw new Error(`${name}이 없다`);
  return item.ingredientId;
}

async function saveProduct(
  name: string,
  url: string,
  unitAmount: number | null,
) {
  const id = await ingredientId(name);
  const response = await fetch(
    `${API_BASE_URL}/api/ingredients/${id}/coupang-product`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, unitAmount }),
    },
  );
  expect(await response.json()).toMatchObject({ ok: true });
}

async function newPage(context: BrowserContext, width = 1600): Promise<Page> {
  const page = await context.newPage();
  await page.setViewportSize({ width, height: 900 });
  await page.goto("https://www.coupang.com/np/search?q=x");
  await openPanel(page);
  return page;
}

function quantityInput(page: Page) {
  return page.locator('input[type="text"][maxlength="6"]');
}

test.beforeEach(async () => {
  await resetE2eDatabase();
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
});

test("1번·6번: 목살을 누르면 저장한 상품 화면이 열리고 수량 칸에 1, 목록은 펼친 채. 새로 고치면 다시 채우지 않는다", async ({
  context,
}) => {
  await saveProduct("목살", SAVED, 500);
  const page = await newPage(context);
  const row = panel(page).getByRole("button", {
    name: "목살 510 g, 저장한 상품, 1개 500 g, 1개 채움, 쿠팡에서 열기",
  });
  await row.click();
  await page.waitForURL((url) => url.pathname === "/vp/products/7335597976");
  await expect(quantityInput(page)).toHaveValue("1");
  // 2번: 수량 버튼은 누르지 않았다
  await expect(page.locator('button[data-pressed="yes"]')).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await expect(
    panel(page).getByText(
      "목살: 수량 1개를 채웠습니다. 확인하고 장바구니에 담아 주세요.",
    ),
  ).toBeVisible();

  // 6번: 사람이 수량을 바꾸고 새로 고쳐도 다시 채우지 않는다 (가짜 페이지는 새로 고치면 처음 값 3)
  await page.reload();
  await expect(panel(page)).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(quantityInput(page)).toHaveValue("3");
});

test("6번: 확장 목록을 거치지 않고 직접 연 상품 화면은 채우지 않는다", async ({
  context,
}) => {
  await saveProduct("목살", SAVED, 500);
  const page = await context.newPage();
  await page.goto(SAVED);
  await expect(handle(page)).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(quantityInput(page)).toHaveValue("3");
});

test("3번: 수량 칸을 찾지 못하면 상품 화면은 그대로이고, 알림에 문구와 넣을 수량. 좁은 창에서는 손잡이 옆 말풍선", async ({
  context,
}) => {
  await saveProduct(
    "목살",
    `https://www.coupang.com${PRODUCT_WITHOUT_QUANTITY_PATH}`,
    500,
  );
  const page = await newPage(context, 1280);
  await panel(page)
    .getByRole("button", { name: /^목살 510 g, 저장한 상품/ })
    .click();
  await page.waitForURL(
    (url) => url.pathname === PRODUCT_WITHOUT_QUANTITY_PATH,
  );
  const text =
    "목살: 수량 칸을 찾지 못했습니다. 수량 1개를 직접 넣어 주세요. 품절이거나 로그인이 필요한 화면일 수 있습니다.";
  // 1600보다 좁아 접혀 있고 말풍선으로 알린다 (20.2·20.7)
  // 접힌 판 안에도 같은 글이 있으므로(보이지 않음) 말풍선에서 찾는다
  await expect(page.locator(".bubble").getByText(text)).toBeVisible({
    timeout: 10_000,
  });
  await expect(panel(page)).toBeHidden();
  // 손잡이를 누르면 펼쳐지고 같은 글이 판 맨 위에 있다 (20.13-1 ②)
  await handle(page).click();
  await expect(panel(page).getByText(text)).toBeVisible();
});

test("3번: 저장한 상품이 없어져 쿠팡이 다른 화면으로 넘기면 그 사실과 검색으로 가는 길", async ({
  context,
}) => {
  await saveProduct("목살", `https://www.coupang.com${PRODUCT_GONE_PATH}`, 500);
  const page = await newPage(context);
  await panel(page)
    .getByRole("button", { name: /^목살 510 g, 저장한 상품/ })
    .click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(
    panel(page).getByText(
      "목살: 저장한 상품 화면이 열리지 않았습니다. 상품이 내려갔을 수 있습니다.",
    ),
  ).toBeVisible();
  await panel(page).getByRole("button", { name: "상품 바꾸는 법" }).click();
  await expect(
    panel(page).getByText(
      "원하는 상품 화면에서 … > 지금 보는 상품으로 바꾸기를 누릅니다.",
    ),
  ).toBeVisible();
  await panel(page).getByRole("button", { name: "쿠팡에서 검색" }).click();
  await page.waitForURL((url) => url.pathname === "/np/search");
  expect(new URL(page.url()).searchParams.get("q")).toBe(
    "돼지 목살 구이용 500g",
  );
});

test("4번: 상시 재고 품목에 저장한 상품은 상품 화면만 열고 수량 칸은 건드리지 않는다", async ({
  context,
}) => {
  await saveProduct(
    "단백질 파우더",
    "https://www.coupang.com/vp/products/555",
    30,
  );
  const page = await newPage(context);
  await panel(page)
    .getByRole("button", {
      name: /^단백질 파우더 재고 확인, 저장한 상품, 수량은 직접/,
    })
    .click();
  await page.waitForURL((url) => url.pathname === "/vp/products/555");
  await expect(panel(page)).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(quantityInput(page)).toHaveValue("3");
  await expect(panel(page).locator(".notice")).toHaveCount(0);
});
