/**
 * 앱 웹뷰와 주입 코드 사이의 메시지 모양 (F3-46 3번, decisions 399행 Q-W2 A).
 *
 * - 쿠팡 화면 → 앱: `window.ReactNativeWebView.postMessage(JSON)`. 페이지 스크립트도 같은 통로를 부를 수 있으므로 앱은 보낸 프레임
 *   주소가 그 회의 상품 화면일 때만 받고(zod 검사, `mobile/src/coupang-webview/`), 메시지로는 진행·결과 표시만 한다.
 *   메시지로 앱이 누르기·이동·저장을 하지 않는다.
 * - 앱 → 쿠팡 화면: 앱이 `postMessage`로 명령(담기 시작·멈추기)을 보낸다. 명령에는 그 회의 번호(`runId`)가 있고, 주입 코드는
 *   번호가 맞는 명령만 따른다.
 *
 * 이 파일은 타입만 둔다(앱의 zod 검사와 모양이 같은지는 앱 쪽 타입 검사가 본다).
 */
import type { SizeCount } from "../../../domain/size-plan.ts";
import type {
  MobileCartItem,
  MobileCartOutcome,
  MobileCartResume,
} from "../mobile-cart/mobile-cart-step.ts";

/** 메시지 모양의 판. 바꾸면 앱과 주입 파일을 함께 바꾼다 */
export const WEBVIEW_MESSAGE_VERSION = 1;

/** 크기(품목 단위 양)와 그 쿠팡 탭 이름 (결과 목록 표기용) */
export type SizeName = { size: number; name: string };

export type PageMessage =
  /** 담기 웹뷰: 상품 화면에서 명령을 받을 준비가 됨 */
  | { v: 1; kind: "cart-ready"; href: string }
  /** 담기 웹뷰: 묶음 옵션을 누르기 직전. 화면을 새로 읽으면 앱이 이 값을 resume으로 다시 준다 */
  | { v: 1; kind: "cart-resume"; runId: string; resume: MobileCartResume }
  /**
   * 담기 웹뷰: 한 품목이 끝남. plan: 크기로 나눠 담는 계획(크기를 쓰지 않았으면 [] — 멈춘 결과의 남은 크기),
   * sizeNames: 결과에 나온 크기의 탭 이름.
   * noCartParts: 끝난 때 보이는 수량 칸도 "장바구니 담기" 단추도 없음(접근 거부 화면 모양, design-v3 54.9)
   */
  | {
      v: 1;
      kind: "cart-outcome";
      runId: string;
      outcome: MobileCartOutcome;
      plan: SizeCount[];
      sizeNames: SizeName[];
      noCartParts: boolean;
    }
  /** 담기 웹뷰: 주입 코드 안의 예외 */
  | { v: 1; kind: "cart-error"; runId: string; message: string }
  /** 저장 웹뷰: 상품 화면의 주소 (상품 이름은 F3-51에서 더함) */
  | { v: 1; kind: "save-page"; href: string };

export type AppCommand =
  | {
      v: 1;
      cmd: "cart-run";
      runId: string;
      item: MobileCartItem;
      resume: MobileCartResume | null;
    }
  | { v: 1; cmd: "cart-stop"; runId: string };
