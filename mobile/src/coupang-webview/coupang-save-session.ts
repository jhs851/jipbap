import { router } from "expo-router";
import type { SaveDone, SaveTarget } from "./coupang-save-model";

/** 저장 화면 한 번에 넘기는 것 (앱 메모리 — 담는 화면 cart-run-session.ts와 같은 방식) */
export type CoupangSaveSession = {
  target: SaveTarget;
  /** 저장·바꾸기·고치기·지우기 성공 (모달이 닫힌 뒤 장보기 품목 칸의 완료 알림, 55.5·55.7) */
  onDone: (done: SaveDone) => void;
  /** 모달이 닫힘 (성공이든 아니든) → 장보기가 다시 읽는다 */
  onClosed: () => void;
};

let pending: CoupangSaveSession | null = null;

/** 장보기의 "쿠팡 상품 저장"·"저장한 상품 바꾸기"에서 저장 화면을 연다 (전체 화면 모달, 55.3) */
export function openCoupangSave(session: CoupangSaveSession): void {
  pending = session;
  router.push("/shopping/coupang-save");
}

/** 모달이 열릴 때 받는다. 앱을 다시 켜 화면만 되살아난 경우 등은 null */
export function takeCoupangSaveSession(): CoupangSaveSession | null {
  return pending;
}

/** 모달을 닫는다. 성공이면 done을 먼저 알린 뒤 다시 읽게 한다 */
export function endCoupangSaveSession(done: SaveDone | null): void {
  const session = pending;
  pending = null;
  if (session === null) return;
  if (done !== null) session.onDone(done);
  session.onClosed();
}
