/**
 * 지금 "모두 담기"의 모습 (src/content/cart-runner.ts의 저장소를 구독한다). 없으면 null.
 */
import { useSyncExternalStore } from "react";
import type { CartRunView } from "../messages.ts";
import { cartRunSnapshot, subscribeCartRun } from "./cart-runner.ts";

export function useCartRun(): CartRunView | null {
  return useSyncExternalStore(subscribeCartRun, cartRunSnapshot);
}
