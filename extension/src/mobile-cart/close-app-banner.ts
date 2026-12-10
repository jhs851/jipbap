/**
 * "쿠팡앱으로 보기" 전체 화면 덮개의 X 닫기 (F3-40 8번, decisions 383행 ⑦, stack-v2 E.14.8 (라)(자)).
 * 운반 층과 상관없는 순수 모듈이다. 쿠팡을 누르는 함수는 pressAppBannerClose 하나이고(src/no-page-clicks.test.ts),
 * 부르는 곳은 둘이다: "모두 담기"의 한 품목(mobile-cart-step.ts, 한 품목에 한 번까지)과 앱 저장 웹뷰 입구
 * (src/webview/save-entry.ts, 상품·검색 문서 하나에 한 번까지, SB3-03 10번 2 · stack-v2 E.15.18).
 *
 * - 누르는 것: `#fullBanner button.close-banner-icon-button` **하나만**. 글자·aria-label이 없어 클래스로만 찾고, `#fullBanner` 아래로 묶는다.
 *   덮개 안의 "쿠팡앱으로 보기" 그림 링크, 상품 화면의 "앱 열기" 띠, "앱 설치하기" 알림은 찾지도 누르지도 않는다(앱 주소 이동이 일어날 수 있다).
 * - 덮개가 보일 때만: `#fullBanner`가 있고 보이고(checkVisibility + 크기 0 아님), 그 안의 X 단추가 정확히 하나이고 보이고 disabled가 아님.
 *   class의 `show`나 style은 보지 않는다(쿠팡이 바꿀 수 있는 표시).
 * - 진짜 button이라 `click()` 한 번(장바구니 담기와 같은 방식).
 * - 닫히지 않아도, X를 못 찾아도 실패가 아니다 — 덮개는 값 넣기·`click()`을 막지 않는다(E.14.8 (라)).
 */
import { isShown } from "./visible-quantity.ts";

export const APP_BANNER_SELECTOR = "#fullBanner";
export const APP_BANNER_CLOSE_SELECTOR =
  "#fullBanner button.close-banner-icon-button";
const STEP_MS = 100;

/** 덮개가 지금 보이나 */
export function isAppBannerShown(root: ParentNode): boolean {
  const banner = root.querySelector(APP_BANNER_SELECTOR);
  return banner !== null && isShown(banner);
}

export type AppBannerClose = { kind: "one"; button: HTMLButtonElement };

/** 덮개가 보이고 그 안의 X가 정확히 하나·보임·누를 수 있음일 때만 그 X. 아니면 null */
export function findAppBannerClose(root: ParentNode): AppBannerClose | null {
  if (!isAppBannerShown(root)) return null;
  const buttons = Array.from(
    root.querySelectorAll<HTMLButtonElement>(APP_BANNER_CLOSE_SELECTOR),
  );
  const [button] = buttons;
  if (buttons.length !== 1 || button === undefined) return null;
  if (button.disabled || !isShown(button)) return null;
  return { kind: "one", button };
}

/** 쿠팡의 덮개 X를 누르는 유일한 곳. findAppBannerClose가 고른 X만 받는다 */
export function pressAppBannerClose(found: AppBannerClose): void {
  found.button.click();
}

/** 누른 뒤 덮개가 안 보이게 됐는지 짧게 본다. 닫혔으면 true (닫히지 않아도 부르는 쪽은 그대로 이어 간다) */
export async function waitAppBannerHidden(
  root: ParentNode,
  options: { timeoutMs: number; wait: (ms: number) => Promise<void> },
): Promise<boolean> {
  for (let waited = 0; waited < options.timeoutMs; waited += STEP_MS) {
    if (!isAppBannerShown(root)) return true;
    await options.wait(STEP_MS);
  }
  return !isAppBannerShown(root);
}
