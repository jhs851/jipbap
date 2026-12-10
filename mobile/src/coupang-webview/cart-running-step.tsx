import type { Ref } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color } from "../theme/tokens";
import { CartProgressPanel } from "./cart-progress-panel";
import type { CartRunItem } from "./cart-run-model";
import type {
  CoupangWebViewHandle,
  WebViewFailure,
} from "./coupang-native-web-view";
import { CoupangWebView } from "./coupang-web-view";
import type { MessageSource, PageMessage } from "./page-message";

type CartRunningStepProps = {
  webView: {
    key: string;
    url: string;
    messageSource: MessageSource;
    ref: Ref<CoupangWebViewHandle>;
    onPageMessage: (message: PageMessage) => void;
    onUrlChange: (url: string) => void;
    onFailure: (failure: WebViewFailure) => void;
  };
  ordinal: number;
  total: number;
  item: CartRunItem;
  stopping: boolean;
  onStop: () => void;
};

/**
 * ③ 담는 동안 (design-v3 54.7): 웹뷰를 보이되 누를 수 없게 투명한 막음 층을 덮는다(손가락·스크롤을 받지 않고,
 * VoiceOver에서도 웹뷰 내용을 숨긴다 — 54.11). 웹뷰 바깥 바탕은 화면 모드와 상관없이 `color.light.surface`(design-v3 54.4·54.12, 투명 바탕 #3994).
 * 웹뷰 자리는 좌우 안전 영역만큼 비운다(Duo 레일, design-v2 1.16, SB3-03 10번 2).
 */
export function CartRunningStep({
  webView,
  ordinal,
  total,
  item,
  stopping,
  onStop,
}: CartRunningStepProps) {
  const insets = useSafeAreaInsets();
  const { key, ...props } = webView;
  return (
    <>
      <View
        testID="cart-run-web-area"
        style={[
          styles.area,
          {
            backgroundColor: color.light.surface,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <CoupangWebView
          key={key}
          kind="cart"
          {...props}
          style={[styles.webView, { backgroundColor: color.light.surface }]}
        />
        <View
          testID="cart-run-shield"
          style={StyleSheet.absoluteFill}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
        />
      </View>
      <CartProgressPanel
        ordinal={ordinal}
        total={total}
        item={item}
        stopping={stopping}
        onStop={onStop}
      />
    </>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1 },
  webView: { flex: 1 },
});
