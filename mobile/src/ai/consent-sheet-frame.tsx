import { Stack } from "expo-router";
import { type ReactNode, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { POLICY_OPEN_FAILED } from "../auth/auth-messages";
import { openPrivacyPolicy } from "../auth/open-privacy-policy";
import { font, haptic, layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import type { SfSymbolName } from "../ui/sf-symbol";
import { SheetHeader } from "../ui/sheet-header";
import { TextButton } from "../ui/text-button";
import { AGREEING, DISAGREE } from "./ai-messages";
import { ConsentHead } from "./consent-head";
import { ConsentRows } from "./consent-rows";

type ConsentSheetFrameProps = {
  testID: string;
  /** 머리 제목 (33.2-1) */
  sheetTitle: string;
  icon: SfSymbolName;
  title: string;
  body: string;
  rows: readonly { label: string; value: string }[];
  note: string;
  agreeLabel: string;
  busy: boolean;
  /** 주 버튼 위 8의 실패 알림 줄 (47.2 "실패 알림 줄의 자리", 33.3 고침). 처리방침을 열지 못함도 여기 */
  failure: string | null;
  onAgree: () => void;
  onDisagree: () => void;
  /** 처리방침 보기와 주 버튼 사이의 묶음 (AI 동의 시트의 6-1 말로 시키기 기록, 33.2) */
  beforeActions?: ReactNode;
  /** 보조 버튼을 없앤다 (AI 동의는 됐고 기록 동의만 실패, 33.3) */
  disagreeHidden?: boolean;
  /** 머리 오른쪽 (말로 시키기 시트 안의 ② 내용은 닫기 단추, 47.3-2). 따로 띄운 동의 시트는 없다(33.2-1) */
  headerTrailing?: ReactNode;
};

/**
 * 동의 시트의 한 부품 (design-v3 33.2, 47.1 "시트 모양은 33.2와 같다"): AI 사용 동의·① 몸 정보 저장·② 몸 정보 AI 전송.
 * 위에서 아래로 머리(33.2-1) → 아이콘·제목·설명 → 칸 묶음 → 안내 → 처리방침 보기 → 주 버튼 → 동의하지 않음.
 * 단추는 아래에 고정하지 않는다(읽고 닿게). 처리 중에는 다른 단추와 쓸어 닫기를 막는다.
 * 시트 안 직접 자식은 [머리, 스크롤] 둘이라 감싸지 않고 조각으로 돌려준다 (sheet-header.tsx 주석).
 */
export function ConsentSheetFrame({
  testID,
  sheetTitle,
  icon,
  title,
  body,
  rows,
  note,
  agreeLabel,
  busy,
  failure,
  onAgree,
  onDisagree,
  beforeActions,
  disagreeHidden = false,
  headerTrailing,
}: ConsentSheetFrameProps) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const [scrolled, setScrolled] = useState(false);
  const [policyFailed, setPolicyFailed] = useState(false);
  const shownFailure = policyFailed ? POLICY_OPEN_FAILED : failure;

  async function showPolicy() {
    setPolicyFailed(false);
    if (!(await openPrivacyPolicy())) {
      haptic.error();
      setPolicyFailed(true);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          gestureEnabled: !busy,
          contentStyle: { backgroundColor: colors.surface },
        }}
      />
      <SheetHeader
        title={sheetTitle}
        scrolled={scrolled}
        trailing={headerTrailing}
      />
      <ScrollView
        testID={testID}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
      >
        <View
          style={[styles.content, { maxWidth: layout.readableMax * fontScale }]}
        >
          <ConsentHead icon={icon} title={title} body={body} />
          <ConsentRows rows={rows} />
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.note, { color: colors.inkMuted }]}
          >
            {note}
          </Text>
          <View style={styles.policy}>
            <TextButton
              label="처리방침 보기"
              disabled={busy}
              onPress={showPolicy}
            />
          </View>
          {beforeActions}
          <View style={styles.actions}>
            {shownFailure !== null && (
              <NoticeLine kind="failure" text={shownFailure} />
            )}
            <PrimaryButton
              label={agreeLabel}
              busy={busy}
              busyLabel={AGREEING}
              onPress={() => {
                setPolicyFailed(false);
                onAgree();
              }}
            />
            {!disagreeHidden && (
              <SecondaryButton
                label={DISAGREE}
                disabled={busy}
                onPress={onDisagree}
              />
            )}
          </View>
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: space.md },
  content: { width: "100%", alignSelf: "center", paddingHorizontal: space.md },
  note: { ...font.footnote, marginTop: space.md },
  policy: { alignItems: "flex-start", marginTop: space.xxs },
  actions: { gap: space.xs, marginTop: space.lg },
});
