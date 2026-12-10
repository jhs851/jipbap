/**
 * 저장 웹뷰 주입 파일의 입구 (F3-46 3번, F3-51, SB3-03 10번 2). 생성 파일의 주소 가드를 지난 뒤(쿠팡 상품 화면·검색 화면)에만 돈다.
 * 누르는 것은 "쿠팡앱으로 보기" 덮개 X 하나뿐이다(`../mobile-cart/close-app-banner.ts`, 담기와 같은 함수). 담기·탭·묶음·수량은
 * 가져오지 않는다(팀 기본값 20, `build-inject.test.ts`가 지킨다).
 *
 * - 덮개 X (상품·검색 화면, docs/stack-v2.md E.15.18): 문서가 열리면 `BANNER_WATCH_MS` 동안 덮개를 보고, 보이고 X가 하나면 `click()`
 *   **한 번**(문서 하나에 한 번까지). 좌표가 아니라 DOM의 단추를 부르므로 기기 위 레일이 X를 덮어도 닫힌다. 메시지는 보내지 않는다.
 * - 아래는 상품 화면에서만. 읽는 것은 탭 주소와 상품 이름뿐이다(F3-51 3번). 상품 이름은 담기 확인(F3-50)과 **같은 자리·같은 때**다
 *   (Q-F50-1: 화면이 그려진 직후, 아무것도 누르기 전의 `h1.product-title`, `../mobile-cart/product-name.ts`).
 *   - 문서가 열리면 h1이 나타날 때까지 잠깐 기다려(`SAVE_NAME_WAIT_MS`) 주소와 이름(못 읽으면 null)을 `save-page`로 한 번 보낸다.
 *     앱은 저장할 때 이 이름을 쓴다(사용자가 그 뒤 크기 탭을 바꿔도 로드 직후 이름).
 *   - 앱이 `save-reread`를 보내면 지금 h1을 다시 읽어 `save-name`으로 답한다. 앱은 로드 직후 이름과 다르면 기록만 남긴다
 *     (실기기 확인용, 저장하는 이름은 바꾸지 않는다).
 * 검색 화면에서는 아무 메시지도 보내지 않는다.
 */
import {
  findAppBannerClose,
  pressAppBannerClose,
} from "../mobile-cart/close-app-banner.ts";
import { readProductName } from "../mobile-cart/product-name.ts";
import { isCoupangProductPage } from "./product-page.ts";
import type { PageMessage } from "./webview-messages.ts";

/** 상품 이름(h1)이 그려지기를 기다리는 시간과 간격 */
const SAVE_NAME_WAIT_MS = 5000;
const SAVE_NAME_POLL_MS = 200;
/** "쿠팡앱으로 보기" 덮개가 뜨기를 지켜보는 시간과 간격 (뜨는 때는 미확인이라 문서가 열린 뒤 넉넉히) */
const BANNER_WATCH_MS = 10_000;
const BANNER_POLL_MS = 200;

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
  const openedAt = Date.now();
  // 덮개 X: 문서 하나에 한 번까지 (누른 뒤에는 다시 보지 않는다)
  const closeBannerOnce = () => {
    const found = findAppBannerClose(document);
    if (found !== null) {
      pressAppBannerClose(found);
      return;
    }
    if (Date.now() - openedAt < BANNER_WATCH_MS) {
      window.setTimeout(closeBannerOnce, BANNER_POLL_MS);
    }
  };
  closeBannerOnce();
}

if (
  bridge &&
  typeof bridge.postMessage === "function" &&
  isCoupangProductPage(window.location.href)
) {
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
