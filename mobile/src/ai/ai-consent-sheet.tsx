import { router, Stack, useLocalSearchParams, usePathname } from "expo-router";
import { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { TALK_PATHS, tabOfPath } from "../assistant/assistant-tab";
import { useAuth } from "../auth/auth-context";
import { OFFLINE, POLICY_OPEN_FAILED } from "../auth/auth-messages";
import { openPrivacyPolicy } from "../auth/open-privacy-policy";
import { font, haptic, layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { TextButton } from "../ui/text-button";
import { agreeToAiConsent } from "./ai-consent-requests";
import {
  AGREE_AND_ENABLE,
  AGREE_AND_USE,
  AGREEING,
  CONSENT_FAILED,
  CONSENT_NOTE,
  DISAGREE,
} from "./ai-messages";
import { ConsentHead } from "./consent-head";
import { ConsentRows } from "./consent-rows";
import { ConsentSheetHeader } from "./consent-sheet-header";
import { showAiAlert } from "./show-ai-alert";

/**
 * AI 사용 동의 시트 (docs/design-v3/03-ai-consent.md 33장). 탭마다 자기 Stack의 `ai-consent` 화면이다.
 * - 대화 막대에서 왔으면(`from=bar`) 동의하면 이 시트를 대화 시트로 바꾼다. 설정에서 왔으면 닫기만 한다 (33.1)
 * - 동의하지 않음·아래로 쓸기: 아무것도 보내지 않고 닫는다. 진동 없음 (33.3)
 * - 동의하는 동안 다른 단추와 쓸어 닫기를 막는다
 */
export function AiConsentSheet() {
  const colors = useColors();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromSettings = from === "settings";
  const tab = tabOfPath(usePathname());
  const { refreshMe } = useAuth();
  const { fontScale } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function agree() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const result = await agreeToAiConsent();
    if (result === "success") {
      await refreshMe();
      setBusy(false);
      haptic.success();
      if (fromSettings) router.back();
      else router.replace(TALK_PATHS[tab]);
      return;
    }
    setBusy(false);
    if (result === "outdated" || result === "disabled") {
      // 시트를 닫고 경고창 (33.3). 상태는 서버에서 다시 읽는다
      router.back();
      showAiAlert(result);
      void refreshMe();
      return;
    }
    haptic.error();
    setFailure(result === "offline" ? OFFLINE : CONSENT_FAILED);
  }

  async function showPolicy() {
    if (!(await openPrivacyPolicy())) {
      haptic.error();
      setFailure(POLICY_OPEN_FAILED);
    }
  }

  return (
    <View
      testID="ai-consent-sheet"
      style={[styles.sheet, { backgroundColor: colors.surface }]}
    >
      <Stack.Screen options={{ gestureEnabled: !busy }} />
      <ConsentSheetHeader />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View
          style={[styles.content, { maxWidth: layout.readableMax * fontScale }]}
        >
          <ConsentHead />
          <ConsentRows />
          <Text style={[styles.note, { color: colors.inkMuted }]}>
            {CONSENT_NOTE}
          </Text>
          <View style={styles.policy}>
            <TextButton
              label="처리방침 보기"
              disabled={busy}
              onPress={showPolicy}
            />
          </View>
          <View style={styles.actions}>
            {failure !== null && <NoticeLine kind="failure" text={failure} />}
            <PrimaryButton
              label={fromSettings ? AGREE_AND_ENABLE : AGREE_AND_USE}
              busy={busy}
              busyLabel={AGREEING}
              onPress={agree}
            />
            <SecondaryButton
              label={DISAGREE}
              disabled={busy}
              onPress={() => router.back()}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  scroll: { paddingBottom: space.md },
  content: { width: "100%", alignSelf: "center", paddingHorizontal: space.md },
  note: { ...font.footnote, marginTop: space.md },
  policy: { alignItems: "flex-start", marginTop: space.xxs },
  actions: { gap: space.xs, marginTop: space.lg },
});
