/**
 * 저장 웹뷰 주입 파일의 입구 (F3-46 3번, F3-51). 읽기만 한다 — 누르는 코드(순수 모듈의 담기·탭·묶음·덮개)를 가져오지 않는다
 * (팀 기본값 20, `build-inject.test.ts`가 지킨다). 상품 이름 읽기는 F3-51에서 더한다(F3-50의 이름 읽기를 쓴다).
 */
import type { PageMessage } from "./webview-messages.ts";

const bridge = (
  window as Window & {
    ReactNativeWebView?: { postMessage: (data: string) => void };
  }
).ReactNativeWebView;

if (bridge && typeof bridge.postMessage === "function") {
  const message: PageMessage = {
    v: 1,
    kind: "save-page",
    href: window.location.href,
  };
  bridge.postMessage(JSON.stringify(message));
}
