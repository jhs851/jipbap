/**
 * "모두 담기"(F2-41)의 한 품목: 지금 상품 화면에서 (묶음 옵션이 있으면 맞는 것을 고르고) 수량을 채우고,
 * 다시 읽어 맞을 때만 "장바구니 담기"를 누르고, 담겼는지 본다.
 * 순서와 안전장치는 design-v2 20.13-3 "진행" ①~⑤와 decisions.md "묶음 옵션" 행, 기다림 값은 src/cart-timing.ts.
 *
 * - 묶음 옵션: n을 나누어떨어지게 하는 가장 큰 묶음 k를 고르고 수량 n/k, 없으면 수량 n (bundle-option.ts).
 *   누른 뒤 다시 읽어 그 옵션이 골라졌을 때만 다음으로.
 * - 수량 칸 찾기·채우기는 F2-39와 같은 함수(fill-quantity.ts). 넣기 전에 "수량더하기"가 막혀 있으면(한도) 멈추고,
 *   채운 직후 한 번, 누르기 직전에 한 번 더 읽는다
 *   (누르기 직전에는 묶음 옵션도 다시 읽는다).
 * - 누르기 직전에 서비스 워커에 묻는다(beginCartClick). 멈추기를 눌렀으면 누르지 않는다.
 * - 이 함수는 결과만 돌려준다. 결과를 알리고 다음 품목으로 가는 것은 cart-runner.ts.
 */

import type { CartBundle, CartUnit } from "../cart-targets.ts";
import {
  CART_BEFORE_CLICK_MS,
  CART_BUNDLE_FIND_MS,
  CART_BUNDLE_TIMEOUT_MS,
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
  type BundlePlan,
  bundleUnitsFor,
  isBundleSelected,
  planBundle,
  pressBundleOption,
  waitBundleOptions,
  waitBundleSelected,
} from "./bundle-option.ts";
import {
  fillQuantity,
  findQuantityInput,
  isQuantityCapped,
} from "./fill-quantity.ts";

export type CartStepDeps = {
  doc: Document;
  wait: (ms: number) => Promise<void>;
  random: () => number;
  /** 누르기 직전: 눌러도 되는가 (멈추기를 누르지 않았나). bundle은 묶음으로 담을 때 그 묶음 (진행 상자에 보인다) */
  beginClick: (bundle: CartBundle | null) => Promise<boolean>;
  /** 묶음 옵션을 누르기 직전: 눌러도 되는가. 누르면 쿠팡이 화면을 새로 읽을 수 있어 서비스 워커가 알아 둔다 */
  beginBundle: (bundle: CartBundle) => Promise<boolean>;
};

/**
 * 한 품목의 결과. bundle: 묶음(k > 1)으로 담았으면 그 묶음, 묶음을 고르지 못했으면 고르려던 묶음, 그 밖에는 null
 * (design-v2 20.13-3 "묶음 옵션": 결과 목록에 "{2모} 묶음 {2}개", 실패 문구에 "{2모} 묶음 옵션").
 */
export type CartStepOutcome = {
  result: CartStepResult;
  bundle: CartBundle | null;
};

export type CartStepItem = {
  /** 채울 수량 n (상품 개수) */
  quantity: number;
  /** 수량 단위 (묶음 옵션 이름도 이 단위로 찾는다) */
  unit: CartUnit;
};

/**
 * null: 멈추기를 눌러 누르지 않았다 (서비스 워커가 이미 멈춤으로 적었다).
 * resumeBundle: 묶음 옵션을 누르자 쿠팡이 화면을 새로 읽었다. 누르지 않고 그 묶음이 골라졌는지부터 본다
 */
export async function runCartStep(
  { quantity, unit }: CartStepItem,
  deps: CartStepDeps,
  resumeBundle: CartBundle | null = null,
): Promise<CartStepOutcome | null> {
  const outcome = (
    result: CartStepResult,
    bundle: CartBundle | null = null,
  ) => ({ result, bundle });
  // 수량 칸이 그려질 때까지 기다린다
  const ready = await fillQuantity(quantity, {
    timeoutMs: CART_FILL_TIMEOUT_MS,
    settleMs: CART_FILL_SETTLE_MS,
    wait: deps.wait,
  });
  if (ready === "not_found") return outcome("quantity_not_found");

  // 옵션 표는 늦게 그려질 수 있어 잠시 기다리며 찾는다
  const plan: BundlePlan =
    resumeBundle === null
      ? planBundle(
          await waitBundleOptions(deps.doc, bundleUnitsFor(unit), {
            timeoutMs: CART_BUNDLE_FIND_MS,
            wait: deps.wait,
          }),
          quantity,
        )
      : {
          kind: "select",
          bundle: resumeBundle,
          fill: quantity / resumeBundle.size,
        };
  if (plan.kind === "unsure") {
    return outcome("bundle_not_selected", plan.bundle);
  }
  if (plan.kind === "select") {
    if (resumeBundle === null && !isBundleSelected(deps.doc, plan.bundle)) {
      if (!(await deps.beginBundle(plan.bundle))) return null;
      if (!pressBundleOption(deps.doc, plan.bundle)) {
        return outcome("bundle_not_selected", plan.bundle);
      }
    }
    // 골라질 때까지 기다린다 (쿠팡이 노드를 다시 그려도 매번 새로 찾아 읽는다)
    const selected = await waitBundleSelected(deps.doc, plan.bundle, {
      timeoutMs: CART_BUNDLE_TIMEOUT_MS,
      wait: deps.wait,
    });
    if (!selected) return outcome("bundle_not_selected", plan.bundle);
  }
  // 묶음으로 담는다 = k가 2 이상인 묶음을 골랐다 (1단위 옵션에 수량 n을 넣는 것은 묶음이 아니다)
  const bundle =
    plan.kind === "select" && plan.bundle.size > 1 ? plan.bundle : null;
  // 수량 한도: "수량더하기"가 disabled인데 지금 값이 넣으려는 수보다 작으면 넣지 않고 멈춘다
  // (2026-12-01 심바 PC: 묶음을 고르면 값 1에서 막힘. 쿠팡이 칸 값을 되돌리지 않아도 담기를 누르지 않게. 리더십 결정)
  if (isQuantityCapped(deps.doc, plan.fill)) {
    return outcome("quantity_mismatch", bundle);
  }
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
  if (plan.kind === "select" && !isBundleSelected(deps.doc, plan.bundle)) {
    return outcome("bundle_not_selected", plan.bundle);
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
