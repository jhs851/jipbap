import type { BrowserContext, Page } from "@playwright/test";
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import type {
  RecipeEditResponse,
  RecipeListSuccess,
} from "../../domain/api-responses.ts";
import { appFetch } from "./app-session.ts";
import { connectExtension } from "./connect-extension.ts";
import { expect, test } from "./extension-test.ts";
import { openPanel, panel, week } from "./locators.ts";
import { checkAtHome, saveProduct } from "./shopping-api.ts";

/**
 * F3-24 분량 없는 살 것 줄 (design-v3 40.5, api-v3 6.5). 상시 재고에서 뺀 사용자가 만든 분량 없는 재료 "맛술"이
 * 2026-12-07 주 월요일 점심 제육볶음에 분량 없이 들어 있다. 쿠팡은 가짜 페이지다 (e2e/extension-test.ts).
 */

test.describe.configure({ timeout: 120_000 });

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await appFetch(path, init);
  return (await response.json()) as T;
}

const JSON_HEADERS = { "Content-Type": "application/json" };

/** 맛술을 만들고(상시 재고) 빼고, 제육볶음 레시피에 분량 없이 넣는다 (앱 세션, 확장을 거치지 않는다) */
async function prepareMatsul() {
  const created = await json<{ ok: true; ingredient: { id: number } }>(
    "/api/staples",
    {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ name: "맛술", category: "veg_seasoning" }),
    },
  );
  const matsulId = created.ingredient.id;
  expect(
    await json(`/api/staples/${matsulId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ isStaple: false }),
    }),
  ).toMatchObject({ ok: true, isStaple: false });
  const list = await json<RecipeListSuccess>("/api/recipes");
  const jeyuk = (list.view.sections ?? [])
    .flatMap((section) => section.recipes)
    .find((recipe) => recipe.name === "제육볶음 + 밥");
  if (jeyuk === undefined) throw new Error("제육볶음이 없다");
  const edit = await json<Extract<RecipeEditResponse, { ok: true }>>(
    `/api/recipes/${jeyuk.id}`,
  );
  const recipe = edit.view.recipe;
  expect(
    await json(`/api/recipes/${jeyuk.id}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        meals: recipe.meals,
        name: recipe.name,
        mainProtein: recipe.mainProtein,
        kcal: recipe.kcal,
        proteinG: recipe.proteinG,
        ingredients: [
          ...recipe.lines.map((line) => ({
            kind: "existing",
            ingredientId: line.ingredientId,
            amount: line.amount,
          })),
          { kind: "existing", ingredientId: matsulId, amount: null },
        ],
      }),
    }),
  ).toMatchObject({ ok: true });
}

test.beforeEach(async ({ context }) => {
  await resetE2eDatabase();
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  await connectExtension(context);
  await prepareMatsul();
});

async function newPage(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("https://www.coupang.com/np/search?q=x");
  await openPanel(page);
  return page;
}

function matsulRow(page: Page) {
  return panel(page).locator("li.item", { hasText: "맛술" });
}

test("1·3번: 맛술은 분량 없음 글자(알약 아님)와 검색 줄, 0·null이 없다", async ({
  context,
}, testInfo) => {
  const page = await newPage(context);
  const row = matsulRow(page);
  await expect(row.locator(".item-no-amount")).toHaveText("분량 없음");
  await expect(row.locator(".pill")).toHaveCount(0);
  await expect(row.locator(".item-second")).toHaveText(/^검색: 맛술/);
  await expect(row).not.toContainText(/null|undefined|0개|\(\)/);
  await expect(
    row.getByRole("button", { name: /^맛술 분량 없음, 검색 맛술, / }),
  ).toBeVisible();
  await panel(page).screenshot({ path: testInfo.outputPath("panel.png") });
});

test("3·4번: 상품을 저장하면 저장한 상품 · 1개 채움, 모두 담기 대상에 1개로 들어간다", async ({
  context,
}, testInfo) => {
  await saveProduct("맛술", "https://www.coupang.com/vp/products/240", null);
  const page = await newPage(context);
  const row = matsulRow(page);
  await expect(row.locator(".item-second")).toHaveText(
    /^저장한 상품 · 1개 채움/,
  );
  await panel(page)
    .getByRole("button", { name: /^모두 담기 \(\d+\)$/ })
    .click();
  await expect(
    panel(page).getByText("맛술 · 1개", { exact: true }),
  ).toBeVisible();
  await panel(page).screenshot({
    path: testInfo.outputPath("cart-confirm.png"),
  });
});

test("2·4번: 집에 있음이면 집에 있음 줄에 분량 없음, 모두 담기 대상이 아니다", async ({
  context,
}) => {
  await saveProduct("맛술", "https://www.coupang.com/vp/products/240", null);
  await checkAtHome("맛술");
  const page = await newPage(context);
  // 집에 있음 묶음은 접혀 있다 (design-v2 20.4)
  await panel(page)
    .getByRole("button", { name: /^집에 있음 \d+$/ })
    .click();
  await expect(
    panel(page)
      .locator("li.home-item", { hasText: "맛술" })
      .locator(".home-amount"),
  ).toHaveText("분량 없음");
  await expect(matsulRow(page)).toHaveCount(0);
});
