/**
 * 이 기기에 남은 앞 사람의 값을 지운다 (F3-01 5·6번: 로그아웃, 로그인 끝남, 계정 바꿈).
 * - 세션 값(Keychain), 마지막으로 안 상태, "온보딩 필요" 표시(34.3)
 * - 앱이 기억해 둔 값: 보던 주, 쿠팡 "열어봄", 건강 앱 연결의 기기 값(design-v3 51.5), 알림 앞 경고의 "나중에"(F3-58)
 * - 서버 데이터 캐시 (식단·장보기·레시피·설정)
 * - 위젯: "오늘 식단을 아직 받지 못했습니다"로 바꾼다 (다음 로그인 전까지 앞 사람의 식단이 보이지 않게)
 * - 예약해 둔 로컬 알림(평가 요청, 일요일 초안)을 모두 취소한다
 * - 앱 안 쿠팡 웹뷰의 웹사이트 데이터(쿠팡 로그인 쿠키 포함), 마지막으로 읽은 자동 담기 상태, 오늘 담은 기록 (F3-47 4번, 팀 기본값 14, 공통 사실 3).
 *   자동 담기가 꺼진 사람에게도 한다(design-v3 54.10). 기기 안의 일이라 인터넷이 없어도 된다(5번)
 * 다음 사람이 로그인하면 식단 화면·위젯·알림이 그 사람의 값으로 다시 만들어진다.
 */
import type { QueryClient } from "@tanstack/react-query";
import { clearCartedToday } from "../coupang-webview/carted-today-storage";
import { clearWebDataStore } from "../coupang-webview/clear-web-data-store";
import { clearLastAutoCartState } from "../coupang-webview/last-auto-cart-state";
import { clearHealthApp } from "../health-app/health-app-store";
import { TODAY_LINK } from "../navigation/plan-day-request";
import { cancelAllScheduledNotifications } from "../notifications/apply-scheduled-notifications";
import { clearPromptDeclined } from "../notifications/permission-prompt-storage";
import { clearOpenedCoupang } from "../shopping/opened-coupang-storage";
import { clearViewedWeek } from "../viewed-week/viewed-week-storage";
import { buildSignedOutTimeline } from "../widget/build-today-timeline";
import { pushTodayTimeline } from "../widget/push-today-timeline";
import { widgetPalette } from "../widget/widget-palette";
import { clearKnownStatus } from "./known-status-storage";
import { writeOnboardingNeeded } from "./onboarding-storage";
import { clearSessionStorage } from "./session-storage";

export async function clearLocalAccountData(
  queryClient: QueryClient,
): Promise<void> {
  await clearSessionStorage();
  clearKnownStatus();
  writeOnboardingNeeded(false);
  clearViewedWeek();
  clearOpenedCoupang();
  clearHealthApp();
  clearPromptDeclined();
  clearLastAutoCartState();
  clearCartedToday();
  queryClient.clear();
  pushTodayTimeline(
    buildSignedOutTimeline({
      now: new Date(),
      palette: widgetPalette,
      link: TODAY_LINK,
    }),
  );
  await cancelAllScheduledNotifications();
  await clearWebDataStore();
}
