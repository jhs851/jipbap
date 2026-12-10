import type { Ref } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color } from "../theme/tokens";
import type {
  CoupangWebViewHandle,
  WebViewFailure,
  WebViewNavigationState,
} from "./coupang-native-web-view";
import { CoupangSaveFailure } from "./coupang-save-failure";
import { CoupangWebView } from "./coupang-web-view";
import type { PageMessage } from "./page-message";
import type { SaveFailure } from "./use-coupang-save";

type CoupangSaveWebAreaProps = {
  web: { key: number; url: string };
  webViewRef: Ref<CoupangWebViewHandle>;
  failure: SaveFailure | null;
  /** 저장 중: 웹뷰 위 막음 층 (55.5 "저장 중", 54.7과 같은 층) */
  shielded: boolean;
  onNavigationState: (state: WebViewNavigationState) => void;
  onPageMessage: (message: PageMessage) => void;
  onFailure: (failure: WebViewFailure) => void;
  onFailureAction: () => void;
};

/**
 * 저장 화면의 웹뷰 자리 (design-v3 55.3 "웹뷰"): 사용자가 직접 누르는 쿠팡 웹뷰(읽기만 하는 주입 파일).
 * 열리지 않거나 인터넷이 없으면 그 자리가 오류 화면이 된다(55.6).
 * 좌우 안전 영역만큼 비운다 — iPhone Duo 바깥 화면의 오른쪽 레일(안전 영역 오른쪽 84, design-v2 1.16)이 쿠팡 화면을 덮지 않게(SB3-03 10번 2).
 */
export function CoupangSaveWebArea({
  web,
  webViewRef,
  failure,
  shielded,
  onNavigationState,
  onPageMessage,
  onFailure,
  onFailureAction,
}: CoupangSaveWebAreaProps) {
  const insets = useSafeAreaInsets();
  if (failure !== null) {
    return <CoupangSaveFailure failure={failure} onAction={onFailureAction} />;
  }
  return (
    <View
      testID="coupang-save-web-area"
      style={[
        styles.area,
        {
          backgroundColor: color.light.surface,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <CoupangWebView
        key={web.key}
        ref={webViewRef}
        kind="save"
        url={web.url}
        messageSource={SAVE_SOURCE}
        onPageMessage={onPageMessage}
        onFailure={onFailure}
        onNavigationState={onNavigationState}
        style={[styles.webView, { backgroundColor: color.light.surface }]}
      />
      {shielded && (
        <View
          testID="coupang-save-shield"
          style={StyleSheet.absoluteFill}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
        />
      )}
    </View>
  );
}

const SAVE_SOURCE = { kind: "save" } as const;

const styles = StyleSheet.create({
  area: { flex: 1 },
  webView: { flex: 1 },
});
