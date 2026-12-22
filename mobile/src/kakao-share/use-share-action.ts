import { getNetworkStateAsync } from "expo-network";
import { useRef } from "react";
import { usePlanNotices } from "../plan/plan-notices-context";
import { haptic } from "../theme/tokens";
import { feedTemplateOf } from "./feed-template";
import { kakaoAppKey } from "./kakao-app-key";
import { shareFeedWithKakao } from "./kakao-sdk";
import type { ShareCard } from "./now-meal-share";
import { SHARE_FAILED, SHARE_OFFLINE } from "./share-messages";

/**
 * 공유 항목을 눌렀을 때 (design-v3 62.7).
 * - 보냄·취소는 앱이 알 수 없어 아무것도 알리지 않는다 (완료 알림·진동 없음)
 * - 아이폰이 인터넷이 없다고 알려 주면 SDK를 부르지 않고 알림 줄 "인터넷 없음"
 * - 그 밖의 실패는 알림 줄 "열지 못함". 둘 다 진동 error
 * - 부르는 동안 다시 누르면 무시한다 (두 번 열리지 않게)
 */
export function useShareAction(weekStart: string): (card: ShareCard) => void {
  const notices = usePlanNotices();
  const pending = useRef(false);

  function fail(text: string) {
    notices.setWeekNotice(weekStart, { kind: "failure", text });
    haptic.error();
  }

  async function share(card: ShareCard) {
    const appKey = kakaoAppKey();
    if (pending.current || appKey === null) return;
    pending.current = true;
    // 다음 동작을 하면 이전 알림을 지운다 (v2 1.11)
    notices.clearNotices();
    try {
      const network = await getNetworkStateAsync().catch(() => null);
      if (network?.isConnected === false) return fail(SHARE_OFFLINE);
      await shareFeedWithKakao(appKey, feedTemplateOf(card));
    } catch {
      fail(SHARE_FAILED);
    } finally {
      pending.current = false;
    }
  }

  return (card) => {
    void share(card);
  };
}
