import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color } from "../theme/tokens";
import type { WebViewFailure } from "./coupang-native-web-view";
import { CoupangSignInNotice } from "./coupang-sign-in-notice";
import { CoupangWebView } from "./coupang-web-view";
import { hasCoupangSignIn } from "./has-coupang-sign-in";
import { parseUrl } from "./navigation-decision";
import type { MessageSource } from "./page-message";
import {
  COUPANG_SIGN_IN_URL,
  isSignInFinishedMove,
} from "./sign-in-navigation";

type CoupangSignInStepProps = {
  /** 담기(54.6)인지 저장(55장)인지. 안내 띠 1번 글과 웹뷰 주입 파일이 따른다 */
  purpose: "cart" | "save";
  /** 로그인을 마쳤다 (주소 변화 + `CT_AT` 쿠키 이름, 두 겹 모두 맞을 때 한 번) */
  onSignedIn: () => void;
  onFailure: (failure: WebViewFailure) => void;
};

/**
 * 쿠팡 로그인 판의 내용 (design-v3 54.6, F3-47 1·2번, decisions 400행 Q-F47-1 A): 안내 띠 + 누를 수 있는 웹뷰.
 * 머리(제목 "쿠팡 로그인"·xmark)는 담는 화면 모달의 몫이다.
 *
 * 로그인 끝 판정은 두 겹이다.
 * 1. 메인 프레임이 `login.coupang.com`에서 `www.coupang.com`으로 옮겨 감 (실제 쿠팡 기록, sign-in-navigation.ts)
 * 2. 웹뷰 저장소에 `.coupang.com`의 `CT_AT` 쿠키가 있음 (이름만, has-coupang-sign-in.ts)
 * 옮겨 갔는데 쿠키가 없으면 로그인 판에 머문다. 쿠키가 응답보다 늦게 저장소에 닿을 수 있어, 옮겨 간 뒤
 * `www.coupang.com`에 있는 동안의 주소 알림(싣기 끝 등)마다 다시 확인한다(같은 때 하나만).
 *
 * 로그인 칸의 값은 앱으로 오지 않는다(F3-47 3번): 주입 코드는 로그인 주소에서 가드로 끝나고,
 * 메시지는 상품 화면 프레임 것만 받으며, 이 판은 받은 메시지도 쓰지 않는다.
 */
export function CoupangSignInStep({
  purpose,
  onSignedIn,
  onFailure,
}: CoupangSignInStepProps) {
  const insets = useSafeAreaInsets();
  const lastUrl = useRef<string | null>(null);
  const movedOffSignIn = useRef(false);
  const checking = useRef(false);
  const signedIn = useRef(false);
  const closed = useRef(false);

  // 확인을 기다리는 사이 판이 닫히면(xmark) 나중에 온 답으로 담기를 시작하지 않는다
  useEffect(
    () => () => {
      closed.current = true;
    },
    [],
  );

  async function confirmWithCookie() {
    if (checking.current || signedIn.current) return;
    checking.current = true;
    const found = await hasCoupangSignIn();
    checking.current = false;
    if (!found || signedIn.current || closed.current) return;
    signedIn.current = true;
    onSignedIn();
  }

  function handleUrlChange(url: string) {
    const host = parseUrl(url)?.host ?? null;
    if (isSignInFinishedMove(lastUrl.current, url)) {
      movedOffSignIn.current = true;
    } else if (host !== "www.coupang.com") {
      movedOffSignIn.current = false;
    }
    lastUrl.current = url;
    if (movedOffSignIn.current) void confirmWithCookie();
  }

  return (
    // 안내 띠와 웹뷰 모두 좌우 안전 영역 안쪽 (Duo 레일, design-v2 1.16, SB3-03 10번 2)
    <View
      testID="coupang-sign-in-step"
      style={[
        styles.step,
        {
          backgroundColor: color.light.surface,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <CoupangSignInNotice purpose={purpose} />
      <CoupangWebView
        kind={purpose}
        url={COUPANG_SIGN_IN_URL}
        messageSource={SIGN_IN_MESSAGE_SOURCE[purpose]}
        onPageMessage={ignoreMessage}
        onFailure={onFailure}
        onUrlChange={handleUrlChange}
        style={[styles.webView, { backgroundColor: color.light.surface }]}
      />
    </View>
  );
}

/** 로그인 판은 상품 화면 메시지를 쓰지 않는다. 담기 쪽은 어떤 상품 번호와도 맞지 않는 빈 번호로 모두 버린다 */
const SIGN_IN_MESSAGE_SOURCE: Record<"cart" | "save", MessageSource> = {
  cart: { kind: "cart", productId: "" },
  save: { kind: "save" },
};

function ignoreMessage(): void {}

const styles = StyleSheet.create({
  step: { flex: 1 },
  webView: { flex: 1 },
});
