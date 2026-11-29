/**
 * 쿠팡 탭마다 끼워 넣기 결과를 도구 막대 아이콘에 보인다 (design-v2 20.9, F2-28 6번).
 *
 * - 붙음: 아이콘을 누르면 목록을 펴고 접는다 (팝업 없음 → action.onClicked).
 * - 못 붙임: 아이콘에 `!` 배지, 누르면 팝업 "쿠팡 화면에 목록을 붙이지 못했습니다".
 * - 숨기는 화면(결제·로그인): 누르면 팝업 "이 화면에서는 목록을 숨깁니다".
 * - 그 밖(쿠팡이 아닌 탭, 아직 모름): 누르면 팝업 "쿠팡에서 보입니다" (manifest의 기본 팝업).
 * 탭이 새 주소를 읽기 시작하면 기본으로 되돌린다.
 */
import { browser } from "wxt/browser";
import type { ActiveTabStatus, MountStatus } from "../messages.ts";
import { readTabStatus, writeTabStatus } from "./panel-store.ts";

export const POPUP_PATH = "popup.html";
const COUPANG_ORIGIN = "https://www.coupang.com";

export function isCoupangUrl(url: string | undefined): boolean {
  if (url === undefined) return false;
  try {
    return new URL(url).origin === COUPANG_ORIGIN;
  } catch {
    return false;
  }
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
  if (!isCoupangUrl(url)) return "not-coupang";
  if (status === "failed" || status === "hidden") return status;
  // 쿠팡 탭인데 아직 붙기 전이거나, 확장을 설치하기 전에 연 탭(콘텐츠 스크립트가 없음)이다.
  // 명세(20.9)에 따로 없어 "쿠팡에서 보입니다"(쿠팡 열기)로 안내한다.
  return "not-coupang";
}

export async function getActiveTabStatus(): Promise<ActiveTabStatus> {
  const [tab] = await browser.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  if (tab?.id === undefined) return "not-coupang";
  return activeTabStatusOf(tab.url, await readTabStatus(tab.id));
}
