/**
 * "모두 담기"(F2-41)의 한 품목: 지금 상품 화면에서 (묶음 옵션이 있으면 맞는 것을 고르고) 수량을 채우고,
 * 다시 읽어 맞을 때만 "장바구니 담기"를 누르고, 담겼는지 본다.
 * 순서와 안전장치는 design-v2 20.13-3 "진행" ①~⑤와 decisions.md "묶음 옵션" 행, 기다림 값은 src/cart-timing.ts.
 *
 * - 묶음 옵션: 필요한 수량과 딱 맞는 "n개"가 있으면 그것 + 수량 1, 없으면 "1개" 옵션 + 수량 n (bundle-option.ts).
 *   누른 뒤 다시 읽어 그 옵션이 골라졌을 때만 다음으로.
 * - 수량 칸 찾기·채우기는 F2-39와 같은 함수(fill-quantity.ts). 채운 직후 한 번, 누르기 직전에 한 번 더 읽는다
 *   (누르기 직전에는 묶음 옵션도 다시 읽는다).
 * - 누르기 직전에 서비스 워커에 묻는다(beginCartClick). 멈추기를 눌렀으면 누르지 않는다.
 * - 이 함수는 결과만 돌려준다. 결과를 알리고 다음 품목으로 가는 것은 cart-runner.ts.
 */
import {
  CART_BEFORE_CLICK_MS,
  CART_BUNDLE_SETTLE_MS,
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
import {
  findBundleOptions,
  isBundleSelected,
  planBundle,
  pressBundleOption,
} from "./bundle-option.ts";
import { fillQuantity, findQuantityInput } from "./fill-quantity.ts";

export type CartStepDeps = {
  doc: Document;
  wait: (ms: number) => Promise<void>;
  random: () => number;
  /** 누르기 직전: 눌러도 되는가 (멈추기를 누르지 않았나). bundle은 묶음으로 담을 때 그 n (진행 상자에 보인다) */
  beginClick: (bundle: number | null) => Promise<boolean>;
};

/**
 * 한 품목의 결과. bundle: 묶음으로 담았으면 그 n, 묶음을 고르지 못했으면 고르려던 n, 그 밖에는 null
 * (design-v2 20.13-3 "묶음 옵션": 결과 목록에 "{n}개 묶음 1개", 실패 문구에 "{n}개 묶음 옵션").
 */
export type CartStepOutcome = { result: CartStepResult; bundle: number | null };

/** null: 멈추기를 눌러 누르지 않았다 (서비스 워커가 이미 멈춤으로 적었다) */
export async function runCartStep(
  quantity: number,
  deps: CartStepDeps,
): Promise<CartStepOutcome | null> {
  const outcome = (result: CartStepResult, bundle: number | null = null) => ({
    result,
    bundle,
  });
  // 수량 칸이 그려질 때까지 기다린다 (묶음 옵션도 그때는 그려져 있다고 본다)
  const ready = await fillQuantity(quantity, {
    timeoutMs: CART_FILL_TIMEOUT_MS,
    settleMs: CART_FILL_SETTLE_MS,
    wait: deps.wait,
  });
  if (ready === "not_found") return outcome("quantity_not_found");

  const plan = planBundle(findBundleOptions(deps.doc), quantity);
  // 맞게 고를 수 없음: 1개 옵션을 고르려 했다
  if (plan.kind === "unsure") return outcome("bundle_not_selected", 1);
  if (plan.kind === "select") {
    if (!pressBundleOption(deps.doc, plan.count)) {
      return outcome("bundle_not_selected", plan.count);
    }
    await deps.wait(CART_BUNDLE_SETTLE_MS);
    if (!isBundleSelected(deps.doc, plan.count)) {
      return outcome("bundle_not_selected", plan.count);
    }
  }
  // 묶음으로 담는다 = 수량과 같은 "n개"를 골랐다 (1개 옵션에 수량을 넣는 것은 묶음이 아니다)
  const bundle =
    plan.kind === "select" && plan.count === quantity && quantity > 1
      ? quantity
      : null;
  // 옵션을 고르면 쿠팡이 수량 칸을 다시 그릴 수 있어 고른 뒤에 채운다 (옵션이 없어도 한 번 더 채워 읽는다)
  const fill = await fillQuantity(plan.fill, {
    timeoutMs: CART_FILL_TIMEOUT_MS,
    settleMs: CART_FILL_SETTLE_MS,
    wait: deps.wait,
  });
  if (fill === "not_found") return outcome("quantity_not_found", bundle);
  if (fill === "mismatch") return outcome("quantity_mismatch", bundle);

  await deps.wait(pickDelay(CART_BEFORE_CLICK_MS, deps.random));
  // ③ 누르기 직전에 다시 읽는다. 쿠팡이 값·옵션을 되돌렸거나 사람이 바꿨으면 누르지 않는다
  if (findQuantityInput(deps.doc)?.value !== String(plan.fill)) {
    return outcome("quantity_mismatch", bundle);
  }
  if (plan.kind === "select" && !isBundleSelected(deps.doc, plan.count)) {
    return outcome("bundle_not_selected", plan.count);
  }
  const found = findCartButton(deps.doc);
  if (found.kind !== "one") return outcome("button_not_found", bundle);
  if (!(await deps.beginClick(bundle))) return null;

  const confirmation = watchCartConfirmation(deps.doc);
  pressCartButton(found);
  return outcome(
    (await confirmation.wait(CART_CONFIRM_TIMEOUT_MS))
      ? "added"
      : "unconfirmed",
    bundle,
  );
}
