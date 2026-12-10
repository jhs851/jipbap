import { Stack, usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../auth/auth-context";
import {
  ACCOUNT_DELETE,
  ACCOUNT_DELETE_FOOTER,
  ACCOUNT_DELETED,
  CONTACT_COPIED,
  CONTACT_FOOTER,
  contactEmail,
  POLICY_OPEN_FAILED,
  SIGN_OUT_BODY,
  SIGN_OUT_TITLE,
} from "../auth/auth-messages";
import { loginMethodLabel } from "../auth/login-method-label";
import { openPrivacyPolicy } from "../auth/open-privacy-policy";
import { PolicyLinkRow } from "../auth/policy-link-row";
import { useAccountDeletion } from "../auth/use-account-deletion";
import {
  mayHaveCoupangSignIn,
  readLastAutoCartState,
} from "../coupang-webview/last-auto-cart-state";
import { font, haptic, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { nativeAvailability } from "../ui/native-availability";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";

type Notice = { kind: NoticeKind; text: string };

/**
 * 내 계정 (docs/design-v3/04-account.md 34.2): 설정 탭 안으로 밀어 들어온 화면. 탭 바 보임.
 * 계정(이름, 로그인 방법), 처리방침 보기·문의(주소 복사), 로그아웃, 계정 삭제(31.10 흐름, 심바 계정은 더 강한 경고).
 * 처음 읽기·로딩이 없다 (마지막으로 읽은 /api/me로 그린다). 나타날 때 /api/me를 조용히 다시 읽는다.
 * 로그아웃은 확인 경고창 뒤 서버 로그아웃(실패해도 진행) → 기기의 값·위젯·알림·앱 안 쿠팡 웹뷰 저장소를 지우고 로그인 첫 화면
 * (F3-01 5번, F3-47 4번). 경고창 본문은 마지막으로 읽은 자동 담기 상태로 고른다(54.10).
 */
export function AccountScreen() {
  const colors = useColors();
  const { session, refreshMe, signOut } = useAuth();
  const me = session.kind === "signed-in" ? session.me : null;
  const address = contactEmail();
  const [notice, setNotice] = useState<Notice | null>(null);
  const deletion = useAccountDeletion({
    me,
    confirm: ACCOUNT_DELETE[me?.role === "admin" ? "admin" : "user"],
    done: { kind: "done", text: ACCOUNT_DELETED },
  });
  const busy = deletion.deleting;

  // 지우는 동안 뒤로 가기를 막는다 (34.2 3번). 뒤로 단추를 숨겼다 다시 보이면(headerBackVisible 토글) 큰 글자에서
  // 단추 폭이 넓어진 채 남는다 (F3-28 AX5 캡처, 몸 정보 화면과 같은 일)
  usePreventRemove(busy, () => {});

  // biome-ignore lint/correctness/useExhaustiveDependencies: 나타날 때 한 번
  useEffect(() => {
    void refreshMe();
  }, []);

  async function showPolicy() {
    if (!(await openPrivacyPolicy())) {
      haptic.error();
      setNotice({ kind: "failure", text: POLICY_OPEN_FAILED });
    }
  }

  async function copyContact() {
    if (address === null || !nativeAvailability.clipboard) return;
    const Clipboard =
      require("expo-clipboard") as typeof import("expo-clipboard");
    await Clipboard.setStringAsync(address);
    haptic.success();
    setNotice({ kind: "done", text: CONTACT_COPIED });
  }

  function confirmSignOut() {
    const body = mayHaveCoupangSignIn(readLastAutoCartState())
      ? SIGN_OUT_BODY.withCoupang
      : SIGN_OUT_BODY.plain;
    Alert.alert(SIGN_OUT_TITLE, body, [
      { text: "취소", style: "cancel" },
      { text: "로그아웃", onPress: () => void signOut() },
    ]);
  }

  return (
    <ReadableScroll testID="account-screen">
      <Stack.Screen options={{ gestureEnabled: !busy }} />
      {me !== null && (
        <FormGroup header="계정">
          <ValueRow label="이름" value={me.name} />
          <ValueRow
            label="로그인 방법"
            value={loginMethodLabel(me)}
            alwaysStacked
          />
        </FormGroup>
      )}
      <FormGroup footer={CONTACT_FOOTER}>
        <PolicyLinkRow onPress={showPolicy} disabled={busy} />
        {address !== null && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`문의, ${address}`}
            accessibilityHint="두 번 탭하면 주소를 복사합니다"
            onPress={copyContact}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: colors.surfaceMuted },
            ]}
          >
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.label, { color: colors.ink }]}
            >
              문의
            </Text>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.value, { color: colors.inkMuted }]}
            >
              {address}
            </Text>
          </Pressable>
        )}
      </FormGroup>
      {notice !== null && (
        <View style={styles.notice}>
          <NoticeLine kind={notice.kind} text={notice.text} />
        </View>
      )}
      <FormGroup>
        <TextButtonRow
          label="로그아웃"
          disabled={busy}
          onPress={confirmSignOut}
          testID="account-sign-out"
        />
      </FormGroup>
      <FormGroup footer={ACCOUNT_DELETE_FOOTER}>
        <TextButtonRow
          label="계정 삭제"
          tone="danger"
          busy={busy}
          busyLabel="지우는 중…"
          onPress={deletion.start}
          testID="account-delete"
        />
      </FormGroup>
      {deletion.failure !== null && (
        <View style={styles.notice}>
          <NoticeLine kind="failure" text={deletion.failure} />
        </View>
      )}
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  label: { ...font.body },
  value: { ...font.body, flex: 1, textAlign: "right" },
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
});
