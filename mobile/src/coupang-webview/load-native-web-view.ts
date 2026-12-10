import type { WebView } from "react-native-webview";

/**
 * react-native-webview를 그릴 때 처음 불러온다 (F3-54 4·7번, docs/stack-v2.md E.15.17).
 * 이 라이브러리는 불러오는 순간 네이티브 모듈을 찾고(`TurboModuleRegistry.getEnforcing("RNCWebViewModule")`) 없으면 던진다.
 * 파일 맨 위에서 import하면 그 던짐이 화면 파일을 싣는 자리에서 나 경계가 잡지 못한다. 그래서 웹뷰를 그리는 순간에
 * 불러 `WebViewErrorBoundary` 안에서 던지게 한다 — 15/15 빌드에서 웹뷰가 어떻게 실패해도 그 회만 멈추고,
 * 웹뷰를 그리지 않는 사람(꺼진 사람·심사용 계정)은 이 라이브러리를 한 번도 불러오지 않는다.
 */
export function loadNativeWebView(): typeof WebView {
  const library: typeof import("react-native-webview") = require("react-native-webview");
  return library.WebView;
}
