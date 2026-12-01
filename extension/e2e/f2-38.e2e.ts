import type { BrowserContext, Page } from "@playwright/test";
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import type { ShoppingListSuccess } from "../../domain/api-responses.ts";
import { appFetch } from "./app-session.ts";
import { connectExtension } from "./connect-extension.ts";
import { API_BASE_URL, expect, test } from "./extension-test.ts";
import { openPanel, panel, week } from "./locators.ts";

/**
 * F2-38 쿠팡 상품 저장·바꾸기·지우기 (design-v2 20.6, Q-EXT4). 쿠팡 상품 화면은 가짜 페이지이고, 주소만 진짜 모양이다.
 * 확장은 탭 주소만 서버로 보낸다. 쿠팡 화면 내용은 읽지 않는다 (src/no-page-reading.test.ts가 지킨다).
 */

const PRODUCT_A =
  "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455&sourceType=srp_product_ads&rank=2";
const PRODUCT_A_SAVED =
  "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455";
const PRODUCT_B = "https://www.coupang.com/vp/products/1444872149";

async function moksalProduct() {
  const response = await appFetch(`/api/weeks/2026-12-07/shopping-list`);
  const body = (await response.json()) as ShoppingListSuccess;
  const items = body.view.list?.categories.flatMap((c) => c.items) ?? [];
  return items.find((item) => item.name === "목살")?.coupangProduct ?? null;
}

function moksalLine(page: Page) {
  return panel(page).locator("li.item").filter({ hasText: "목살" }).first();
}

async function openMenu(page: Page) {
  await panel(page).getByRole("button", { name: "목살 상품 관리" }).click();
  return panel(page).getByRole("menu", { name: "목살 상품 관리" });
}

async function saveAmount(page: Page, amount: string) {
  const input = panel(page).getByLabel("1개에 든 양");
  await expect(input).toBeFocused();
  await input.fill(amount);
  await input.press("Enter");
}

test.beforeEach(async ({ context }) => {
  await resetE2eDatabase();
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  // 계정 서버는 토큰 없는 확장 요청을 401로 돌려준다 (F3-10). 초기화 뒤에 연결한다
  await connectExtension(context);
});

async function newPage(context: BrowserContext, url: string) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto(url);
  await openPanel(page);
  return page;
}

test('1번: 목살 상품 화면에서 "지금 보는 상품으로 저장" + 500 g → 저장한 상품 줄, 서버에는 그 탭의 주소', async ({
  context,
}) => {
  const page = await newPage(context, PRODUCT_A);
  const menu = await openMenu(page);
  await expect(
    menu.getByRole("menuitem", { name: "지금 보는 상품으로 저장" }),
  ).toBeFocused();
  await menu.getByRole("menuitem", { name: "지금 보는 상품으로 저장" }).click();
  await expect(
    panel(page).getByText("지금 보는 쿠팡 상품을 목살에 저장합니다."),
  ).toBeVisible();
  await expect(
    panel(page).getByText(
      "상품 이름에 적힌 무게를 넣어 주세요. 예: 500 g 상품이면 500",
    ),
  ).toBeVisible();
  await saveAmount(page, "500");

  await expect(
    panel(page).getByText("목살에 지금 보는 상품을 저장했습니다."),
  ).toBeVisible();
  await expect(moksalLine(page)).toContainText(
    "저장한 상품 · 1개 500 g · 1개 채움",
  );
  expect(await moksalProduct()).toEqual({
    url: PRODUCT_A_SAVED,
    unitAmount: 500,
    fillQuantity: 1,
  });
});

test("2번: 상품 화면이 아니면 저장을 누를 수 없고 이유가 보인다. 서버가 주소를 거절하면 명세 문구", async ({
  context,
}) => {
  const page = await newPage(
    context,
    "https://www.coupang.com/np/search?q=%EB%AA%A9%EC%82%B4",
  );
  const menu = await openMenu(page);
  const save = menu.getByRole("menuitem", { name: /지금 보는 상품으로 저장/ });
  await expect(save).toHaveAttribute("aria-disabled", "true");
  await expect(save).toContainText("쿠팡 상품 화면에서 누를 수 있습니다.");
  // 흐린 항목은 Playwright가 누를 수 없다고 보아 눌림 이벤트를 직접 보낸다 (사람이 눌러도 아무 일이 없는지)
  await save.dispatchEvent("click");
  await expect(panel(page).getByLabel("1개에 든 양")).toHaveCount(0);

  // 상품 화면 모양이지만 서버가 받지 않는 주소 (상품 번호가 숫자가 아님)
  await page.goto("https://www.coupang.com/vp/products/not-a-number");
  await openPanel(page);
  await (await openMenu(page))
    .getByRole("menuitem", { name: "지금 보는 상품으로 저장" })
    .click();
  await saveAmount(page, "500");
  await expect(
    panel(page).getByText(
      "이 화면의 주소는 상품으로 저장할 수 없습니다. 쿠팡 상품 화면에서 다시 눌러 주세요.",
    ),
  ).toBeVisible();
  expect(await moksalProduct()).toBeNull();
});

test("3번: 다른 상품으로 바꾸면 바뀐 값, 같은 상품 화면에서는 바꾸기를 누를 수 없다. 지우면 검색으로 돌아간다", async ({
  context,
}) => {
  const page = await newPage(context, PRODUCT_A);
  await (await openMenu(page))
    .getByRole("menuitem", { name: "지금 보는 상품으로 저장" })
    .click();
  await saveAmount(page, "500");
  await expect(moksalLine(page)).toContainText(
    "저장한 상품 · 1개 500 g · 1개 채움",
  );

  // 같은 상품 화면(추적 값만 다름)에서는 바꾸기가 흐리다
  const same = (await openMenu(page)).getByRole("menuitem", {
    name: /지금 보는 상품으로 바꾸기/,
  });
  await expect(same).toHaveAttribute("aria-disabled", "true");
  await expect(same).toContainText("지금 보는 상품이 저장한 상품입니다.");
  await page.keyboard.press("Escape");
  await expect(panel(page).getByRole("menu")).toHaveCount(0);
  await expect(
    panel(page).getByRole("button", { name: "목살 상품 관리" }),
  ).toBeFocused();

  await page.goto(PRODUCT_B);
  await openPanel(page);
  await (await openMenu(page))
    .getByRole("menuitem", { name: "지금 보는 상품으로 바꾸기" })
    .click();
  const input = panel(page).getByLabel("1개에 든 양");
  await expect(input).toHaveValue("500"); // 바꾸기면 지금 값이 들어 있다
  await saveAmount(page, "300");
  await expect(moksalLine(page)).toContainText(
    "저장한 상품 · 1개 300 g · 2개 채움",
  );
  expect(await moksalProduct()).toEqual({
    url: PRODUCT_B,
    unitAmount: 300,
    fillQuantity: 2,
  });

  await (await openMenu(page))
    .getByRole("menuitem", { name: "저장한 상품 지우기" })
    .click();
  await expect(moksalLine(page)).toContainText("저장한 상품을 지울까요?");
  await moksalLine(page).getByRole("button", { name: "지우기" }).click();
  await expect(
    panel(page).getByText("목살의 저장한 상품을 지웠습니다."),
  ).toBeVisible();
  await expect(moksalLine(page)).toContainText("검색: 돼지 목살 구이용 500g");
  expect(await moksalProduct()).toBeNull();

  await panel(page)
    .getByRole("button", { name: /^목살 510 g, 검색 돼지 목살 구이용 500g/ })
    .click();
  await page.waitForURL((url) => url.pathname === "/np/search");
  expect(new URL(page.url()).searchParams.get("q")).toBe(
    "돼지 목살 구이용 500g",
  );
});

test("4번: 저장이 예상 못 한 오류로 실패하면 입력값이 남고 저장 실패 문구", async ({
  context,
}) => {
  await context.route(
    `${API_BASE_URL}/api/ingredients/*/coupang-product`,
    (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, reason: "unexpected" }),
      }),
  );
  const page = await newPage(context, PRODUCT_A);
  await (await openMenu(page))
    .getByRole("menuitem", { name: "지금 보는 상품으로 저장" })
    .click();
  await saveAmount(page, "500");
  await expect(
    panel(page).getByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요."),
  ).toBeVisible();
  await expect(panel(page).getByLabel("1개에 든 양")).toHaveValue("500");
});

test("5번: 1개에 든 양을 비우거나 0·음수·숫자가 아닌 값이면 문구가 보이고 저장되지 않는다", async ({
  context,
}) => {
  const page = await newPage(context, PRODUCT_A);
  await (await openMenu(page))
    .getByRole("menuitem", { name: "지금 보는 상품으로 저장" })
    .click();
  for (const [text, message] of [
    ["", "1개에 든 양을 넣어 주세요."],
    ["0", "1개에 든 양은 0보다 커야 합니다."],
    ["-3", "숫자로 넣어 주세요."],
    ["오백", "숫자로 넣어 주세요."],
  ] as const) {
    await saveAmount(page, text);
    await expect(panel(page).getByText(message)).toBeVisible();
    await expect(panel(page).getByLabel("1개에 든 양")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  }
  // 소수는 둘째 자리까지 받는다 (B2-23 6번)
  await saveAmount(page, "0.5");
  await expect(moksalLine(page)).toContainText("저장한 상품 · 1개 0.5 g");
  expect(await moksalProduct()).toMatchObject({ unitAmount: 0.5 });
});

test('20.13-2: 단위가 없는 재료(김치)는 1개에 든 양 칸 대신 안내 한 줄, 저장하면 "수량은 직접"', async ({
  context,
}) => {
  const page = await newPage(context, PRODUCT_A);
  await panel(page).getByRole("button", { name: "김치 상품 관리" }).click();
  await panel(page)
    .getByRole("menu", { name: "김치 상품 관리" })
    .getByRole("menuitem", { name: "지금 보는 상품으로 저장" })
    .click();
  await expect(
    panel(page).getByText(
      "이 품목은 수량을 채우지 않아 1개에 든 양을 넣지 않습니다.",
    ),
  ).toBeVisible();
  await expect(panel(page).getByLabel("1개에 든 양")).toHaveCount(0);
  await panel(page).getByRole("button", { name: "저장", exact: true }).click();
  await expect(
    panel(page).getByText("김치에 지금 보는 상품을 저장했습니다."),
  ).toBeVisible();
  await expect(
    panel(page).locator("li.item").filter({ hasText: "김치" }).first(),
  ).toContainText("저장한 상품 · 수량은 직접");
});
