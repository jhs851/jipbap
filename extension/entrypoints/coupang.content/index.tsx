import { createRoot, type Root } from "react-dom/client";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { defineContentScript } from "wxt/utils/define-content-script";
import { startCartRunner } from "../../src/content/cart-runner.ts";
import panelCss from "../../src/content/panel.css?inline";
import { createRemountGuard } from "../../src/content/remount-guard.ts";
import { sendToBackground } from "../../src/content/send-to-background.ts";
import { shadowModeFor } from "../../src/content/shadow-mode.ts";
import { ShoppingOverlay } from "../../src/content/shopping-overlay.tsx";
import { isHiddenPage } from "../../src/coupang-pages.ts";
import connectCss from "../../src/ui/connect-form.css?inline";
import tokensCss from "../../src/ui/tokens.css?inline";

/**
 * 쿠팡 PC 페이지에 장보기 목록을 끼워 넣는다 (Q-EXT2, docs/stack-v2.md 쿠팡 확장 절 E.3, design-v2 20).
 *
 * - `body` 맨 끝에 `<jipbap-shopping>` 하나를 붙이고 그 안의 **닫힌 그림자 DOM**에 그린다 (E2E 빌드만 열림, shadow-mode.ts).
 *   쿠팡 CSS가 들어오지 않게 WXT가 `:host { all: initial }`을 넣고, 키 입력은 쿠팡으로 퍼지지 않게 막는다.
 * - CSS 주입은 `manual`: 우리 CSS는 문자열로 그림자 DOM 안에만 넣는다(`css` 옵션). 쿠팡 문서에는 넣지 않고
 *   web_accessible_resources도 만들지 않는다. 엄한 CSP(`default-src 'self'`) 가짜 페이지에서도 적용되는 것을 확인했다 (2026-11-30).
 * - 결제·로그인 화면(HIDDEN_PAGE_PREFIXES)에서는 붙이지 않는다. 주소만 바뀌는 이동(SPA)에서도 다시 판단한다.
 * - 쿠팡이 우리 요소를 지우면 다시 붙인다. 짧은 시간에 계속 지우면 손을 떼고 "붙이지 못함"을 알린다 (remount-guard.ts).
 * - 어느 경우든 쿠팡 페이지에 오류를 내지 않는다 (F2-28 6번). 실패는 잡아서 알리기만 한다.
 */
export default defineContentScript({
  // 장바구니는 별도 호스트다 (design-v2 20.1: 장바구니에도 보인다). 로그인·결제(login·checkout 호스트)는 넣지 않는다.
  matches: ["https://www.coupang.com/*", "https://cart.coupang.com/*"],
  runAt: "document_idle",
  cssInjectionMode: "manual",
  async main(ctx) {
    let ui: Awaited<ReturnType<typeof createShadowRootUi<Root>>>;
    try {
      ui = await createShadowRootUi<Root>(ctx, {
        name: "jipbap-shopping",
        mode: shadowModeFor(import.meta.env.MODE),
        position: "inline",
        anchor: "body",
        append: "last",
        isolateEvents: true,
        css: `${tokensCss}\n${panelCss}\n${connectCss}`,
        onMount(container) {
          const root = createRoot(container);
          root.render(<ShoppingOverlay />);
          return root;
        },
        onRemove(root) {
          root?.unmount();
        },
      });
    } catch {
      sendToBackground({ type: "reportMount", status: "failed" });
      return;
    }

    const guard = createRemountGuard(() => Date.now());
    let gaveUp = false;
    let observer: MutationObserver | null = null;

    function mount(): void {
      try {
        ui.mount();
        sendToBackground({ type: "reportMount", status: "mounted" });
      } catch {
        giveUp();
      }
    }

    function giveUp(): void {
      gaveUp = true;
      observer?.disconnect();
      try {
        ui.remove();
      } catch {
        // 이미 없으면 그대로 둔다
      }
      sendToBackground({ type: "reportMount", status: "failed" });
    }

    function hide(): void {
      observer?.disconnect();
      if (ui.shadowHost.isConnected) ui.remove();
      sendToBackground({ type: "reportMount", status: "hidden" });
    }

    function show(): void {
      if (gaveUp) return;
      if (document.body === null) {
        giveUp();
        return;
      }
      if (!ui.shadowHost.isConnected) mount();
      observer?.disconnect();
      observer = new MutationObserver(() => {
        if (gaveUp || ui.shadowHost.isConnected) return;
        if (guard.allow()) mount();
        else giveUp();
      });
      observer.observe(document.body, { childList: true });
    }

    function applyPage(): void {
      if (isHiddenPage(location.href)) hide();
      else show();
    }

    applyPage();
    // "모두 담기"(F2-41): 이 화면이 지금 품목의 상품 화면이면 한 품목을 한다. 화면마다 한 번 (목록을 다시 붙여도 다시 하지 않는다)
    if (!isHiddenPage(location.href)) startCartRunner();
    ctx.addEventListener(window, "wxt:locationchange", applyPage);
    ctx.onInvalidated(() => observer?.disconnect());
  },
});
