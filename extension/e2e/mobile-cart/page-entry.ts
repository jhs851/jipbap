/**
 * 가짜 모바일 쿠팡 페이지에 넣을 묶음의 입구 (F3-40·F3-44 화면과 상관없는 부분 e2e, decisions 391행 ①).
 * build-module.ts가 이 파일을 한 파일(IIFE, 전역 `jipbapMobileCart`)로 묶어 페이지에 넣는다 — 앱 웹뷰 주입 스크립트와 같은 모양이다
 * (docs/v3-research-webview.md 10장). 확장 런타임 없이 도는지가 이 e2e의 첫째 확인이다.
 */
import { runMobileCartStep } from "../../src/mobile-cart/mobile-cart-step.ts";
import { fillVisibleQuantity } from "../../src/mobile-cart/visible-quantity.ts";

export { fillVisibleQuantity, runMobileCartStep };
