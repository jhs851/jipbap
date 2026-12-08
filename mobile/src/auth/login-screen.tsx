import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { font, fontScale, haptic, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { SecondaryButton } from "../ui/secondary-button";
import { TextButton } from "../ui/text-button";
import { AppIconMark } from "./app-icon-mark";
import { appIconSize } from "./app-icon-size";
import { useAuth } from "./auth-context";
import {
  LOGIN_DESCRIPTION,
  LOGIN_FOOTER,
  LOGIN_TITLE,
  POLICY_OPEN_FAILED,
} from "./auth-messages";
import { AuthScroll } from "./auth-scroll";
import { openPrivacyPolicy } from "./open-privacy-policy";
import { SocialSignInButtons } from "./social-sign-in-buttons";

type ScreenNotice = { kind: "failure" | "progress"; text: string };

/**
 * 로그인 첫 화면 (docs/design-v3/01-account-entry.md 31.3, 방향 A "아이콘 가운데"). 탭 바·내비게이션 막대가 없다. 바탕 canvas.
 * 단추 덩어리(Apple·Google·이메일로 로그인·이메일로 신청하기, 꼬리 글, 처리방침)는 아래에 붙는다.
 * 머리(앱 아이콘, 제목, 설명, 가운데 정렬)는 위 안전 영역과 단추 덩어리 사이의 세로 가운데에 두고, 양쪽에서 32 이상 띄운다.
 * 자리가 모자라면 위 32에 붙고 전체가 스크롤된다. 아이콘 크기는 창이 바뀔 때마다 다시 정한다 (app-icon-size).
 * 글자 배율 1.5 이상이면 설명을 단추 덩어리 아래(꼬리 글 앞)로 옮겨 왼쪽 정렬하고, 머리는 위 32에 붙인다 (31.12).
 * 단추 덩어리 맨 위 알림 줄: 31.7 안내(로그인 끝남·거절)나 신청 취소 완료, Apple·Google 진행·실패.
 * Apple·Google 단추는 그 네이티브가 든 빌드에서만 보인다 (social-sign-in-buttons).
 */
export function LoginScreen() {
  const colors = useColors();
  const { session, dismissNotice } = useAuth();
  const dimensions = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const stacked = dimensions.fontScale >= fontScale.stackAt;
  const iconSize = appIconSize(
    dimensions.height - insets.top - insets.bottom,
    dimensions.fontScale,
  );
  const [notice, setNotice] = useState<ScreenNotice | null>(null);
  // 로그인 단추 셋의 높이를 셋 중 가장 높아야 하는 것에 맞춘다 (31.3).
  // Google 단추가 내용만으로 가질 높이를 이메일로 로그인 단추의 최소 높이로 주고, 그렇게 정해진 이메일 단추의 높이에
  // Apple·Google을 맞춘다. 내용 높이만 재므로 글자가 작아지면 다시 줄어든다 (맞춘 높이를 다시 재서 커지기만 하는 일이 없다).
  const [googleHeight, setGoogleHeight] = useState(0);
  const [buttonHeight, setButtonHeight] = useState<number>(size.buttonLarge);
  const busy = notice?.kind === "progress";
  const sessionNotice = session.kind === "signed-out" ? session.notice : null;

  function go(path: "/email-sign-in" | "/apply") {
    dismissNotice();
    setNotice(null);
    router.push(path);
  }

  async function showPolicy() {
    if (!(await openPrivacyPolicy())) {
      haptic.error();
      setNotice({ kind: "failure", text: POLICY_OPEN_FAILED });
    }
  }

  const description = (
    <Text
      lineBreakStrategyIOS="hangul-word"
      style={[
        styles.body,
        !stacked && styles.centered,
        { color: colors.inkMuted },
      ]}
    >
      {LOGIN_DESCRIPTION}
    </Text>
  );

  return (
    <AuthScroll testID="login-screen" fill>
      <View style={styles.container}>
        <View style={stacked ? styles.topPinned : styles.spacer} />
        <View style={styles.head}>
          <AppIconMark size={iconSize} />
          <Text
            lineBreakStrategyIOS="hangul-word"
            accessibilityRole="header"
            style={[styles.title, styles.centered, { color: colors.ink }]}
          >
            {LOGIN_TITLE}
          </Text>
          {!stacked && description}
        </View>
        <View style={styles.spacer} />
        <View style={styles.actions}>
          {notice !== null ? (
            <NoticeLine kind={notice.kind} text={notice.text} />
          ) : (
            sessionNotice !== null && (
              <NoticeLine kind={sessionNotice.kind} text={sessionNotice.text} />
            )
          )}
          <SocialSignInButtons
            buttonHeight={buttonHeight}
            onGoogleHeight={setGoogleHeight}
            disabled={busy}
            onStart={(text) => {
              dismissNotice();
              setNotice({ kind: "progress", text });
            }}
            onFinish={(failure) =>
              setNotice(
                failure === null ? null : { kind: "failure", text: failure },
              )
            }
          />
          <View
            testID="email-sign-in-button"
            onLayout={(event) =>
              setButtonHeight(event.nativeEvent.layout.height)
            }
          >
            <SecondaryButton
              label="이메일로 로그인"
              minHeight={googleHeight}
              disabled={busy}
              onPress={() => go("/email-sign-in")}
            />
          </View>
          <View style={styles.apply}>
            <TextButton
              label="이메일로 신청하기"
              disabled={busy}
              onPress={() => go("/apply")}
            />
          </View>
          <View style={[styles.footer, stacked && styles.footerStacked]}>
            {stacked && description}
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[
                styles.footnote,
                stacked && styles.footnoteStacked,
                { color: colors.inkMuted },
              ]}
            >
              {LOGIN_FOOTER}
            </Text>
            <View style={styles.policy}>
              <TextButton label="처리방침 보기" onPress={showPolicy} />
            </View>
          </View>
        </View>
      </View>
    </AuthScroll>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: space.md,
    paddingBottom: space.md,
  },
  // 머리는 가운데 정렬 (방향 A, 시안 v3-login-a). 아이콘 → 20 → 제목 → 8 → 설명
  head: { alignItems: "center", gap: space.xs },
  title: { ...font.title1, marginTop: space.sm },
  body: { ...font.body },
  centered: { textAlign: "center" },
  // 머리 위아래 빈 자리: 같은 비율로 늘어나 머리가 세로 가운데에 오고, 모자라면 둘 다 32에서 멈춘다
  spacer: { flexGrow: 1, minHeight: space.xl },
  // 큰 글자: 머리는 위 안전 영역에서 32에 붙는다 (가운데 맞추기 없음, 31.12)
  topPinned: { height: space.xl },
  // 큰 글자에서 꼬리 글 앞으로 옮긴 설명과 꼬리 글은 왼쪽 정렬 (글자 버튼만 가운데, 31.12)
  footerStacked: { alignItems: "stretch" },
  policy: { alignItems: "center" },
  footnoteStacked: { textAlign: "left" },
  actions: { gap: space.sm },
  apply: { alignItems: "center", marginTop: space.xs - space.sm },
  footer: {
    alignItems: "center",
    gap: space.xxs,
    marginTop: space.lg - space.sm,
  },
  footnote: { ...font.footnote, textAlign: "center" },
});
