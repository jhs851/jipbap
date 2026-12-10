import { type Ref, useImperativeHandle, useRef } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import type { WebView, WebViewMessageEvent } from "react-native-webview";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";
import { CART_INJECT_SOURCE } from "./generated/cart-inject";
import { SAVE_INJECT_SOURCE } from "./generated/save-inject";
import { loadNativeWebView } from "./load-native-web-view";
import {
  decideNavigation,
  type NavigationDecision,
} from "./navigation-decision";
import {
  acceptPageMessage,
  type MessageSource,
  type PageMessage,
} from "./page-message";

/** 웹뷰가 더는 쓸 수 없게 된 까닭 (F3-54 4번: 인터넷 없음 빼고는 모두 "쿠팡 화면을 열지 못했습니다") */
export type WebViewFailure =
  | {
      kind: "load-error";
      url: string;
      description: string;
      /** NSURLError 번호 (-1009 = 인터넷 연결 없음) */
      code: number;
    }
  | { kind: "process-terminated" }
  /** 그리다 던짐 — 라이브러리를 불러오지 못함 포함 (web-view-error-boundary.tsx) */
  | { kind: "render-error" }
  /** 정해진 시간 안에 웹뷰가 아무 알림도 주지 않음 (부르는 쪽이 판단, 저장 화면) */
  | { kind: "no-response" };

export type CoupangWebViewHandle = {
  /** 앱 → 주입 코드 명령 (JSON 문자열, extension/src/webview/webview-messages.ts AppCommand) */
  postMessage: (message: string) => void;
  /** 한 화면 뒤로 (저장 화면 머리의 `chevron.left`, design-v3 55.3) */
  goBack: () => void;
  /** 지금 화면을 다시 불러옴 (저장 화면의 "새로 고치기", 55.4) */
  reload: () => void;
};

/** 웹뷰의 이동 상태 (라이브러리 onNavigationStateChange 그대로의 세 값) */
export type WebViewNavigationState = {
  url: string;
  loading: boolean;
  canGoBack: boolean;
};

export type CoupangWebViewProps = {
  /** 담기 웹뷰는 담기 주입 파일, 저장 웹뷰는 읽기만 하는 주입 파일. 웹뷰를 만들 때 정하고 바꾸지 않는다(#4083) */
  kind: "cart" | "save";
  /** 처음 여는 주소 */
  url: string;
  /** 어느 프레임의 메시지를 받을지 (담기는 지금 품목의 상품 번호) */
  messageSource: MessageSource;
  onPageMessage: (message: PageMessage) => void;
  /** 판정 표가 취소한 이동 (기록용, F3-46 4번) */
  onCancelledNavigation?: (url: string, decision: NavigationDecision) => void;
  onFailure: (failure: WebViewFailure) => void;
  /** 주소가 바뀜 (문서를 새로 싣거나 주소만 바꾼 이동 모두 — 라이브러리 history 알림 포함) */
  onUrlChange?: (url: string) => void;
  /** 이동 상태 (싣는 중·뒤로 갈 수 있음 포함, 저장 화면 55.3·55.4) */
  onNavigationState?: (state: WebViewNavigationState) => void;
  ref?: Ref<CoupangWebViewHandle>;
  style?: StyleProp<ViewStyle>;
};

const INJECT_SOURCES = {
  cart: CART_INJECT_SOURCE,
  save: SAVE_INJECT_SOURCE,
} as const;

/**
 * 앱 안 쿠팡 웹뷰의 본체 (F3-46, docs/stack-v2.md E.15.2·E.15.7, decisions 399행).
 *
 * - 집밥 코드: `injectedJavaScript`로 모든 메인 프레임 문서 끝에(iframe 제외, 기본 `injectedJavaScriptForMainFrameOnly`),
 *   페이지 공간에서 돈다. 코드 맨 앞의 주소 가드가 상품 화면이 아니면 바로 끝낸다(Q-W3 B).
 * - 이동: `originWhitelist={["*"]}`로 모든 이동이 라이브러리의 `Linking.openURL`을 거치지 않고 판정 표(navigation-decision.ts)에 온다.
 * - 새 창 요청(`target=_blank`·`window.open` — 실제 쿠팡은 검색 결과를 누르면 window.open을 보낸다): `onOpenWindow`를 주지 않는다.
 *   14.0.1 iOS는 그러면 새 웹뷰를 만들지 않고 같은 웹뷰에 싣고, 그 이동도 판정 표를 거친다(E.15.9).
 * - 메시지: 상품 화면 프레임의 zod 검사를 지난 것만 넘긴다(page-message.ts). 메시지로는 표시만 한다(Q-W2 A).
 * - 설정: 사용자 에이전트·쿠키 공유·incognito를 주지 않는다(기본 영구 저장소, F3-46 5번). 상태 막대 되돌림(#4088) 끔,
 *   링크 미리 보기 끔, 개발 빌드에서만 Safari 웹 속성 보기.
 */
export function CoupangNativeWebView({
  kind,
  url,
  messageSource,
  onPageMessage,
  onCancelledNavigation,
  onFailure,
  onUrlChange,
  onNavigationState,
  ref,
  style,
}: CoupangWebViewProps) {
  const NativeWebView = loadNativeWebView();
  const webView = useRef<WebView<object> | null>(null);
  useImperativeHandle(ref, () => ({
    postMessage: (message) => webView.current?.postMessage(message),
    goBack: () => webView.current?.goBack(),
    reload: () => webView.current?.reload(),
  }));

  const handleShouldStart = (request: ShouldStartLoadRequest): boolean => {
    const decision = decideNavigation({
      url: request.url,
      isTopFrame: request.isTopFrame,
    });
    if (decision.kind === "allow") return true;
    onCancelledNavigation?.(request.url, decision);
    if (decision.open !== undefined) {
      webView.current?.injectJavaScript(
        `window.location.href = ${JSON.stringify(decision.open)}; true;`,
      );
    }
    return false;
  };

  const handleMessage = (event: WebViewMessageEvent) => {
    const message = acceptPageMessage(
      { data: event.nativeEvent.data, url: event.nativeEvent.url },
      messageSource,
    );
    if (message !== null) onPageMessage(message);
  };

  return (
    <NativeWebView
      ref={webView}
      style={style}
      source={{ uri: url }}
      originWhitelist={["*"]}
      injectedJavaScript={INJECT_SOURCES[kind]}
      onShouldStartLoadWithRequest={handleShouldStart}
      onMessage={handleMessage}
      onNavigationStateChange={(state) => {
        onUrlChange?.(state.url);
        onNavigationState?.({
          url: state.url,
          loading: state.loading,
          canGoBack: state.canGoBack,
        });
      }}
      onError={(event) =>
        onFailure({
          kind: "load-error",
          url,
          description: event.nativeEvent.description,
          code: event.nativeEvent.code,
        })
      }
      onContentProcessDidTerminate={() =>
        onFailure({ kind: "process-terminated" })
      }
      renderError={() => <></>}
      autoManageStatusBarEnabled={false}
      allowsLinkPreview={false}
      webviewDebuggingEnabled={__DEV__}
    />
  );
}
