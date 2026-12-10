/**
 * 저장 웹뷰 주입 파일의 입구 (F3-46 3번, F3-51). 읽기만 한다 — 누르는 코드(순수 모듈의 담기·탭·묶음·덮개)를 가져오지 않는다
 * (팀 기본값 20, `build-inject.test.ts`가 지킨다). 생성 파일의 주소 가드를 지난 뒤(쿠팡 상품 화면)에만 돈다.
 *
 * 읽는 것은 탭 주소와 상품 이름뿐이다(F3-51 3번). 상품 이름은 담기 확인(F3-50)과 **같은 자리·같은 때**다
 * (Q-F50-1: 화면이 그려진 직후, 아무것도 누르기 전의 `h1.product-title`, `../mobile-cart/product-name.ts`).
 * - 문서가 열리면 h1이 나타날 때까지 잠깐 기다려(`SAVE_NAME_WAIT_MS`) 주소와 이름(못 읽으면 null)을 `save-page`로 한 번 보낸다.
 *   앱은 저장할 때 이 이름을 쓴다(사용자가 그 뒤 크기 탭을 바꿔도 로드 직후 이름).
 * - 앱이 `save-reread`를 보내면 지금 h1을 다시 읽어 `save-name`으로 답한다. 앱은 로드 직후 이름과 다르면 기록만 남긴다
 *   (실기기 확인용, 저장하는 이름은 바꾸지 않는다).
 */
import { readProductName } from "../mobile-cart/product-name.ts";
import type { PageMessage } from "./webview-messages.ts";

/** 상품 이름(h1)이 그려지기를 기다리는 시간과 간격 */
const SAVE_NAME_WAIT_MS = 5000;
const SAVE_NAME_POLL_MS = 200;

type Bridge = { postMessage: (data: string) => void };

const bridge = (window as Window & { ReactNativeWebView?: Bridge })
  .ReactNativeWebView;

function isRereadCommand(data: unknown): boolean {
  if (typeof data !== "string") return false;
  try {
    const value: unknown = JSON.parse(data);
    if (typeof value !== "object" || value === null) return false;
    const record = value as Record<string, unknown>;
    return record.v === 1 && record.cmd === "save-reread";
  } catch {
    return false;
  }
}

if (bridge && typeof bridge.postMessage === "function") {
  const send = (message: PageMessage) =>
    bridge.postMessage(JSON.stringify(message));
  const href = window.location.href;
  const startedAt = Date.now();
  const sendPage = () => {
    const productName = readProductName(document);
    if (productName === null && Date.now() - startedAt < SAVE_NAME_WAIT_MS) {
      window.setTimeout(sendPage, SAVE_NAME_POLL_MS);
      return;
    }
    send({ v: 1, kind: "save-page", href, productName });
  };
  sendPage();
  window.addEventListener("message", (event: MessageEvent) => {
    if (!isRereadCommand(event.data)) return;
    send({
      v: 1,
      kind: "save-name",
      href: window.location.href,
      productName: readProductName(document),
    });
  });
}
