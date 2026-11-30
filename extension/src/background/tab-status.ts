/**
 * 쿠팡 탭마다 끼워 넣기 결과를 도구 막대 아이콘에 보인다 (design-v2 20.9, F2-28 6번).
 *
 * - 붙음: 아이콘을 누르면 목록을 펴고 접는다 (팝업 없음 → action.onClicked).
 * - 못 붙임: 아이콘에 `!` 배지, 누르면 팝업 "쿠팡 화면에 목록을 붙이지 못했습니다".
 * - 숨기는 화면(결제·로그인): 누르면 팝업 "이 화면에서는 목록을 숨깁니다".
 * - 쿠팡 탭인데 붙었다는 알림이 없음(확장을 켜기 전에 연 탭 등): 팝업 "이 탭을 새로 고쳐 주세요" (20.13-1 ①).
 * - 쿠팡이 아닌 탭: 팝업 "쿠팡에서 보입니다" (manifest의 기본 팝업).
 * 탭이 새 주소를 읽기 시작하면 기본으로 되돌린다.
 */
import { browser } from "wxt/browser";
import type {
  ActiveTabReply,
  ActiveTabStatus,
  MountStatus,
} from "../messages.ts";
import { readTabStatus, writeTabStatus } from "./panel-store.ts";

export const POPUP_PATH = "popup.html";
const COUPANG_ORIGIN = "https://www.coupang.com";
/** 목록이 붙는 쿠팡 탭의 출처: PC 쿠팡과 장바구니(별도 호스트, design-v2 20.1 "장바구니 등"). manifest matches와 같다 */
const COUPANG_TAB_ORIGINS = new Set([
  COUPANG_ORIGIN,
  "https://cart.coupang.com",
]);

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** 확장이 여는 주소로 받아 주는가 (서버가 준 검색·상품 주소. www만) */
export function isCoupangUrl(url: string | undefined): boolean {
  return url !== undefined && originOf(url) === COUPANG_ORIGIN;
}

/** 목록이 붙는 쿠팡 탭인가 (메시지를 받는 탭, 아이콘 안내) */
export function isCoupangTabUrl(url: string | undefined): boolean {
  if (url === undefined) return false;
  const origin = originOf(url);
  return origin !== null && COUPANG_TAB_ORIGINS.has(origin);
}

export async function setTabMountStatus(
  tabId: number,
  status: MountStatus,
): Promise<void> {
  await writeTabStatus(tabId, status);
  await browser.action.setPopup({
    tabId,
    popup: status === "mounted" ? "" : POPUP_PATH,
  });
  await browser.action.setBadgeText({
    tabId,
    text: status === "failed" ? "!" : "",
  });
}

export async function resetTabStatus(tabId: number): Promise<void> {
  await writeTabStatus(tabId, null);
  await browser.action.setPopup({ tabId, popup: POPUP_PATH });
  await browser.action.setBadgeText({ tabId, text: "" });
}

export function activeTabStatusOf(
  url: string | undefined,
  status: MountStatus | null,
): ActiveTabStatus {
  if (!isCoupangTabUrl(url)) return "not-coupang";
  if (status === "failed" || status === "hidden") return status;
  // 쿠팡 탭인데 목록이 붙었다는 알림이 없다: 확장을 켜기 전에 연 탭이거나 확장을 다시 읽어 들인 뒤의 탭
  // (콘텐츠 스크립트가 없다). 붙어 있으면 팝업이 비어 있어 이 창이 뜨지 않는다 (20.13-1 ①).
  return "needs-reload";
}

export async function getActiveTabStatus(): Promise<ActiveTabReply> {
  const [tab] = await browser.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  if (tab?.id === undefined) return { status: "not-coupang", tabId: null };
  return {
    status: activeTabStatusOf(tab.url, await readTabStatus(tab.id)),
    tabId: tab.id,
  };
}
