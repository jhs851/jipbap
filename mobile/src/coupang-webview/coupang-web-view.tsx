import {
  CoupangNativeWebView,
  type CoupangWebViewProps,
} from "./coupang-native-web-view";
import { WebViewErrorBoundary } from "./web-view-error-boundary";

/**
 * 앱 안 쿠팡 웹뷰 (F3-46, 본체는 coupang-native-web-view.tsx). 오류 경계로 감싸 그리다 던지면
 * `onFailure({kind: "render-error"})`로 알린다 (F3-54 4번).
 */
export function CoupangWebView(props: CoupangWebViewProps) {
  const { onFailure } = props;
  return (
    <WebViewErrorBoundary onError={() => onFailure({ kind: "render-error" })}>
      <CoupangNativeWebView {...props} />
    </WebViewErrorBoundary>
  );
}
