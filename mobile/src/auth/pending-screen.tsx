import { useEffect, useState } from "react";
import { AppState, RefreshControl, StyleSheet, Text, View } from "react-native";
import { font, haptic, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import { useAuth } from "./auth-context";
import {
  CANCEL_BODY,
  CANCEL_DONE,
  CANCEL_TITLE,
  PENDING_BODY,
  PENDING_CHECK_FAILED,
  PENDING_STILL,
  PENDING_TITLE,
} from "./auth-messages";
import { AuthScroll } from "./auth-scroll";
import { loginMethodLabel } from "./login-method-label";
import { useAccountDeletion } from "./use-account-deletion";

type Notice = { kind: NoticeKind; text: string };

/**
 * 승인 대기 (docs/design-v3/01-account-entry.md 31.6). 탭 바·내비게이션 막대 없음.
 * - 다시 확인 단추, 당겨서 새로 고침, 다시 나타남이 /api/me를 읽는다. 승인됐으면 탭 화면으로 바뀐다 (F3-04 3번).
 *   아직 대기면 단추·당기기일 때만 "아직 승인 전입니다." (다시 나타남이면 아무것도 띄우지 않는다). 저절로 되풀이해 묻지 않는다.
 * - 로그아웃: 경고창 없이 바로. 신청 취소: 31.10 계정 지우기 흐름 (F3-04 5번).
 */
export function PendingScreen() {
  const colors = useColors();
  const { session, refreshMe, signOut } = useAuth();
  const me = session.kind === "signed-in" ? session.me : null;
  const [checking, setChecking] = useState<"button" | "pull" | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const deletion = useAccountDeletion({
    me,
    confirm: {
      title: CANCEL_TITLE,
      body: CANCEL_BODY,
      keep: "그대로 두기",
      destroy: "신청 취소",
    },
    done: { kind: "done", text: CANCEL_DONE },
  });
  const busy = checking !== null || deletion.deleting;

  async function check(by: "button" | "pull" | "reappear") {
    if (by !== "reappear") setChecking(by);
    setNotice(null);
    const result = await refreshMe();
    setChecking(null);
    if (result === "failed") {
      if (by !== "reappear") haptic.error();
      setNotice({ kind: "failure", text: PENDING_CHECK_FAILED });
      return;
    }
    // 승인됐으면 이 화면이 내려간다. 아직 대기면 단추·당기기에만 알린다
    if (by !== "reappear") setNotice({ kind: "notice", text: PENDING_STILL });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: 다시 나타날 때마다 같은 일을 한다
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void check("reappear");
    });
    return () => subscription.remove();
  }, []);

  const failure = deletion.failure;

  return (
    <AuthScroll
      testID="pending-screen"
      refreshControl={
        <RefreshControl
          refreshing={checking === "pull"}
          onRefresh={() => void check("pull")}
        />
      }
    >
      <View style={styles.head}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <SfSymbol
            name="hourglass"
            size={size.iconState}
            color={colors.inkMuted}
          />
        </View>
        <Text
          lineBreakStrategyIOS="hangul-word"
          accessibilityRole="header"
          style={[styles.title, { color: colors.ink }]}
        >
          {PENDING_TITLE}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.body, { color: colors.inkMuted }]}
        >
          {PENDING_BODY}
        </Text>
      </View>
      {me !== null && (
        <FormGroup header="신청 내용">
          <ValueRow label="이름" value={me.name} />
          <ValueRow
            label="로그인 방법"
            value={loginMethodLabel(me)}
            alwaysStacked
          />
        </FormGroup>
      )}
      <View style={styles.check}>
        <SecondaryButton
          label="다시 확인"
          busyLabel="확인하는 중…"
          busy={checking === "button"}
          disabled={busy}
          onPress={() => void check("button")}
        />
        {notice !== null && (
          <NoticeLine kind={notice.kind} text={notice.text} />
        )}
      </View>
      <FormGroup>
        <TextButtonRow
          label="로그아웃"
          disabled={busy}
          onPress={() => void signOut()}
        />
        <TextButtonRow
          label="신청 취소"
          tone="danger"
          busy={deletion.deleting}
          busyLabel="지우는 중…"
          disabled={busy}
          onPress={deletion.start}
        />
      </FormGroup>
      {failure !== null && (
        <View style={styles.failure}>
          <NoticeLine kind="failure" text={failure} />
        </View>
      )}
    </AuthScroll>
  );
}

const styles = StyleSheet.create({
  // 머리는 왼쪽 정렬 (시안 v3-pending-light)
  head: {
    alignItems: "flex-start",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingTop: space.xl,
  },
  title: { ...font.title2 },
  body: { ...font.body },
  check: { gap: space.xs, paddingHorizontal: space.md, marginTop: space.lg },
  failure: { paddingHorizontal: space.md, paddingTop: space.xs },
});
