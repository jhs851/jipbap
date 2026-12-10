/**
 * 담기 웹뷰 주입 파일의 입구 (F3-46 2번). build-inject.ts가 한 파일(IIFE, 전역 이름 없음)로 묶고, 맨 앞에 주소 가드를 붙인다.
 */
import { startCartBridge } from "./cart-bridge.ts";

startCartBridge();
