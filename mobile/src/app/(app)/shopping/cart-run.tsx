import { SafeAreaProvider } from "react-native-safe-area-context";
import { CartRunModal } from "../../../coupang-webview/cart-run-modal";

/**
 * 앱 웹뷰 "모두 담기" 담는 화면 (design-v3 54.4, 전체 화면 모달).
 * 안전 영역은 이 모달에서 다시 잰다 — 탭 화면의 안전 영역(아래 = 탭 바 높이)을 물려받지 않게 (stack-v2 E.15.18 (라)).
 */
export default function CartRunRoute() {
  return (
    <SafeAreaProvider>
      <CartRunModal />
    </SafeAreaProvider>
  );
}
