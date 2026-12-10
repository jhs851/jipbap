import { SafeAreaProvider } from "react-native-safe-area-context";
import { CoupangSaveModal } from "../../../coupang-webview/coupang-save-modal";

/**
 * 앱 웹뷰 쿠팡 상품 저장 화면 (design-v3 55.3, 전체 화면 모달).
 * 안전 영역은 이 모달에서 다시 잰다: 장보기 탭 안의 경로라 그대로 두면 탭 화면의 안전 영역(아래 = 탭 바 높이)을 물려받아
 * 아래 판 밑이 탭 바만큼 더 비었다(15/15 실기기, stack-v2 E.15.18 (라)).
 */
export default function CoupangSaveRoute() {
  return (
    <SafeAreaProvider>
      <CoupangSaveModal />
    </SafeAreaProvider>
  );
}
