import type { BrowserContext, Page } from "@playwright/test";
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { CART_BETWEEN_ITEMS_MS } from "../src/cart-timing.ts";
import { appFetch } from "./app-session.ts";
import { connectExtension } from "./connect-extension.ts";
import {
  type CartEntry,
  expect,
  FAKE_PRODUCT,
  PRODUCT_GONE_PATH,
  PRODUCT_WITHOUT_QUANTITY_PATH,
  test,
} from "./extension-test.ts";
import { openPanel, panel, week } from "./locators.ts";
import {
  checkAtHome,
  saveProduct,
  shoppingItem,
  shoppingItems,
} from "./shopping-api.ts";

/**
 * F2-41 "모두 담기" (design-v2 20.13-3). 쿠팡 상품 화면은 가짜 페이지다 (e2e/fixtures/coupang-product-page.html, fake-product.js):
 * 수량 칸·"장바구니 담기" 단추·묶음 옵션 표·담은 뒤 말풍선은 심바 PC에서 받은 쿠팡 HTML 구조(2026-11-30, 2026-12-01)를 따랐고,
 * 담기가 되면 가짜 장바구니(cart)에 쌓인다.
 * 진짜 쿠팡에서의 확인(10번)은 심바 PC 기록으로 한다. 자동 테스트는 진짜 쿠팡을 열지 않는다.
 */

const product = (id: number) => `https://www.coupang.com/vp/products/${id}`;
/** 한 번 도는 데 걸리는 시간: 품목마다 화면 읽기 + 수량 기다림 + 누르기 전 간격 + 확인 + 품목 사이 간격 */
const RUN_TIMEOUT = 60_000;

test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ context }) => {
  await resetE2eDatabase();
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  // 계정 서버는 토큰 없는 확장 요청을 401로 돌려준다 (F3-10). 초기화 뒤에 연결한다
  await connectExtension(context);
});

async function newPage(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("https://www.coupang.com/np/search?q=x");
  await openPanel(page);
  return page;
}

function cartAllButton(page: Page) {
  return panel(page).getByRole("button", { name: /^모두 담기 \(\d+\)$/ });
}

/** 모두 담기 → 누르기 전 확인 → 담기 시작 */
async function startCart(page: Page) {
  await cartAllButton(page).click();
  await panel(page).getByRole("button", { name: "담기 시작" }).click();
}

function result(page: Page) {
  return panel(page).locator("#cart-result-title");
}

/** 눌린 쿠팡 단추·링크 (말풍선의 "장바구니 바로가기"는 a, 닫기는 svg다. 묶음 옵션은 따로 본다) */
function pressed(page: Page) {
  return page.locator(
    'button[data-pressed="yes"], a[data-pressed="yes"], svg[data-pressed="yes"]',
  );
}

test("1·2·7·8번: 상품을 저장한 일반 품목 3개만 한 탭에서 차례로, 채운 수량대로 한 번씩 담기고, 결과 목록과 담음 표시가 보인다", async ({
  context,
  cart,
}) => {
  await saveProduct("목살", product(101), 500);
  await saveProduct("두부", product(102), 1);
  await saveProduct("현미밥", product(103), 1);
  // 상시 재고에 저장한 상품, 집에 있음으로 체크한 품목(상품 저장함)은 빠진다
  await saveProduct("단백질 파우더", product(555), 30);
  await saveProduct("계란", product(106), 15);
  await checkAtHome("계란");
  const quantities = await Promise.all(
    ["목살", "두부", "현미밥"].map(
      async (name) => (await shoppingItem(name)).coupangProduct?.fillQuantity,
    ),
  );

  const page = await newPage(context);
  await expect(cartAllButton(page)).toHaveText("모두 담기 (3)");
  // 영속 컨텍스트가 처음부터 여는 빈 탭이 하나 있다. 모두 담기는 탭을 더 열지 않는다
  const pagesBefore = context.pages().length;
  await cartAllButton(page).click();

  // 누르기 전 확인: 무엇이 몇 개로 담기는지, 빠지는 품목, 주의
  await expect(
    panel(page).getByRole("heading", {
      name: "장바구니에 3개 품목을 담을까요?",
    }),
  ).toBeVisible();
  await expect(
    panel(page).getByText(`목살 · ${quantities[0]}개`, { exact: true }),
  ).toBeVisible();
  await expect(
    panel(page).getByText(
      /^빠지는 품목: 재고 확인 \d+, 상품을 저장하지 않은 품목 \d+, 집에 있음 1\. 상품을 저장하지 않은 품목은 품목을 눌러 직접 담아 주세요\.$/,
    ),
  ).toBeVisible();
  await expect(
    panel(page).getByText(/바로 구매나 결제는 누르지 않습니다\.$/),
  ).toBeVisible();
  await panel(page).getByRole("button", { name: "담기 시작" }).click();

  await expect(result(page)).toHaveText("✓ 3개 담음", { timeout: RUN_TIMEOUT });
  // 채운 수량대로 한 번씩 (가짜 장바구니는 누른 순간의 수량 칸 값을 받는다)
  expect(cart.map(({ product, quantity }) => ({ product, quantity }))).toEqual([
    { product: "101", quantity: String(quantities[0]) },
    { product: "102", quantity: String(quantities[1]) },
    { product: "103", quantity: String(quantities[2]) },
  ]);
  // 8번: 품목 사이 간격 (담긴 때 사이 = 간격 + 다음 화면 + 누르기 전 간격), 한 탭만 썼다
  const gaps = cart
    .slice(1)
    .map((entry, i) => entry.at - (cart[i] as CartEntry).at);
  for (const gap of gaps)
    expect(gap).toBeGreaterThan(CART_BETWEEN_ITEMS_MS.min);
  expect(context.pages()).toHaveLength(pagesBefore);
  // 4번: 마지막 화면에서 눌린 단추는 "장바구니 담기" 하나 (바로 구매, 말풍선의 장바구니 바로가기·× 안 누름)
  await expect(page.getByText("상품이 장바구니에 담겼습니다.")).toBeVisible();
  await expect(pressed(page)).toHaveCount(1);
  await expect(pressed(page)).toHaveText("장바구니 담기");

  // 7번: 품목마다 담음·수량, 빠진 품목
  await expect(panel(page).locator(".cart-result-row")).toHaveText([
    `✓목살 · ${quantities[0]}개`,
    // 두부는 1모 상품이라 품목 단위 "모"로 (묶음 옵션 규칙 보강)
    `✓두부 · ${quantities[1]}모`,
    `✓현미밥 · ${quantities[2]}개`,
  ]);
  await expect(panel(page).locator(".cart-area .cart-note")).toHaveText(
    /^빠지는 품목: 재고 확인 \d+, 상품을 저장하지 않은 품목 \d+, 집에 있음 1\.$/,
  );
  // 목록 줄에 ✓ 담음
  await expect(
    panel(page).getByRole("button", { name: /^목살 .*, 담음, 쿠팡에서 열기$/ }),
  ).toBeVisible();

  // 5번: 닫은 뒤 같은 날 다시 누르면 담은 품목은 대상이 아니다
  await panel(page).getByRole("button", { name: "닫기" }).click();
  await expect(cartAllButton(page)).toHaveText("모두 담기 (0)");
  await expect(cartAllButton(page)).toBeDisabled();
  await expect(
    panel(page).getByText("오늘 담을 품목을 모두 담았습니다."),
  ).toBeVisible();
});

test("7번: 결과의 장바구니 보기는 지금 탭에서 쿠팡 장바구니를 연다", async ({
  context,
}) => {
  await saveProduct("목살", product(101), 500);
  const page = await newPage(context);
  await startCart(page);
  await expect(result(page)).toHaveText("✓ 1개 담음", { timeout: RUN_TIMEOUT });
  await panel(page).getByRole("button", { name: "장바구니 보기" }).click();
  await page.waitForURL("https://cart.coupang.com/cartView.pang");
  // 장바구니 화면으로 옮겨도 결과는 남는다
  await openPanel(page);
  await expect(result(page)).toHaveText("✓ 1개 담음");
});

for (const [name, productId, reason] of [
  [
    "다시 읽은 수량이 다름",
    FAKE_PRODUCT.revertsQuantity,
    "수량이 1개로 들어가지 않아 담지 않았습니다.",
  ],
  [
    "수량 칸 없음",
    Number(PRODUCT_WITHOUT_QUANTITY_PATH.split("/")[3]),
    "수량 칸을 찾지 못했습니다. 품절이거나 로그인이 필요할 수 있습니다.",
  ],
  [
    "담기 단추 없음",
    FAKE_PRODUCT.noCartButton,
    "장바구니 담기 단추를 찾지 못해 담지 않았습니다. 품절이거나 로그인이 필요할 수 있습니다.",
  ],
  [
    "담기 단추가 둘",
    FAKE_PRODUCT.twoCartButtons,
    "장바구니 담기 단추를 찾지 못해 담지 않았습니다. 품절이거나 로그인이 필요할 수 있습니다.",
  ],
] as const) {
  test(`2·3번: ${name} → 담기를 누르지 않고 그 품목에서 멈춘다. 다음 품목은 열지 않는다`, async ({
    context,
    cart,
  }) => {
    await saveProduct("목살", product(productId), 500);
    await saveProduct("두부", product(102), 1);
    const page = await newPage(context);
    await startCart(page);
    await expect(result(page)).toHaveText("0개 담음 · 1개 실패 · 1개 남음", {
      timeout: RUN_TIMEOUT,
    });
    await expect(panel(page).locator(".cart-result-row")).toHaveText([
      `!목살 ${reason}`,
      "–두부 실패에서 멈춤",
    ]);
    expect(new URL(page.url()).pathname).toBe(`/vp/products/${productId}`);
    await expect(pressed(page)).toHaveCount(0);
    expect(cart).toEqual([]);
    // 남은 품목 담기: 다시 확인을 거친다 (목살은 담지 않았으니 다시 대상)
    await panel(page).getByRole("button", { name: "남은 품목 담기" }).click();
    await expect(
      panel(page).getByRole("heading", {
        name: "장바구니에 2개 품목을 담을까요?",
      }),
    ).toBeVisible();
  });
}

test("3번: 상품 화면이 열리지 않음 (쿠팡이 첫 화면으로 넘김)", async ({
  context,
  cart,
}) => {
  await saveProduct("목살", `https://www.coupang.com${PRODUCT_GONE_PATH}`, 500);
  await saveProduct("두부", product(102), 1);
  const page = await newPage(context);
  await startCart(page);
  await expect(panel(page).locator(".cart-result-row")).toHaveText(
    [
      "!목살 상품 화면이 열리지 않았습니다. 상품이 내려갔을 수 있습니다.",
      "–두부 실패에서 멈춤",
    ],
    { timeout: RUN_TIMEOUT },
  );
  expect(new URL(page.url()).pathname).toBe("/");
  expect(cart).toEqual([]);
});

test("3번: 로그인 화면으로 바뀜 → 그 품목에서 멈추고, 쿠팡으로 돌아오면 결과가 보인다", async ({
  context,
  cart,
}) => {
  await saveProduct("목살", product(FAKE_PRODUCT.login), 500);
  await saveProduct("두부", product(102), 1);
  const page = await newPage(context);
  await startCart(page);
  await page.waitForURL("https://login.coupang.com/login/login.pang");
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  await expect(panel(page).locator(".cart-result-row")).toHaveText([
    "!목살 상품 화면이 열리지 않았습니다. 상품이 내려갔을 수 있습니다.",
    "–두부 실패에서 멈춤",
  ]);
  expect(cart).toEqual([]);
});

test("4번: 옵션을 골라야 하는 상품 → 옵션을 고르지 않고 멈춘다. 확인 필요로 남아 다음 모두 담기에서 빠진다", async ({
  context,
  cart,
}) => {
  await saveProduct("목살", product(FAKE_PRODUCT.needsOption), 500);
  await saveProduct("두부", product(102), 1);
  const page = await newPage(context);
  await startCart(page);
  await expect(panel(page).locator(".cart-result-row")).toHaveText(
    [
      "!목살 장바구니 담기를 눌렀지만 담겼는지 확인하지 못했습니다. 장바구니에서 확인해 주세요.",
      "–두부 실패에서 멈춤",
    ],
    { timeout: RUN_TIMEOUT },
  );
  await expect(page.getByText("옵션을 선택해 주세요.")).toBeVisible();
  // 누른 것은 담기 단추 하나 (옵션·바로 구매는 누르지 않음)
  await expect(pressed(page)).toHaveText(["장바구니 담기"]);
  expect(cart).toEqual([]);
  await expect(
    panel(page).getByRole("button", {
      name: /^목살 .*, 확인 필요, 열어봄, 쿠팡에서 열기$|^목살 .*, 확인 필요, 쿠팡에서 열기$/,
    }),
  ).toBeVisible();
  await panel(page).getByRole("button", { name: "닫기" }).click();
  await expect(cartAllButton(page)).toHaveText("모두 담기 (1)");
});

test("3번: 담기를 눌렀는데 담겼다는 표시가 없음 → 확인 필요로 멈춘다", async ({
  context,
}) => {
  await saveProduct("목살", product(FAKE_PRODUCT.noConfirmation), 500);
  const page = await newPage(context);
  await startCart(page);
  await expect(result(page)).toHaveText("0개 담음 · 1개 실패", {
    timeout: RUN_TIMEOUT,
  });
  await expect(pressed(page)).toHaveText(["장바구니 담기"]);
});

test("5·6번: 도는 중에는 모두 담기 단추가 없고(두 번째 시작 없음), 담기 전에 멈추기를 누르면 누르지 않고 멈춘다", async ({
  context,
  cart,
}) => {
  await saveProduct("목살", product(FAKE_PRODUCT.slowQuantity), 500);
  await saveProduct("두부", product(102), 1);
  const page = await newPage(context);
  await startCart(page);
  await page.waitForURL(product(FAKE_PRODUCT.slowQuantity));
  await openPanel(page);
  await expect(panel(page).getByText("담는 중 1 / 2")).toBeVisible();
  await expect(cartAllButton(page)).toHaveCount(0);
  // 진행 중에는 품목 줄·주 넘기기를 누를 수 없다
  await expect(
    panel(page).getByRole("button", { name: "이전 주" }),
  ).toBeDisabled();

  // 다른 탭에서도 도는 중으로 보이고 단추가 없다
  const other = await newPage(context);
  await expect(panel(other).getByText("담는 중 1 / 2")).toBeVisible();
  await expect(cartAllButton(other)).toHaveCount(0);
  await other.close();

  await page.bringToFront();
  await panel(page).getByRole("button", { name: "멈추기" }).click();
  await expect(panel(page).locator(".cart-result-row")).toHaveText(
    ["–목살 멈춤", "–두부 멈춤"],
    { timeout: RUN_TIMEOUT },
  );
  await page.waitForTimeout(1_000);
  await expect(pressed(page)).toHaveCount(0);
  expect(cart).toEqual([]);
  expect(new URL(page.url()).pathname).toBe(
    `/vp/products/${FAKE_PRODUCT.slowQuantity}`,
  );
});

test("6번: 담은 뒤 간격 중에 멈추기 → 그 품목까지 담음, 다음 품목은 열지 않는다", async ({
  context,
  cart,
}) => {
  await saveProduct("목살", product(101), 500);
  await saveProduct("두부", product(102), 1);
  const page = await newPage(context);
  await startCart(page);
  await expect.poll(() => cart.length, { timeout: RUN_TIMEOUT }).toBe(1);
  await panel(page).getByRole("button", { name: "멈추기" }).click();
  await expect(panel(page).locator(".cart-result-row")).toHaveText([
    "✓목살 · 1개",
    "–두부 멈춤",
  ]);
  await page.waitForTimeout(CART_BETWEEN_ITEMS_MS.max + 1_000);
  expect(new URL(page.url()).pathname).toBe("/vp/products/101");
  expect(cart).toHaveLength(1);
});

test("6번: 처리 중에 쿠팡 탭을 닫으면 멈춘다 (다음 품목을 열지 않음)", async ({
  context,
  cart,
}) => {
  await saveProduct("목살", product(FAKE_PRODUCT.slowQuantity), 500);
  await saveProduct("두부", product(102), 1);
  const page = await newPage(context);
  await startCart(page);
  await page.waitForURL(product(FAKE_PRODUCT.slowQuantity));
  await page.close();
  const next = await newPage(context);
  await expect(panel(next).locator(".cart-result-row")).toHaveText([
    "–목살 탭을 떠나 멈춤",
    "–두부 탭을 떠나 멈춤",
  ]);
  await next.waitForTimeout(5_000);
  expect(cart).toEqual([]);
  // 닫은 탭 대신 새 탭으로 다음 품목을 열지 않았다
  expect(
    context.pages().filter((p) => p.url().includes("/vp/products/")),
  ).toEqual([]);
});

test("7번(20.13-3 확인 6번): 품목이 6개를 넘으면 확인·결과 상자의 목록은 6줄 높이에서 상자 안으로 스크롤하고, 결과는 처음부터 실패 줄이 보인다", async ({
  context,
}) => {
  // 서버 순서대로 일반 품목 7개에 상품을 저장한다. 마지막만 담기 단추가 없는 상품 (6개 담고 7번째에서 실패)
  const names = (await shoppingItems())
    .filter((item) => item.kind === "quantity" && !item.haveAtHome)
    .slice(0, 7)
    .map((item) => item.name);
  expect(names).toHaveLength(7);
  for (const [i, name] of names.entries()) {
    await saveProduct(
      name,
      product(i === 6 ? FAKE_PRODUCT.noCartButton : 201 + i),
      1,
    );
  }

  const page = await newPage(context);
  await cartAllButton(page).click();
  const confirmList = panel(page).getByRole("list", { name: "담을 품목" });
  await expect(confirmList.getByRole("listitem")).toHaveCount(7);
  expect(
    await confirmList.evaluate((el) => [
      el.clientHeight,
      el.scrollHeight > el.clientHeight,
    ]),
  ).toEqual([128, true]);
  // 첫 줄·단추는 상자 밖으로 밀리지 않는다
  await expect(
    panel(page).getByRole("button", { name: "담기 시작" }),
  ).toBeVisible();
  await panel(page).getByRole("button", { name: "담기 시작" }).click();

  await expect(result(page)).toHaveText("6개 담음 · 1개 실패", {
    timeout: 120_000,
  });
  const resultList = panel(page).getByRole("list", { name: "담기 결과" });
  expect(
    await resultList.evaluate((el) => [
      el.clientHeight,
      el.scrollHeight > el.clientHeight,
    ]),
  ).toEqual([128, true]);
  // 실패 줄이 목록 안 보이는 자리에 있다
  const failedRow = resultList.locator(".cart-result-failed");
  const [listBox, rowBox] = await Promise.all([
    resultList.boundingBox(),
    failedRow.boundingBox(),
  ]);
  expect(rowBox?.y).toBeGreaterThanOrEqual(listBox?.y ?? Infinity);
  expect((rowBox?.y ?? 0) + (rowBox?.height ?? 0)).toBeLessThanOrEqual(
    (listBox?.y ?? 0) + (listBox?.height ?? 0) + 1,
  );
  await expect(
    panel(page).getByRole("button", { name: "장바구니 보기" }),
  ).toBeVisible();
  await expect(panel(page).locator(".cart-area .cart-note")).toBeVisible();
});

for (const [name, productId] of [
  ["숨어 있다가 보이게만 바뀜", FAKE_PRODUCT.popupUnhidden],
  ["문구가 여러 요소·줄바꿈으로 나뉨", FAKE_PRODUCT.popupSplitText],
  ["늦게 투명하게 생겼다가 서서히 보임", FAKE_PRODUCT.popupFadeIn],
  [
    "할인 말풍선 '담기 완료' + '장바구니 가기', 1초 뒤 닫힘",
    FAKE_PRODUCT.popupDiscount,
  ],
  [
    "문구 없이 '장바구니 가기' 단추만, 0.4초 뒤 닫힘",
    FAKE_PRODUCT.popupGoButtonOnly,
  ],
] as const) {
  test(`2번(담겼는지 확인): 말풍선이 ${name} → 담음으로 센다. 말풍선 단추는 누르지 않는다`, async ({
    context,
    cart,
  }) => {
    await saveProduct("목살", product(productId), 500);
    const page = await newPage(context);
    await startCart(page);
    await expect(result(page)).toHaveText("✓ 1개 담음", {
      timeout: RUN_TIMEOUT,
    });
    expect(cart).toHaveLength(1);
    await expect(pressed(page)).toHaveText(["장바구니 담기"]);
  });
}

test("묶음 옵션: 필요한 수량과 딱 맞는 'n개'를 고르고 수량 칸 1로 담는다. 중량 탭은 건드리지 않는다", async ({
  context,
  cart,
}) => {
  await saveProduct("두부", product(FAKE_PRODUCT.bundle), 1);
  const quantity = (await shoppingItem("두부")).coupangProduct?.fillQuantity;
  expect(quantity).toBe(2);
  const page = await newPage(context);
  await startCart(page);
  await expect(result(page)).toHaveText("✓ 1개 담음", { timeout: RUN_TIMEOUT });
  expect(
    cart.map(({ quantity, option, weight }) => ({ quantity, option, weight })),
  ).toEqual([{ quantity: "1", option: "2개", weight: "1kg" }]);
  // 결과 목록은 실제 담은 모양 (20.13-3 "묶음 옵션")
  await expect(panel(page).locator(".cart-result-row")).toHaveText([
    "✓두부 · 2개 묶음 1개",
  ]);
  await expect(
    page.locator(
      '.option-table-list__option[data-pressed="yes"] .option-table-list__option-name',
    ),
  ).toHaveText(["2개"]);
  await expect(pressed(page)).toHaveText(["장바구니 담기"]);
});

test("묶음 옵션: 딱 맞는 'n개'가 없으면 지금처럼 1개 옵션에 수량 n (옵션을 누르지 않는다)", async ({
  context,
  cart,
}) => {
  // 목살 510 g, 1개 100 g → 5개 (90% 규칙). 5개 묶음은 없다
  await saveProduct("목살", product(FAKE_PRODUCT.bundle), 100);
  expect((await shoppingItem("목살")).coupangProduct?.fillQuantity).toBe(5);
  const page = await newPage(context);
  await startCart(page);
  await expect(result(page)).toHaveText("✓ 1개 담음", { timeout: RUN_TIMEOUT });
  expect(
    cart.map(({ quantity, option, weight }) => ({ quantity, option, weight })),
  ).toEqual([{ quantity: "5", option: "1개", weight: "1kg" }]);
  await expect(panel(page).locator(".cart-result-row")).toHaveText([
    "✓목살 · 5개",
  ]);
  await expect(
    page.locator('.option-table-list__option[data-pressed="yes"]'),
  ).toHaveCount(0);
});

test("묶음 옵션: 눌렀는데 골라지지 않으면 담기를 누르지 않고 멈춘다", async ({
  context,
  cart,
}) => {
  await saveProduct("두부", product(FAKE_PRODUCT.bundleNotSelectable), 1);
  const page = await newPage(context);
  await startCart(page);
  await expect(panel(page).locator(".cart-result-row")).toHaveText(
    [
      "!두부 2개 묶음 옵션을 고르지 못해 담지 않았습니다. 옵션과 수량을 직접 골라 담아 주세요.",
    ],
    { timeout: RUN_TIMEOUT },
  );
  await expect(pressed(page)).toHaveCount(0);
  expect(cart).toEqual([]);
});

test("묶음 옵션: 실제 쿠팡 수량 단추 그대로인 상품 (값이 1이면 '수량더하기'(실제로는 빼기) disabled, 옵션을 고르면 값이 1로) → 8개 = 4개 × 2가 담긴다 (decisions 383행 ③)", async ({
  context,
  cart,
}) => {
  // 목살 510 g, 1개 58 g → 8개 (90% 규칙). 1·2·3·4·6개 중 8을 나누어떨어지게 하는 가장 큰 묶음은 4개 → 4개 × 2 (등심과 같은 모양)
  await saveProduct("목살", product(FAKE_PRODUCT.bundleResetsQuantity), 58);
  expect((await shoppingItem("목살")).coupangProduct?.fillQuantity).toBe(8);
  const page = await newPage(context);
  // 시작 모양이 받은 HTML과 같은지: 값 1, 글자 "수량더하기" 단추 disabled
  await page.goto(product(FAKE_PRODUCT.bundleResetsQuantity));
  await expect(page.locator('input[maxlength="6"]')).toHaveValue("1");
  await expect(page.getByRole("button", { name: "수량더하기" })).toBeDisabled();
  await page.goto("https://www.coupang.com/np/search?q=x");
  await openPanel(page);
  await startCart(page);
  await expect(result(page)).toHaveText("✓ 1개 담음", { timeout: RUN_TIMEOUT });
  expect(
    cart.map(({ quantity, option, weight }) => ({ quantity, option, weight })),
  ).toEqual([{ quantity: "2", option: "4개", weight: "1kg" }]);
  await expect(panel(page).locator(".cart-result-row")).toHaveText([
    "✓목살 · 4개 묶음 2개",
  ]);
  // 수량 단추는 누르지 않았다 (칸에 직접 넣었다)
  await expect(pressed(page)).toHaveText(["장바구니 담기"]);
});

test("묶음 옵션: 묶음을 고른 뒤 쿠팡이 넣은 값을 1로 되돌리면 다시 읽기에서 담지 않고 멈춘다", async ({
  context,
  cart,
}) => {
  // 목살 510 g, 1개 58 g → 8개 → 4개 × 2. 4개를 고른 뒤 칸에 2를 넣으면 0.1초 뒤 1로 되돌아간다
  await saveProduct("목살", product(FAKE_PRODUCT.bundleRevertsQuantity), 58);
  expect((await shoppingItem("목살")).coupangProduct?.fillQuantity).toBe(8);
  const page = await newPage(context);
  await startCart(page);
  await expect(panel(page).locator(".cart-result-row")).toHaveText(
    ["!목살 수량이 8개로 들어가지 않아 담지 않았습니다."],
    { timeout: RUN_TIMEOUT },
  );
  await expect(
    page
      .locator(".option-table-list__option--selected")
      .filter({ hasText: /^4개/ }),
  ).toHaveCount(1);
  await expect(page.locator('input[maxlength="6"]')).toHaveValue("1");
  await expect(pressed(page)).toHaveCount(0);
  expect(cart).toEqual([]);
});

for (const [name, productId] of [
  ["처리기가 라디오 칸에만 있음", FAKE_PRODUCT.bundleRadioOnly],
  ["pointerdown에만 반응", FAKE_PRODUCT.bundlePointerDown],
  ["고르면 노드를 갈아 끼움", FAKE_PRODUCT.bundleReplacesNodes],
  ["고른 표시가 1.5초 뒤", FAKE_PRODUCT.bundleSlow],
  ["고르면 옵션 주소로 화면을 새로 읽음", FAKE_PRODUCT.bundleNavigates],
  ["옵션 표가 1.5초 늦게 그려짐", FAKE_PRODUCT.bundleLate],
] as const) {
  test(`묶음 옵션 고르기 (심바 PC 원인 점검): ${name} → 2개 묶음을 골라 수량 1로 담는다`, async ({
    context,
    cart,
  }) => {
    await saveProduct("두부", product(productId), 1);
    expect((await shoppingItem("두부")).coupangProduct?.fillQuantity).toBe(2);
    const page = await newPage(context);
    await startCart(page);
    await expect(result(page)).toHaveText("✓ 1개 담음", {
      timeout: RUN_TIMEOUT,
    });
    expect(
      cart.map(({ quantity, option, weight }) => ({
        quantity,
        option,
        weight,
      })),
    ).toEqual([{ quantity: "1", option: "2개", weight: "1kg" }]);
    await expect(panel(page).locator(".cart-result-row")).toHaveText([
      "✓두부 · 2개 묶음 1개",
    ]);
  });
}

test("묶음 옵션 (규칙 보강): n을 나누어떨어지게 하는 가장 큰 묶음 k를 골라 수량 n/k, 이름은 품목 단위", async ({
  context,
  cart,
}) => {
  // 상품 1개에 품목 1단위가 든 품목 중 채울 수량이 4 이상 짝수인 것 (단위가 모면 "1모·2모", 개면 "1개·2개" 묶음 화면)
  const candidates = (await shoppingItems()).filter(
    (item) =>
      item.kind === "quantity" &&
      (item.unit === "모" || item.unit === "개") &&
      !item.haveAtHome,
  );
  let chosen: { name: string; unit: "모" | "개"; quantity: number } | null =
    null;
  for (const item of candidates) {
    if (item.kind !== "quantity" || (item.unit !== "모" && item.unit !== "개"))
      continue;
    await saveProduct(
      item.name,
      product(
        item.unit === "모" ? FAKE_PRODUCT.bundleMo : FAKE_PRODUCT.bundleOneTwo,
      ),
      1,
    );
    const quantity = (await shoppingItem(item.name)).coupangProduct
      ?.fillQuantity;
    if (
      quantity !== undefined &&
      quantity !== null &&
      quantity >= 4 &&
      quantity % 2 === 0
    ) {
      chosen = { name: item.name, unit: item.unit, quantity };
      break;
    }
    await appFetch(`/api/ingredients/${item.ingredientId}/coupang-product`, {
      method: "DELETE",
    });
  }
  expect(chosen, "채울 수량이 4 이상 짝수인 모·개 품목").not.toBeNull();
  if (chosen === null) return;

  const page = await newPage(context);
  await cartAllButton(page).click();
  // 확인 상자는 필요한 수량을 품목 단위로
  await expect(
    panel(page).getByText(`${chosen.name} · ${chosen.quantity}${chosen.unit}`, {
      exact: true,
    }),
  ).toBeVisible();
  await panel(page).getByRole("button", { name: "담기 시작" }).click();
  await expect(result(page)).toHaveText("✓ 1개 담음", { timeout: RUN_TIMEOUT });
  expect(cart.map(({ quantity, option }) => ({ quantity, option }))).toEqual([
    { quantity: String(chosen.quantity / 2), option: `2${chosen.unit}` },
  ]);
  await expect(panel(page).locator(".cart-result-row")).toHaveText([
    `✓${chosen.name} · 2${chosen.unit} 묶음 ${chosen.quantity / 2}개`,
  ]);
});
