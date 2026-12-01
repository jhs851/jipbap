import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { cartTabRemoved } from "../src/background/cart-run.ts";
import { handleMessage } from "../src/background/handle-message.ts";
import {
  getActiveTabStatus,
  resetTabStatus,
  setTabMountStatus,
} from "../src/background/tab-status.ts";
import {
  clearToken,
  readToken,
  restrictTokenStorage,
} from "../src/background/token-store.ts";
import type { TabMessage } from "../src/messages.ts";

/**
 * 서비스 워커 (docs/stack-v2.md 쿠팡 확장 절 E.3).
 * - 콘텐츠 스크립트·팝업의 메시지를 받아 서버를 대신 부르고, 펼침 상태 등을 기억한다.
 * - 잠들었다 깨어나도 상태를 변수에 두지 않는다 (storage.session, src/background/panel-store.ts).
 */
export default defineBackground(() => {
  // 확장 토큰은 확장 자신의 화면만 읽는다 (docs/stack-v2.md E.12)
  void restrictTokenStorage();
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    handleMessage(message, sender, {
      baseUrl: import.meta.env.JIPBAP_API_BASE_URL,
      extensionVersion: browser.runtime.getManifest().version,
      extensionId: browser.runtime.id,
      fetch: (...args) => fetch(...args),
      auth: { readToken, signedOut: clearToken },
      setTabMountStatus,
      getActiveTabStatus,
      navigateTab: async (tabId, url) => {
        await browser.tabs.update(tabId, { url });
      },
      now: () => Date.now(),
      random: () => Math.random(),
    }).then(
      (result) => sendResponse(result),
      () => sendResponse(null),
    );
    // 비동기로 답한다. Promise를 돌려주는 방식은 Chrome 148부터라 `true`를 돌려준다 (Chrome 메시지 문서).
    return true;
  });

  // 목록이 붙은 쿠팡 탭에서는 팝업이 없어 이 이벤트가 온다: 목록을 펴고 접는다 (design-v2 20.2).
  browser.action.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;
    const message: TabMessage = { type: "toggleExpanded" };
    browser.tabs.sendMessage(tab.id, message).catch(() => {});
  });

  // 탭이 새 주소를 읽기 시작하면 그 탭의 끼워 넣기 결과를 지운다. 새 화면의 콘텐츠 스크립트가 다시 알린다.
  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === "loading") resetTabStatus(tabId).catch(() => {});
  });

  // "모두 담기"가 도는 탭을 닫으면 그 자리에서 멈춘다 (design-v2 20.13-3 "탭을 떠나면 멈춘다"). tabs 권한 없이 온다
  browser.tabs.onRemoved.addListener((tabId) => {
    cartTabRemoved(tabId, {
      navigateTab: async () => {},
      now: () => Date.now(),
      random: () => Math.random(),
    }).catch(() => {});
  });
});
