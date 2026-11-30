/**
 * "모두 담기"(F2-41)의 한 품목: 지금 상품 화면에서 수량을 채우고, 다시 읽어 맞을 때만 "장바구니 담기"를 누르고, 담겼는지 본다.
 * 순서와 안전장치는 design-v2 20.13-3 "진행" ①~⑤, 기다림 값은 src/cart-timing.ts.
 *
 * - 수량 칸 찾기·채우기는 F2-39와 같은 함수(fill-quantity.ts). 채운 직후 한 번, 누르기 직전에 한 번 더 읽는다.
 * - 누르기 직전에 서비스 워커에 묻는다(beginCartClick). 멈추기를 눌렀으면 누르지 않는다.
 * - 이 함수는 결과만 돌려준다. 결과를 알리고 다음 품목으로 가는 것은 cart-runner.ts.
 */
import {
  CART_BEFORE_CLICK_MS,
  CART_CONFIRM_TIMEOUT_MS,
  CART_FILL_SETTLE_MS,
  CART_FILL_TIMEOUT_MS,
  pickDelay,
} from "../cart-timing.ts";
import type { CartStepResult } from "../messages.ts";
import {
  findCartButton,
  pressCartButton,
  watchCartConfirmation,
} from "./add-to-cart.ts";
import { fillQuantity, findQuantityInput } from "./fill-quantity.ts";

export type CartStepDeps = {
  doc: Document;
  wait: (ms: number) => Promise<void>;
  random: () => number;
  /** 누르기 직전: 눌러도 되는가 (멈추기를 누르지 않았나) */
  beginClick: () => Promise<boolean>;
};

/** null: 멈추기를 눌러 누르지 않았다 (서비스 워커가 이미 멈춤으로 적었다) */
export async function runCartStep(
  quantity: number,
  deps: CartStepDeps,
): Promise<CartStepResult | null> {
  const fill = await fillQuantity(quantity, {
    timeoutMs: CART_FILL_TIMEOUT_MS,
    settleMs: CART_FILL_SETTLE_MS,
    wait: deps.wait,
  });
  if (fill === "not_found") return "quantity_not_found";
  if (fill === "mismatch") return "quantity_mismatch";

  await deps.wait(pickDelay(CART_BEFORE_CLICK_MS, deps.random));
  // ③ 누르기 직전에 다시 읽는다. 쿠팡이 값을 되돌렸거나 사람이 바꿨으면 누르지 않는다
  if (findQuantityInput(deps.doc)?.value !== String(quantity)) {
    return "quantity_mismatch";
  }
  const found = findCartButton(deps.doc);
  if (found.kind !== "one") return "button_not_found";
  if (!(await deps.beginClick())) return null;

  const confirmation = watchCartConfirmation(deps.doc);
  pressCartButton(found);
  return (await confirmation.wait(CART_CONFIRM_TIMEOUT_MS))
    ? "added"
    : "unconfirmed";
}
