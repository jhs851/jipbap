import { render, screen } from "@testing-library/react-native";
import { createRef } from "react";
import { StyleSheet } from "react-native";
import { CartRunHeader } from "./cart-run-header";
import { CartRunningStep } from "./cart-running-step";
import type { CoupangWebViewHandle } from "./coupang-native-web-view";
import { CoupangSaveWebArea } from "./coupang-save-web-area";
import { CoupangSignInStep } from "./coupang-sign-in-step";

/**
 * SB3-03 10번 2 (15/15 실기기): iPhone Duo 바깥 화면의 오른쪽 레일이 쿠팡 웹뷰(덮개 X)를 덮었다.
 * 레일은 안전 영역 오른쪽 84로 잡힌다(design-v2 1.16 실측 — 같은 모달의 아래 판 "이 상품으로 저장" 단추가 캡처에서 466 − 84 − 16 = 366pt에서 끝난다).
 * 저장·담기·로그인 웹뷰 자리가 좌우 안전 영역만큼 비우는지 본다. Jest에는 배치 계산이 없어 그릇의 안쪽 여백으로 본다(duo-rail.test.tsx와 같음).
 */
jest.mock("react-native-safe-area-context", () => {
  const actual = jest.requireActual<
    typeof import("react-native-safe-area-context")
  >("react-native-safe-area-context");
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 0, right: 84, bottom: 34, left: 0 }),
  };
});

jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  return { WebView: () => <View testID="coupang-web-view" /> };
});

function paddingOf(testID: string) {
  const style = StyleSheet.flatten(
    screen.getByTestId(testID, { includeHiddenElements: true }).props.style,
  );
  return { left: style.paddingLeft, right: style.paddingRight };
}

describe("SB3-03 10번 2: 웹뷰 자리는 Duo 레일(안전 영역 오른쪽 84) 안쪽에 그린다", () => {
  it("저장 웹뷰", async () => {
    await render(
      <CoupangSaveWebArea
        web={{ key: 1, url: "https://www.coupang.com/np/search?q=a" }}
        webViewRef={createRef<CoupangWebViewHandle>()}
        failure={null}
        shielded={false}
        onNavigationState={jest.fn()}
        onPageMessage={jest.fn()}
        onFailure={jest.fn()}
        onFailureAction={jest.fn()}
      />,
    );
    expect(paddingOf("coupang-save-web-area")).toEqual({ left: 0, right: 84 });
  });

  it("담는 동안 웹뷰", async () => {
    await render(
      <CartRunningStep
        webView={{
          key: "1",
          url: "https://www.coupang.com/vp/products/1",
          messageSource: { kind: "cart", productId: "1" },
          ref: createRef<CoupangWebViewHandle>(),
          onPageMessage: jest.fn(),
          onUrlChange: jest.fn(),
          onFailure: jest.fn(),
        }}
        ordinal={1}
        total={1}
        item={{ id: "a", name: "두부", count: 1, unit: "모" } as never}
        stopping={false}
        onStop={jest.fn()}
      />,
    );
    expect(paddingOf("cart-run-web-area")).toEqual({ left: 0, right: 84 });
  });

  it.each(["cart", "save"] as const)(
    "쿠팡 로그인 (%s): 안내 띠와 웹뷰 모두",
    async (purpose) => {
      await render(
        <CoupangSignInStep
          purpose={purpose}
          onSignedIn={jest.fn()}
          onFailure={jest.fn()}
        />,
      );
      expect(paddingOf("coupang-sign-in-step")).toEqual({
        left: 0,
        right: 84,
      });
    },
  );

  it("모달 머리 (xmark가 레일 밑에 오지 않게)", async () => {
    await render(
      <CartRunHeader title="등심 상품 저장" close={{ onPress: jest.fn() }} />,
    );
    expect(paddingOf("cart-run-header")).toEqual({ left: 0, right: 84 });
  });
});
