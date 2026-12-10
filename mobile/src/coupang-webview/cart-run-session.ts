import { router } from "expo-router";
import type { CartRunItem } from "./cart-run-model";
import type { CartExcluded } from "./cart-run-text";

/** 담는 화면 한 번에 넘기는 것 (앱 메모리, 공통 사실 2 — 저장하지 않는다) */
export type CartRunSession = {
  items: CartRunItem[];
  excluded: Omit<CartExcluded, "skipped">;
  /** 서버가 준 오늘 (담은 기록의 날짜) */
  today: string;
  /** 모달이 닫힘 → 장보기가 다시 읽는다 (대상 수·단추 상태가 바뀐다, 54.8) */
  onClosed: () => void;
};

let pending: CartRunSession | null = null;

/** 장보기의 "모두 담기"(켜짐·대상 있음)에서 담는 화면을 연다 (전체 화면 모달, 54.4) */
export function openCartRun(session: CartRunSession): void {
  pending = session;
  router.push("/shopping/cart-run");
}

/** 모달이 열릴 때 받는다. 앱을 다시 켜 화면만 되살아난 경우 등은 null */
export function takeCartRunSession(): CartRunSession | null {
  return pending;
}

export function endCartRunSession(): void {
  const session = pending;
  pending = null;
  session?.onClosed();
}
