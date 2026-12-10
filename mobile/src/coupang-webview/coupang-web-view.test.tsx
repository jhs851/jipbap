import { render } from "@testing-library/react-native";
import { createRef } from "react";
import { Linking } from "react-native";
import { createOnShouldStartLoadWithRequest } from "react-native-webview/lib/WebViewShared";
import type { CoupangWebViewHandle } from "./coupang-native-web-view";
import { CoupangWebView } from "./coupang-web-view";
import { CART_INJECT_SOURCE } from "./generated/cart-inject";
import { SAVE_INJECT_SOURCE } from "./generated/save-inject";

type Props = Record<string, unknown>;

/** 네이티브 웹뷰 대신 받은 prop을 남기는 대역 (앱 밖 확인 ㉮, 공통 사실 10) */
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  const state = {
    props: null as Props | null,
    injected: [] as string[],
    posted: [] as string[],
  };
  function WebView({ ref, ...props }: Props & { ref?: unknown }) {
    state.props = props;
    React.useImperativeHandle(ref, () => ({
      injectJavaScript: (code: string) => state.injected.push(code),
      postMessage: (message: string) => state.posted.push(message),
    }));
    return <View testID="coupang-web-view" />;
  }
  return { __state: state, WebView };
});

const mock = jest.requireMock("react-native-webview").__state as {
  props: Props;
  injected: string[];
  posted: string[];
};

const PRODUCT = "https://www.coupang.com/vp/products/7311127161";

async function renderView(kind: "cart" | "save" = "cart") {
  const handlers = {
    onPageMessage: jest.fn(),
    onCancelledNavigation: jest.fn(),
    onFailure: jest.fn(),
  };
  const ref = createRef<CoupangWebViewHandle>();
  await render(
    <CoupangWebView
      kind={kind}
      url={PRODUCT}
      messageSource={
        kind === "cart"
          ? { kind: "cart", productId: "7311127161" }
          : { kind: "save" }
      }
      ref={ref}
      {...handlers}
    />,
  );
  return { handlers, ref };
}

const shouldStart = (url: string, isTopFrame = true) =>
  (mock.props.onShouldStartLoadWithRequest as (e: unknown) => boolean)({
    url,
    isTopFrame,
    navigationType: "other",
  });

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  mock.injected.length = 0;
  mock.posted.length = 0;
});

describe("F3-46 9번·5번: 웹뷰 설정", () => {
  it("정한 값만 주고 사용자 에이전트·쿠키 공유·incognito는 주지 않는다", async () => {
    await renderView();
    expect(mock.props).toMatchObject({
      source: { uri: PRODUCT },
      originWhitelist: ["*"],
      autoManageStatusBarEnabled: false,
      allowsLinkPreview: false,
      webviewDebuggingEnabled: true, // jest는 __DEV__
    });
    for (const absent of [
      "userAgent",
      "applicationNameForUserAgent",
      "sharedCookiesEnabled",
      "incognito",
      "injectedJavaScriptForMainFrameOnly",
      "injectedJavaScriptBeforeContentLoaded",
      "onOpenWindow",
      "javaScriptCanOpenWindowsAutomatically",
      "setSupportMultipleWindows",
      "cacheEnabled",
    ]) {
      expect(mock.props).not.toHaveProperty(absent);
    }
  });

  it("새 창 요청(쿠팡 검색 결과 누름의 window.open): onOpenWindow를 주지 않아 라이브러리가 같은 웹뷰로 싣고, 그 주소도 판정 표를 거친다", async () => {
    await renderView();
    // 14.0.1 iOS: onOpenWindow가 없으면 createWebViewWithConfiguration이 같은 웹뷰에 loadRequest → 그 이동이 onShouldStartLoadWithRequest로 온다
    expect(mock.props.onOpenWindow).toBeUndefined();
    expect(
      shouldStart(
        "https://www.coupang.com/vp/products/1271064981?itemId=2743467546&q=%EA%B3%84%EB%9E%80&sourceType=search",
      ),
    ).toBe(true);
    expect(shouldStart("https://evil.example/y")).toBe(false);
    expect(shouldStart("coupang://cart")).toBe(false);
  });

  it("F3-46 3번: 담기 웹뷰는 담기 주입 파일, 저장 웹뷰는 읽기 주입 파일을 넣는다", async () => {
    await renderView("cart");
    expect(mock.props.injectedJavaScript).toBe(CART_INJECT_SOURCE);
    await renderView("save");
    expect(mock.props.injectedJavaScript).toBe(SAVE_INJECT_SOURCE);
  });
});

describe("F3-46 4번: 이동 판정이 웹뷰에 그대로 걸린다", () => {
  it("BUG-RA-2: 취소한 이동은 부르는 화면이 따로 넘기지 않아도 기기 기록에 남는다 (주소 원문 없이)", async () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => {});
    const { handlers } = await renderView("save");
    expect(shouldStart("https://captcha.example.com/v?token=abc")).toBe(false);
    expect(info).toHaveBeenCalledWith(
      "[coupang-webview] 이동 취소",
      '{"web":"save","reason":"outside-coupang","scheme":"https","host":"captcha.example.com","opened":false}',
    );
    expect(JSON.stringify(info.mock.calls)).not.toContain("token");
    // 부르는 쪽에 넘긴 것도 그대로 불린다
    expect(handlers.onCancelledNavigation).toHaveBeenCalledWith(
      "https://captcha.example.com/v?token=abc",
      { kind: "cancel", reason: "outside-coupang" },
    );
    info.mockClear();
    expect(shouldStart(PRODUCT)).toBe(true);
    expect(info).not.toHaveBeenCalled();
  });

  it("coupang:// 은 취소·기록하고, 쿠팡 상품 화면은 연다", async () => {
    const { handlers } = await renderView();
    expect(shouldStart("coupang://cart_from_mweb?x=1")).toBe(false);
    expect(handlers.onCancelledNavigation).toHaveBeenCalledWith(
      "coupang://cart_from_mweb?x=1",
      { kind: "cancel", reason: "coupang-app-scheme" },
    );
    expect(shouldStart("coupang://cart", false)).toBe(false);
    expect(shouldStart(PRODUCT)).toBe(true);
    expect(mock.injected).toEqual([]);
  });

  it("applink는 취소하고 쿠팡 fallbackUrl만 웹뷰에서 연다", async () => {
    await renderView();
    expect(
      shouldStart(
        "https://applink.coupang.com/open?page=coupang%3A%2F%2Fhome&fallbackUrl=https%3A%2F%2Fwww.coupang.com%2F",
      ),
    ).toBe(false);
    expect(mock.injected).toEqual([
      'window.location.href = "https://www.coupang.com/"; true;',
    ]);
    expect(
      shouldStart(
        "https://applink.coupang.com/open?fallbackUrl=https%3A%2F%2Fevil.example%2F",
      ),
    ).toBe(false);
    expect(mock.injected).toHaveLength(1);
  });

  it("쿠팡 밖 메인 프레임·다른 앱 스킴은 취소, 쿠팡 결제 화면은 막지 않는다 (397행 ③·398행)", async () => {
    await renderView("save");
    expect(shouldStart("https://pay.card-company.example/")).toBe(false);
    expect(shouldStart("ispmobile://pay")).toBe(false);
    expect(shouldStart("https://checkout.coupang.com/order")).toBe(true);
    expect(shouldStart("https://cart.coupang.com/cartView.pang")).toBe(true);
  });

  it("originWhitelist ['*']면 라이브러리가 coupang:// 을 Linking으로 열지 않고 우리 판정에 묻는다 (라이브러리 JS 그대로)", async () => {
    const canOpen = jest.spyOn(Linking, "canOpenURL");
    const open = jest.spyOn(Linking, "openURL");
    await renderView();
    const loadRequest = jest.fn();
    const ours = mock.props.onShouldStartLoadWithRequest as (
      e: unknown,
    ) => boolean;
    const libraryHandler = createOnShouldStartLoadWithRequest(
      loadRequest,
      mock.props.originWhitelist as string[],
      ours as never,
    );
    for (const url of [
      "coupang://cart_from_mweb?x=1",
      "ispmobile://pay",
      "https://applink.coupang.com/open?x=1",
    ]) {
      libraryHandler({
        nativeEvent: { url, lockIdentifier: 7, isTopFrame: true },
      } as never);
    }
    libraryHandler({
      nativeEvent: { url: PRODUCT, lockIdentifier: 8, isTopFrame: true },
    } as never);
    expect(canOpen).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(loadRequest.mock.calls).toEqual([
      [false, "coupang://cart_from_mweb?x=1", 7],
      [false, "ispmobile://pay", 7],
      [false, "https://applink.coupang.com/open?x=1", 7],
      [true, PRODUCT, 8],
    ]);
  });

  it("(대조) 기본 originWhitelist였다면 coupang:// 은 우리 판정을 거치지 않고 Linking으로 간다", async () => {
    const canOpen = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(false);
    const ours = jest.fn(() => false);
    const libraryHandler = createOnShouldStartLoadWithRequest(
      jest.fn(),
      ["http://*", "https://*"],
      ours,
    );
    libraryHandler({
      nativeEvent: { url: "coupang://cart", lockIdentifier: 1 },
    } as never);
    expect(canOpen).toHaveBeenCalledWith("coupang://cart");
    expect(ours).not.toHaveBeenCalled();
  });
});

describe("F3-46 3번: 메시지는 검사를 지난 것만 넘긴다", () => {
  const send = (data: string, url: string) =>
    (mock.props.onMessage as (e: unknown) => void)({
      nativeEvent: { data, url },
    });

  it("상품 화면의 맞는 메시지는 넘기고, 다른 프레임·모양은 버린다", async () => {
    const { handlers } = await renderView();
    const ready = JSON.stringify({ v: 1, kind: "cart-ready", href: PRODUCT });
    send(ready, PRODUCT);
    send(ready, "https://login.coupang.com/login/login.pang");
    send(JSON.stringify({ v: 1, kind: "press", selector: "#x" }), PRODUCT);
    expect(handlers.onPageMessage).toHaveBeenCalledTimes(1);
    expect(handlers.onPageMessage).toHaveBeenCalledWith({
      v: 1,
      kind: "cart-ready",
      href: PRODUCT,
    });
  });

  it("앱의 명령은 ref의 postMessage로 간다", async () => {
    const { ref } = await renderView();
    ref.current?.postMessage('{"v":1,"cmd":"cart-stop","runId":"r"}');
    expect(mock.posted).toEqual(['{"v":1,"cmd":"cart-stop","runId":"r"}']);
  });
});

describe("F3-54 4번 바탕: 웹뷰 실패는 앱에 알린다", () => {
  it("불러오기 실패·내용 프로세스 끝남", async () => {
    const { handlers } = await renderView();
    (mock.props.onError as (e: unknown) => void)({
      nativeEvent: { description: "offline", url: "", code: -1009 },
    });
    (mock.props.onContentProcessDidTerminate as () => void)();
    expect(handlers.onFailure.mock.calls).toEqual([
      [
        {
          kind: "load-error",
          url: PRODUCT,
          description: "offline",
          code: -1009,
        },
      ],
      [{ kind: "process-terminated" }],
    ]);
  });
});
