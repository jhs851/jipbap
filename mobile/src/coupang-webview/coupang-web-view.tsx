import { logCancelledNavigation } from "./cancelled-navigation-log";
import {
  CoupangNativeWebView,
  type CoupangWebViewProps,
} from "./coupang-native-web-view";
import { WebViewErrorBoundary } from "./web-view-error-boundary";

/**
 * 앱 안 쿠팡 웹뷰 (F3-46, 본체는 coupang-native-web-view.tsx). 오류 경계로 감싸 그리다 던지면
 * `onFailure({kind: "render-error"})`로 알린다 (F3-54 4번).
 * 판정 표가 취소한 이동은 담기·저장·쿠팡 로그인 판 어느 웹뷰든 여기서 기록한다 (F3-46 4번, cancelled-navigation-log.ts).
 */
export function CoupangWebView(props: CoupangWebViewProps) {
  const { kind, onFailure, onCancelledNavigation } = props;
  return (
    <WebViewErrorBoundary onError={() => onFailure({ kind: "render-error" })}>
      <CoupangNativeWebView
        {...props}
        onCancelledNavigation={(url, decision) => {
          logCancelledNavigation(kind, url, decision);
          onCancelledNavigation?.(url, decision);
        }}
      />
    </WebViewErrorBoundary>
  );
}
