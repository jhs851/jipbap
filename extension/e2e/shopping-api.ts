import type { ShoppingListSuccess } from "../../domain/api-responses.ts";
import type { ShoppingItemView } from "../../domain/shopping-list-view.ts";
import { API_BASE_URL, expect } from "./extension-test.ts";

/** 확장 E2E가 시작 상태를 만들 때 부르는 앱용 API (상품 저장, 집에 있음). 확장을 거치지 않는다 */

export async function shoppingItems(
  weekStart = "2026-12-07",
): Promise<ShoppingItemView[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/weeks/${weekStart}/shopping-list`,
  );
  const body = (await response.json()) as ShoppingListSuccess;
  return body.view.list?.categories.flatMap((c) => c.items) ?? [];
}

export async function shoppingItem(
  name: string,
  weekStart = "2026-12-07",
): Promise<ShoppingItemView> {
  const item = (await shoppingItems(weekStart)).find((i) => i.name === name);
  if (item === undefined) throw new Error(`${name}이 없다`);
  return item;
}

export async function saveProduct(
  name: string,
  url: string,
  unitAmount: number | null,
): Promise<void> {
  const { ingredientId } = await shoppingItem(name);
  const response = await fetch(
    `${API_BASE_URL}/api/ingredients/${ingredientId}/coupang-product`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, unitAmount }),
    },
  );
  expect(await response.json()).toMatchObject({ ok: true });
}

export async function checkAtHome(
  name: string,
  weekStart = "2026-12-07",
): Promise<void> {
  const { ingredientId } = await shoppingItem(name, weekStart);
  const response = await fetch(
    `${API_BASE_URL}/api/weeks/${weekStart}/shopping-checks/${ingredientId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ haveAtHome: true }),
    },
  );
  expect(await response.json()).toMatchObject({ ok: true });
}
