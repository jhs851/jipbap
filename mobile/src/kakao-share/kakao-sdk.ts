import type { KakaoFeedTemplate } from "@react-native-kakao/share";
import { nativeAvailability } from "../ui/native-availability";

/**
 * 카카오 SDK로 피드 카드를 공유한다 (design-v3 62.7).
 * 카카오톡이 있으면 카카오톡의 공유 대상 선택 화면을, 없으면 SDK가 웹 공유 주소를 앱 안 브라우저로 연다.
 * 결과(보냄·취소)는 돌아오지 않는다. 실패하면 예외를 던진다.
 *
 * 카카오 모듈은 처음 불러올 때 네이티브 모듈을 찾고(`TurboModuleRegistry.getEnforcing`) 없으면 던진다.
 * 그래서 누른 때에만 불러온다. 또 Metro는 불러오다 난 예외를 try/catch와 상관없이 앱 전체 오류로 올리므로
 * (metro-runtime guardedLoadModule), 네이티브가 없는 앱(기존 빌드)에서는 불러오기 전에 멈추고 실패로 돌려준다.
 */
export async function shareFeedWithKakao(
  appKey: string,
  template: KakaoFeedTemplate,
): Promise<void> {
  if (!nativeAvailability.kakaoShare) {
    throw new Error("이 빌드에 카카오 네이티브 모듈이 없습니다");
  }
  // 정적 import는 앱을 켤 때 모듈을 평가하므로 쓰지 않는다. 동적 import()는 jest가 돌리지 못해 require로 둔다
  const { initializeKakaoSDK } =
    require("@react-native-kakao/core") as typeof import("@react-native-kakao/core");
  const { shareFeedTemplate } =
    require("@react-native-kakao/share") as typeof import("@react-native-kakao/share");
  // 누를 때마다 초기화한다. 같은 키로 다시 부르면 SDK가 값만 다시 둔다(가벼움). 한 번 실패한 초기화가 남지 않는다
  await initializeKakaoSDK(appKey);
  await shareFeedTemplate({ template });
}
