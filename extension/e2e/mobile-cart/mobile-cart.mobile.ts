import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import type {
  MobileCartItem,
  MobileCartOutcome,
} from "../../src/mobile-cart/mobile-cart-step.ts";
import { MODULE_BUNDLE } from "./build-module.ts";

/**
 * 모바일 쿠팡 담기 모듈 e2e (decisions 391행 ①: 화면과 상관없는 부분만).
 * F3-40 8·9·10번, F3-43 5번, F3-44 3~8·11번을 가짜 페이지에서 **두 폭**(아이폰 Duo 접은 466×678, 편 951×669)으로 본다.
 * 모듈은 확장 런타임 없이 한 파일로 묶어 넣는다(앱 웹뷰 주입과 같은 모양). 멈추기 묻기(begin…)는 여기서 늘 "누름"으로 답한다.
 * 실제 쿠팡은 열지 않는다 — 모든 www.coupang.com 요청을 가짜 페이지로 돌려준다.
 */

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

type CartEntry = {
  product: string;
  quantity: string;
  tab: string;
  option: string;
};
type Marks = Record<
  | "tabPresses"
  | "optionPresses"
  | "bannerCloses"
  | "goApp"
  | "appOpen"
  | "buyNow"
  | "qty"
  | "restock",
  number
>;

declare global {
  interface Window {
    jipbapMobileCart: typeof import("./page-entry.ts");
    __cart: CartEntry[];
    __marks: Marks;
    __run: Promise<MobileCartOutcome> | undefined;
  }
}

const WIDTHS = [
  {
    name: "접은 화면 466 (모바일 배치, ② 칸·아래 고정 막대)",
    width: 466,
    height: 678,
  },
  {
    name: "편 화면 951 (PC 배치, ① 칸·고정 아닌 막대)",
    width: 951,
    height: 669,
  },
] as const;

/** g 품목 (등심) */
const loin = (
  count: number,
  unitAmount: number | null = 200,
): MobileCartItem => ({
  count,
  cartUnit: "개",
  itemUnit: unitAmount === null ? null : "g",
  unitAmount,
  savedName: null,
});

async function openProduct(page: Page, path: string): Promise<void> {
  await page.route("https://www.coupang.com/**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/__jipbap-mobile-e2e/mobile-product.js") {
      return route.fulfill({
        contentType: "text/javascript",
        body: fixture("mobile-product.js"),
      });
    }
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: fixture("mobile-product.html"),
    });
  });
  await page.goto(`https://www.coupang.com${path}`);
  // 웹뷰 주입 스크립트처럼 묶은 한 파일을 넣는다
  await page.addScriptTag({ content: readFileSync(MODULE_BUNDLE, "utf8") });
}

/** 한 품목을 시작만 한다 (도중에 폭을 바꾸는 시험용) */
async function startStep(page: Page, item: MobileCartItem): Promise<void> {
  await page.evaluate((item) => {
    window.__run = window.jipbapMobileCart.runMobileCartStep(item, {
      doc: document,
      href: () => location.href,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      random: () => 0,
      beginSizeTab: async () => true,
      beginBundle: async () => true,
      beginClick: async () => true,
    });
  }, item);
}

async function runStep(
  page: Page,
  item: MobileCartItem,
): Promise<MobileCartOutcome> {
  await startStep(page, item);
  return page.evaluate(async () => {
    const run = window.__run;
    if (run === undefined) throw new Error("시작하지 않음");
    return run;
  });
}

const cartOf = (page: Page) => page.evaluate(() => window.__cart);
const marksOf = (page: Page) => page.evaluate(() => window.__marks);
const inputValues = (page: Page) =>
  page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLInputElement>(".product-quantity input"),
    ).map((input) => ({
      set: input.parentElement?.dataset.set ?? "",
      value: input.value,
      shown: input.offsetParent !== null,
    })),
  );

/** 누르면 안 되는 쿠팡 부품이 하나도 눌리지 않았다 */
async function expectNothingElsePressed(page: Page): Promise<void> {
  const marks = await marksOf(page);
  expect(marks.goApp).toBe(0);
  expect(marks.appOpen).toBe(0);
  expect(marks.buyNow).toBe(0);
  expect(marks.qty).toBe(0);
  expect(marks.restock).toBe(0);
}

for (const viewport of WIDTHS) {
  test.describe(viewport.name, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
    });

    test("F3-40 10번: 보이는 칸에만 넣고 장바구니 담기를 한 번 누른다 (숨은 칸은 그대로)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7006");
      const before = await inputValues(page);
      expect(before.filter((input) => input.shown)).toHaveLength(1);
      expect(before.find((input) => input.shown)?.set).toBe(
        viewport.width <= 600 ? "narrow" : "wide",
      );
      const footer = await page.evaluate(
        () =>
          getComputedStyle(
            document.querySelector(".prod-buy-footer") as Element,
          ).position,
      );
      expect(footer).toBe(viewport.width < 768 ? "fixed" : "relative");

      const outcome = await runStep(page, loin(3, null));
      expect(outcome).toEqual({
        kind: "done",
        openedName: "가짜 상품 7006",
        parts: [{ size: null, count: 3, bundle: null, result: "added" }],
        sizeNotChosen: false,
        notTried: [],
      });
      expect(await cartOf(page)).toEqual([
        { product: "7006", quantity: "3", tab: "", option: "" },
      ]);
      const after = await inputValues(page);
      expect(after.find((input) => !input.shown)?.value).toBe("1");
      await expectNothingElsePressed(page);
    });

    test("F3-40 10번: 담는 도중 폭이 바뀌어 보이는 칸 값이 다르면 담지 않는다 (확인 필요)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7006");
      await startStep(page, loin(3, null));
      await expect
        .poll(async () =>
          (await inputValues(page)).some(
            (input) => input.shown && input.value === "3",
          ),
        )
        .toBe(true);
      await page.setViewportSize(
        viewport.width <= 600
          ? { width: 951, height: 669 }
          : { width: 466, height: 678 },
      );
      const outcome = await page.evaluate(async () => window.__run);
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ result: "quantity_mismatch" }],
      });
      expect(await cartOf(page)).toEqual([]);
    });

    test("F3-40 1번: 품목 하나 누르기는 보이는 칸만 채우고 탭·옵션·덮개·담기를 누르지 않는다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7001?banner=open");
      const result = await page.evaluate(() =>
        window.jipbapMobileCart.fillVisibleQuantity(document, 4, {
          timeoutMs: 5_000,
          settleMs: 300,
          wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        }),
      );
      expect(result).toBe("filled");
      expect((await inputValues(page)).find((i) => i.shown)?.value).toBe("4");
      expect((await inputValues(page)).find((i) => !i.shown)?.value).toBe("1");
      const marks = await marksOf(page);
      expect(marks).toMatchObject({
        tabPresses: 0,
        optionPresses: 0,
        bannerCloses: 0,
      });
      expect(await cartOf(page)).toEqual([]);
      await expectNothingElsePressed(page);
    });

    test("F3-40 9번: 처음 값 1·'수량더하기' 막힘이어도 묶음을 고른 뒤(값이 1로 돌아감) 담는다 — 8개 = 6개 묶음 × 1 + 2개 묶음 × 1 (섞어 담기, 2026-12-11)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7003");
      const outcome = await runStep(page, loin(8, null));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [
          {
            size: null,
            count: 6,
            bundle: { size: 6, unit: "개" },
            result: "added",
          },
          {
            size: null,
            count: 2,
            bundle: { size: 2, unit: "개" },
            result: "added",
          },
        ],
      });
      expect(await cartOf(page)).toEqual([
        { product: "7003", quantity: "1", tab: "200g", option: "6개" },
        { product: "7003", quantity: "1", tab: "200g", option: "2개" },
      ]);
    });

    test("F3-40 9번: 쿠팡이 넣은 값을 되돌리면 다시 읽기에서 멈춘다 (수량을 맞추지 못함)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7006?revert=1");
      const outcome = await runStep(page, loin(3, null));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ result: "quantity_mismatch" }],
      });
      expect(await cartOf(page)).toEqual([]);
    });

    test("F3-43 5번·계산 예 카: 두부 6을 '3모' × 2로 담는다 (크기 탭으로 다루지 않음)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7010");
      const outcome = await runStep(page, {
        count: 6,
        cartUnit: "모",
        itemUnit: "모",
        unitAmount: 1,
        savedName: null,
      });
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [
          { size: null, bundle: { size: 3, unit: "모" }, result: "added" },
        ],
        sizeNotChosen: false,
      });
      expect(await cartOf(page)).toEqual([
        { product: "7010", quantity: "2", tab: "", option: "3모" },
      ]);
    });

    test("묶음 섞어 담기 (2026-12-11, 15/15 두부): 1개·4개 묶음에서 5모 → 4개 묶음 × 1 + 1개 × 1, 두 번 담는다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7015");
      const outcome = await runStep(page, {
        count: 5,
        cartUnit: "모",
        itemUnit: "모",
        unitAmount: 1,
        savedName: null,
      });
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [
          {
            size: null,
            count: 4,
            bundle: { size: 4, unit: "개" },
            result: "added",
          },
          { size: null, count: 1, bundle: null, result: "added" },
        ],
        sizeNotChosen: false,
        notTried: [],
      });
      expect(await cartOf(page)).toEqual([
        { product: "7015", quantity: "1", tab: "", option: "4개" },
        { product: "7015", quantity: "1", tab: "", option: "1개" },
      ]);
      await expectNothingElsePressed(page);
    });

    test("묶음 섞어 담기: 1단위 묶음이 없으면(2개·4개) 섞지 않고 지금처럼 나누어떨어지는 묶음 하나 — 6모 → 2개 × 3", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7016");
      const outcome = await runStep(page, {
        count: 6,
        cartUnit: "모",
        itemUnit: "모",
        unitAmount: 1,
        savedName: null,
      });
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [
          {
            size: null,
            count: 6,
            bundle: { size: 2, unit: "개" },
            result: "added",
          },
        ],
      });
      expect(await cartOf(page)).toEqual([
        { product: "7016", quantity: "3", tab: "", option: "2개" },
      ]);
    });

    const SIZE_EXAMPLES = [
      {
        name: "가: 등심 200 g × 5 → 1kg × 1",
        path: "/vp/products/7001",
        item: loin(5),
        cart: [{ tab: "1kg", quantity: "1", option: "1개" }],
      },
      {
        name: "나: 등심 200 g × 6 → 1kg × 1 + 200g × 1",
        path: "/vp/products/7001",
        item: loin(6),
        cart: [
          { tab: "1kg", quantity: "1", option: "1개" },
          { tab: "200g", quantity: "1", option: "1개" },
        ],
      },
      {
        name: "라: 등심 200 g × 7 → 500g × 2 + 200g × 2 (그 크기 안의 묶음 '2개' × 1)",
        path: "/vp/products/7002",
        item: loin(7),
        cart: [
          { tab: "500g", quantity: "1", option: "2개" },
          { tab: "200g", quantity: "1", option: "2개" },
        ],
      },
      {
        name: "마 (C-21로 3): 200g × 3 → 탭을 누르지 않고 '3개' × 1",
        path: "/vp/products/7001",
        item: loin(3),
        cart: [{ tab: "200g", quantity: "1", option: "3개" }],
      },
      {
        name: "아: 간장 500 ml × 2 → 1L × 1",
        path: "/vp/products/7004",
        item: {
          count: 2,
          cartUnit: "개",
          itemUnit: "ml",
          unitAmount: 500,
          savedName: null,
        },
        cart: [{ tab: "1L", quantity: "1", option: "" }],
      },
      {
        name: "자: 계란 15구 × 2 → 30구 × 1",
        path: "/vp/products/7005",
        item: {
          count: 2,
          cartUnit: "개",
          itemUnit: "개",
          unitAmount: 15,
          savedName: null,
        },
        cart: [{ tab: "30구", quantity: "1", option: "" }],
      },
      {
        name: "차: 계란 15구 × 3 → 30구 × 1 + 15구 × 1",
        path: "/vp/products/7005",
        item: {
          count: 3,
          cartUnit: "개",
          itemUnit: "개",
          unitAmount: 15,
          savedName: null,
        },
        cart: [
          { tab: "30구", quantity: "1", option: "" },
          { tab: "15구", quantity: "1", option: "" },
        ],
      },
    ] as const;

    for (const example of SIZE_EXAMPLES) {
      test(`F3-44 3·4번 계산 예 ${example.name}`, async ({ page }) => {
        await openProduct(page, example.path);
        const outcome = await runStep(page, example.item);
        expect(outcome.kind).toBe("done");
        if (outcome.kind !== "done") return;
        expect(outcome.sizeNotChosen).toBe(false);
        expect(outcome.notTried).toEqual([]);
        expect(outcome.parts.map((part) => part.result)).toEqual(
          example.cart.map(() => "added"),
        );
        const product = example.path.split("/").at(-1) ?? "";
        expect(await cartOf(page)).toEqual(
          example.cart.map((entry) => ({ product, ...entry })),
        );
        await expectNothingElsePressed(page);
      });
    }

    test("F3-44 6번·계산 예 타: 1개의 양(190)과 같은 탭이 없으면 열린 화면 그대로 담고 '크기를 고르지 못함'", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7003");
      const outcome = await runStep(page, loin(5, 190));
      // 열린 화면(200g)의 묶음은 섞어 담는다: 5 = 4개 묶음 × 1 + 1개 × 1 (2026-12-11)
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [
          { size: null, count: 4, result: "added" },
          { size: null, count: 1, result: "added" },
        ],
        sizeNotChosen: true,
      });
      expect((await marksOf(page)).tabPresses).toBe(0);
      expect(await cartOf(page)).toEqual([
        { product: "7003", quantity: "1", tab: "200g", option: "4개" },
        { product: "7003", quantity: "1", tab: "200g", option: "1개" },
      ]);
    });

    /** 계란 (개), 1개의 양 15 (10-4 실제 상품 1271064981) */
    const egg = (count: number): MobileCartItem => ({
      count,
      cartUnit: "개",
      itemUnit: "개",
      unitAmount: 15,
      savedName: null,
    });

    // F3-44 15번 ①②(다른 크기 줄을 묶음 후보에서 뺌)는 F3-62(424행)로 바뀌었다: 줄이 모두 "{크기} × 1개"인 이 상품은 크기 줄로 고른다.
    // 크기 줄이 아닌 옵션 표에서 다른 크기 줄을 빼는 것은 아래 ①(7014)·③·④가 그대로 본다
    test("F3-62 1번 계산 예 자: 옵션 표 '15구 × 1개 / 30구 × 1개 / 60구 × 1개', 15구 × 2 → 30구 × 1개 줄을 골라 1개", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7011");
      const outcome = await runStep(page, egg(2));
      expect(outcome).toEqual({
        kind: "done",
        openedName: "가짜 상품 7011",
        parts: [{ size: 30, count: 1, bundle: null, result: "added" }],
        sizeNotChosen: false,
        notTried: [],
      });
      expect(await cartOf(page)).toEqual([
        { product: "7011", quantity: "1", tab: "", option: "30구 × 1개" },
      ]);
      const marks = await marksOf(page);
      expect(marks.optionPresses).toBe(1);
      expect(marks.tabPresses).toBe(0);
      await expectNothingElsePressed(page);
    });

    test("F3-62 1번 계산 예 차: 15구 × 3 → 30구 × 1개 + 15구 × 1개 (큰 것부터, 줄을 두 번 고름)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7011");
      const outcome = await runStep(page, egg(3));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [
          { size: 30, count: 1, bundle: null, result: "added" },
          { size: 15, count: 1, bundle: null, result: "added" },
        ],
        sizeNotChosen: false,
        notTried: [],
      });
      expect(await cartOf(page)).toEqual([
        { product: "7011", quantity: "1", tab: "", option: "30구 × 1개" },
        { product: "7011", quantity: "1", tab: "", option: "15구 × 1개" },
      ]);
      expect((await marksOf(page)).optionPresses).toBe(2);
      await expectNothingElsePressed(page);
    });

    test("F3-62 2번: 담을 개수 1 → 15구 × 1개 그대로, 다른 줄을 누르지 않는다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7011");
      const outcome = await runStep(page, egg(1));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ size: 15, count: 1, bundle: null, result: "added" }],
        sizeNotChosen: false,
      });
      expect(await cartOf(page)).toEqual([
        { product: "7011", quantity: "1", tab: "", option: "15구 × 1개" },
      ]);
      expect((await marksOf(page)).optionPresses).toBe(0);
    });

    test("F3-62 4번: 크기 탭과 옵션 표 크기 줄이 함께 있으면 탭으로 고른다 — 15구 × 4 → 30구 탭 × 2 (줄로는 60구 × 1이었을 것)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7018");
      const outcome = await runStep(page, egg(4));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ size: 30, count: 2, bundle: null, result: "added" }],
        sizeNotChosen: false,
      });
      expect(await cartOf(page)).toEqual([
        { product: "7018", quantity: "2", tab: "30구", option: "30구 × 1개" },
      ]);
      const marks = await marksOf(page);
      expect(marks.tabPresses).toBe(1);
      expect(marks.optionPresses).toBe(0);
    });

    test("F3-44 15번 ①(팀 기본값 18)·F3-62 3번: '15구 × 1개 / 30구 × 2개'는 크기 줄이 아니다 — 2개를 30구 × 2개(60개)로 고르지 않는다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7014");
      const outcome = await runStep(page, egg(2));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ size: null, count: 2, bundle: null, result: "added" }],
        sizeNotChosen: false,
      });
      expect(await cartOf(page)).toEqual([
        { product: "7014", quantity: "2", tab: "", option: "15구 × 1개" },
      ]);
      expect((await marksOf(page)).optionPresses).toBe(0);
    });

    test("F3-44 15번 ③·F3-62: 다른 크기 줄(30구 × 1개)이 골라진 채 열리면(저장한 크기 줄이 골라져 있지 않음) 그대로 담고 '크기를 고르지 못함'", async ({
      page,
    }) => {
      await openProduct(
        page,
        `/vp/products/7011?option=${encodeURIComponent("30구 × 1개")}`,
      );
      const outcome = await runStep(page, egg(2));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ size: null, count: 2, bundle: null, result: "added" }],
        sizeNotChosen: true,
      });
      expect(await cartOf(page)).toEqual([
        { product: "7011", quantity: "2", tab: "", option: "30구 × 1개" },
      ]);
      expect((await marksOf(page)).optionPresses).toBe(0);
    });

    test("F3-44 15번 ④: '15구 × 1개 / 15구 × 2개 / 30구 × 1개'에서 2개는 '15구 × 2개'를 골라 수량 1", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7012");
      const outcome = await runStep(page, egg(2));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [
          { size: null, bundle: { size: 2, unit: "개" }, result: "added" },
        ],
        sizeNotChosen: false,
      });
      expect(await cartOf(page)).toEqual([
        { product: "7012", quantity: "1", tab: "", option: "15구 × 2개" },
      ]);
    });

    test("F3-44 15번 ⑤: 앞 크기가 저장한 1개의 양과 같은 줄('1kg × 2개')은 지금과 같다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7013");
      const outcome = await runStep(page, loin(2, 1000));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [
          { size: null, bundle: { size: 2, unit: "개" }, result: "added" },
        ],
        sizeNotChosen: false,
      });
      expect(await cartOf(page)).toEqual([
        { product: "7013", quantity: "1", tab: "", option: "1kg × 2개" },
      ]);
    });

    test("F3-44 6번·계산 예 파: 탭 줄이 없으면 지금 동작, 표시 없음", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7006");
      const outcome = await runStep(page, loin(5));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ size: null, count: 5, result: "added" }],
        sizeNotChosen: false,
      });
    });

    test("F3-44 7번·계산 예 하: 1kg을 담은 뒤 200g 탭이 바뀌지 않으면 그 자리에서 멈춘다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7007");
      const outcome = await runStep(page, loin(6));
      expect(outcome).toEqual({
        kind: "done",
        openedName: "가짜 상품 7007, 200g",
        parts: [
          { size: 1000, count: 1, bundle: null, result: "added" },
          { size: 200, count: 1, bundle: null, result: "size_not_selected" },
        ],
        sizeNotChosen: false,
        notTried: [],
      });
      expect(await cartOf(page)).toEqual([
        { product: "7007", quantity: "1", tab: "1kg", option: "1개" },
      ]);
    });

    test("F3-44 8·11번: 분량 없는 살 것·담을 개수 0은 탭을 읽지도 누르지도 않는다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7001");
      expect(await runStep(page, loin(0))).toEqual({ kind: "skipped" });
      const outcome = await runStep(page, loin(2, null));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ size: null, result: "added" }],
        sizeNotChosen: false,
      });
      expect((await marksOf(page)).tabPresses).toBe(0);
      expect(await cartOf(page)).toEqual([
        { product: "7001", quantity: "1", tab: "200g", option: "2개" },
      ]);
    });

    test("F3-44 4번: 주소의 상품 번호가 바뀌면 담지 않고 멈춘다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7006");
      const outcome = await page.evaluate(() => {
        let reads = 0;
        return window.jipbapMobileCart.runMobileCartStep(
          {
            count: 2,
            cartUnit: "개",
            itemUnit: null,
            unitAmount: null,
            savedName: null,
          },
          {
            doc: document,
            href: () => {
              reads += 1;
              return reads === 1
                ? location.href
                : "https://www.coupang.com/vp/products/9999";
            },
            wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
            random: () => 0,
            beginSizeTab: async () => true,
            beginBundle: async () => true,
            beginClick: async () => true,
          },
        );
      });
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ result: "product_changed" }],
      });
      expect(await cartOf(page)).toEqual([]);
    });

    test("멈추기: 담기 직전에 멈추기를 눌렀으면 누르지 않는다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7001");
      const outcome = await page.evaluate(() =>
        window.jipbapMobileCart.runMobileCartStep(
          {
            count: 6,
            cartUnit: "개",
            itemUnit: "g",
            unitAmount: 200,
            savedName: null,
          },
          {
            doc: document,
            href: () => location.href,
            wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
            random: () => 0,
            beginSizeTab: async () => true,
            beginBundle: async () => true,
            beginClick: async (part) => part.size === 1000,
          },
        ),
      );
      expect(outcome).toEqual({
        kind: "stopped",
        done: [{ size: 1000, count: 1, bundle: null, result: "added" }],
        openedName: "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개",
      });
      expect(await cartOf(page)).toHaveLength(1);
    });

    const BANNERS = [
      { mode: "none", closes: 0, note: "① 덮개 없음 → X를 누르지 않는다" },
      {
        mode: "open",
        closes: 1,
        note: "② 뜬 채 열림 → X 한 번, 끝까지 담는다",
      },
      {
        mode: "late",
        closes: 1,
        note: "③ 채우는 동안 늦게 뜸 → 담기 직전 한 번",
      },
      {
        mode: "reopen",
        closes: 1,
        note: "④ 닫은 뒤 다시 뜸 → 두 번째는 누르지 않는다",
      },
      {
        mode: "stuck",
        closes: 1,
        note: "⑤ X로 닫히지 않음 → 실패 없이 담는다",
      },
    ] as const;

    for (const banner of BANNERS) {
      test(`F3-40 8번 덮개 ${banner.note}`, async ({ page }) => {
        await openProduct(page, `/vp/products/7006?banner=${banner.mode}`);
        const outcome = await runStep(page, loin(2, null));
        expect(outcome).toMatchObject({
          kind: "done",
          parts: [{ result: "added" }],
        });
        expect(await cartOf(page)).toEqual([
          { product: "7006", quantity: "2", tab: "", option: "" },
        ]);
        expect((await marksOf(page)).bannerCloses).toBe(banner.closes);
        // ⑥ "쿠팡앱으로 보기" 그림·"앱 열기"는 어느 갈래에서도 눌리지 않는다
        await expectNothingElsePressed(page);
      });
    }

    test("F3-40 8번: 크기 둘을 담아도 덮개 X는 한 품목에 한 번까지다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7001?banner=reopen");
      const outcome = await runStep(page, loin(6));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ result: "added" }, { result: "added" }],
      });
      expect((await marksOf(page)).bannerCloses).toBe(1);
    });
  });
}

const LOIN_200G = "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개";

/** 이름 확인에서 멈춘 화면: 탭·옵션·덮개·담기·수량 칸 어느 것도 누르거나 채우지 않았다 */
async function expectUntouched(page: Page): Promise<void> {
  await expectNothingElsePressed(page);
  const marks = await marksOf(page);
  expect(marks.tabPresses).toBe(0);
  expect(marks.optionPresses).toBe(0);
  expect(marks.bannerCloses).toBe(0);
  expect(await cartOf(page)).toEqual([]);
  expect((await inputValues(page)).every((input) => input.value === "1")).toBe(
    true,
  );
}

for (const viewport of WIDTHS) {
  test.describe(`F3-50 열린 상품 이름 확인 — ${viewport.name}`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
    });

    test("1번: 저장한 이름과 열린 이름(맞춘 뒤)이 같으면 지금처럼 담는다 — h1의 공백·줄 바꿈은 맞추기로 사라짐", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7006");
      const outcome = await runStep(page, {
        count: 3,
        cartUnit: "개",
        itemUnit: null,
        unitAmount: null,
        savedName: "가짜 상품 7006",
      });
      expect(outcome).toMatchObject({
        kind: "done",
        openedName: "가짜 상품 7006",
        parts: [{ result: "added" }],
      });
    });

    test("2번: 다른 이름이 열리고 담기 단추가 있어도 덮개 X·크기 탭·묶음·수량 칸·담기를 하나도 건드리지 않는다", async ({
      page,
    }) => {
      await openProduct(
        page,
        `/vp/products/7001?banner=open&name=${encodeURIComponent("아크릴 호실 문패")}`,
      );
      const outcome = await runStep(page, {
        count: 5,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: "돼지 목살 구이용 500g",
      });
      expect(outcome).toEqual({
        kind: "other_product",
        openedName: "아크릴 호실 문패",
      });
      await expectUntouched(page);
    });

    test("3번 (Q-F50-1): 저장할 때와 다른 크기 탭이 골라진 채 열려 이름이 다르면 다른 상품으로 보고 담지 않는다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7001?selected=1kg");
      const outcome = await runStep(page, {
        count: 5,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: LOIN_200G,
      });
      expect(outcome).toEqual({
        kind: "other_product",
        openedName: "목우촌 국내산 소고기 실속 등심 구이용 (냉장), 1kg, 1개",
      });
      await expectUntouched(page);
    });

    for (const savedName of [LOIN_200G, null]) {
      test(`4번: 이름을 찾지 못하면 담지 않는다 (저장한 이름 ${savedName === null ? "없음 — A-1도 같음" : "있음"})`, async ({
        page,
      }) => {
        await openProduct(page, "/vp/products/7001?noName=1");
        const outcome = await runStep(page, {
          count: 5,
          cartUnit: "개",
          itemUnit: "g",
          unitAmount: 200,
          savedName,
        });
        expect(outcome).toEqual({ kind: "other_product", openedName: null });
        await expectUntouched(page);
      });
    }

    test("5번 (A-1): 저장한 이름이 없으면 견주지 않고 담고, 처음 화면의 이름을 돌려준다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7001");
      const outcome = await runStep(page, {
        count: 5,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: null,
      });
      expect(outcome).toMatchObject({
        kind: "done",
        openedName: LOIN_200G,
        parts: [{ size: 1000, count: 1, result: "added" }],
      });
    });

    test("6번 (Q-F50-1): 크기 탭을 누르면 이름이 바뀌어도(1kg에 '실속') 다시 견주지 않고 상품 번호만 본다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7001");
      const outcome = await runStep(page, {
        count: 5,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: LOIN_200G,
      });
      expect(outcome).toMatchObject({
        kind: "done",
        openedName: LOIN_200G,
        parts: [{ size: 1000, count: 1, result: "added" }],
      });
      expect(
        await page.evaluate(
          () => document.querySelector("h1.product-title")?.textContent,
        ),
      ).toBe("목우촌 국내산 소고기 실속 등심 구이용 (냉장), 1kg, 1개");
      expect(await cartOf(page)).toEqual([
        { product: "7001", quantity: "1", tab: "1kg", option: "1개" },
      ]);
    });
  });
}

/**
 * 품절 건너뛰기 (stack-v2 E.15.18 (바), sold-out.ts). 확실한 신호(담기·구매 단추 글자가 하나도 보이지 않고 "재입고 알림신청"이 보임)일 때만
 * `sold_out`이고, 그때 아무것도 누르거나 채우지 않는다(덮개 X·"재입고 알림신청"도). 신호가 하나라도 모자라면 품절이 아니라 지금 길
 * (수량 칸 없음 → `quantity_not_found`, 앱은 칸·단추가 없으면 막힘으로 멈춤)로 간다.
 * 품절 화면의 실제 태그·수량 칸이 남는지는 미확인이라 가짜 모양을 여럿 둔다(fixtures/mobile-product.js `soldOut`).
 */
for (const viewport of WIDTHS) {
  test.describe(`품절 건너뛰기 — ${viewport.name}`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
    });

    const SOLD_OUT_PAGES = [
      [
        "1",
        "수량 칸·담기·구매 없이 '재입고 알림신청' 단추 하나 (심바가 본 모양)",
      ],
      ["done", "'재입고 알림신청 완료' 링크 하나 (이미 신청한 사람)"],
      ["qty", "수량 칸은 남고 담기·구매 자리에 '재입고 알림신청'"],
      [
        "1&banner=open",
        "'쿠팡앱으로 보기' 덮개가 뜬 채 — 덮개 X도 누르지 않는다",
      ],
    ] as const;
    for (const [mode, note] of SOLD_OUT_PAGES) {
      test(`품절: ${note} → sold_out, 누르기·채우기 0번`, async ({ page }) => {
        await openProduct(page, `/vp/products/7006?soldOut=${mode}`);
        const outcome = await runStep(page, loin(2, null));
        expect(outcome).toEqual({
          kind: "sold_out",
          openedName: "가짜 상품 7006",
        });
        await expectUntouched(page);
      });
    }

    test("품절: 크기 탭이 있는 상품도 탭을 읽기만 하고 누르지 않는다 (저장한 이름과 같음)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7001?soldOut=1");
      const outcome = await runStep(page, {
        count: 5,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: LOIN_200G,
      });
      expect(outcome).toEqual({ kind: "sold_out", openedName: LOIN_200G });
      await expectUntouched(page);
    });

    test("품절 화면이어도 저장한 이름과 다른 상품이면 품절이 아니라 다른 상품 (회를 멈추는 쪽)", async ({
      page,
    }) => {
      await openProduct(
        page,
        `/vp/products/7001?soldOut=1&name=${encodeURIComponent("아크릴 호실 문패")}`,
      );
      const outcome = await runStep(page, {
        count: 5,
        cartUnit: "개",
        itemUnit: "g",
        unitAmount: 200,
        savedName: LOIN_200G,
      });
      expect(outcome).toEqual({
        kind: "other_product",
        openedName: "아크릴 호실 문패",
      });
      await expectUntouched(page);
    });

    test("품절 화면이어도 이름을 읽지 못하면 품절이 아니라 이름 못 읽음 (회를 멈추는 쪽)", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7006?soldOut=1&noName=1");
      const outcome = await runStep(page, loin(2, null));
      expect(outcome).toEqual({ kind: "other_product", openedName: null });
      await expectUntouched(page);
    });

    test("품절 아님: 담기·구매 단추가 보이면 '재입고 알림신청'이 함께 있어도 지금처럼 담는다", async ({
      page,
    }) => {
      await openProduct(page, "/vp/products/7006?soldOut=withCart");
      const outcome = await runStep(page, loin(2, null));
      expect(outcome).toMatchObject({
        kind: "done",
        parts: [{ size: null, count: 2, result: "added" }],
      });
      expect(await cartOf(page)).toEqual([
        { product: "7006", quantity: "2", tab: "", option: "" },
      ]);
      await expectNothingElsePressed(page);
    });

    const NOT_SOLD_OUT = [
      ["hidden", "'재입고 알림신청' 단추가 숨어 있음"],
      ["text", "'재입고 알림신청'이 단추가 아닌 글과 스크립트 글자표에만 있음"],
    ] as const;
    for (const [mode, note] of NOT_SOLD_OUT) {
      test(`품절 아님(판정할 수 없는 화면): ${note} → 지금처럼 수량 칸 없음으로 끝남`, async ({
        page,
      }) => {
        await openProduct(page, `/vp/products/7006?soldOut=${mode}`);
        const outcome = await runStep(page, loin(2, null));
        expect(outcome).toEqual({
          kind: "done",
          openedName: "가짜 상품 7006",
          parts: [
            {
              size: null,
              count: 2,
              bundle: null,
              result: "quantity_not_found",
            },
          ],
          sizeNotChosen: false,
          notTried: [],
        });
        await expectUntouched(page);
      });
    }
  });
}
