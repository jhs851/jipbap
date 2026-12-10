/**
 * 묶음 옵션 섞어 담기 (심바 2026-12-11, 15/15 실기기: 두부 5모를 1개·4개 묶음이 있는 상품에서 "1개 × 5"로 담았다).
 *
 * 크기 탭(372행 "큰 것부터, 합이 T")과 같은 셈을 묶음에 쓴다: 묶음 크기들로 합이 딱 n이 되는 조합 중 큰 묶음을 가장 많이 쓰는 것.
 * 예: 1·4개 묶음, n 5 → 4개 묶음 × 1 + 1개 × 1. 1·2·4개, n 7 → 4 + 2 + 1.
 * 셈은 `domain/size-plan.ts`의 `planSizes`(1개의 양 = 1, 담을 개수 = n)를 그대로 쓴다. 그래서
 * - 같은 크기 묶음이 둘 이상이면 그 크기는 쓰지 않는다(★4, `planBundle`의 `only`와 같은 원칙).
 * - **1단위 묶음이 정확히 하나 없으면 섞지 않는다(null)** — 나머지를 채울 수 없을 수 있어서다. 그때는 지금처럼 `planBundle`
 *   (나누어떨어지는 가장 큰 묶음 하나, 없으면 열린 화면 그대로 또는 고를 수 없음 → 멈춤)로 간다.
 * - 한 묶음만 쓰는 결과(n 8 → 4개 × 2)도 null — `planBundle`과 같은 답이라 그쪽이 한다.
 * 누르거나 읽지 않는다. 받은 옵션 목록만 센다.
 */
import { planSizes } from "../../../domain/size-plan.ts";
import type { CartBundle } from "../cart-targets.ts";
import type { BundleOption } from "../content/bundle-option.ts";

/** 섞어 담는 한 덩어리: 이 묶음을 골라 두고 수량 칸에 fill */
export type BundleChunk = { bundle: CartBundle; fill: number };

/** 둘 이상의 묶음으로 나눠 담는 계획(큰 묶음부터). 섞을 수 없거나 섞을 필요가 없으면 null */
export function planBundleMix(
  options: readonly BundleOption[],
  quantity: number,
): BundleChunk[] | null {
  const plan = planSizes({
    sizes: options.map((option) => option.size),
    unitAmount: 1,
    count: quantity,
  });
  if (plan === null || plan.length < 2) return null;
  const chunks: BundleChunk[] = [];
  for (const { size, count } of plan) {
    const matching = options.filter((option) => option.size === size);
    const [option] = matching;
    if (matching.length !== 1 || option === undefined) return null;
    chunks.push({ bundle: { size, unit: option.unit }, fill: count });
  }
  return chunks;
}
