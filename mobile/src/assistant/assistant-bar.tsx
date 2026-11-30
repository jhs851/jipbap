import { router, usePathname } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useAiLock } from "../ai-lock/ai-lock-context";
import { LOCKED_ALERT } from "../ai-lock/ai-lock-messages";
import { reportBottomAccessoryTop } from "../navigation/bottom-accessory-inset";
import { font, fontWeight, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";
import {
  BAR_HINT,
  EXAMPLES,
  LOCKED_BAR_HINT,
  LOCKED_BAR_LABEL,
  LOCKED_BAR_READER,
  SHEET_TITLE,
} from "./assistant-messages";
import { TALK_PATHS, tabOfPath } from "./assistant-tab";

type AssistantBarProps = {
  /** 보통 모양일 때 자기 위 끝을 알린다 (탭 화면의 아래 여백, navigation/bottom-accessory-inset.ts) */
  reportsTop?: boolean;
  /** 탭 바가 작아져 그 옆 한 줄에 들어간 모양 (16.1): 예시 없이 아이콘 + 말로 시키기 */
  compact: boolean;
};

/**
 * 대화 막대 (docs/design-v2.md 16.1, 14.2): 탭 바 위 부속 막대, 4개 탭 같은 자리. 막대 전체가 하나의 단추다.
 * - 풀림: `sparkles` + **말로 시키기** + 탭마다의 예시(한 줄, 넘치면 끝을 자름). 누르면 그 탭 위에 확인 시트가 열린다.
 * - 잠김: `lock.fill` + **말로 시키기 · 잠김**. 누르면 "설정에서 잠금을 푸세요" 경고창 (Q25 B). 문장을 보낼 수 없다.
 */
export function AssistantBar({
  compact,
  reportsTop = false,
}: AssistantBarProps) {
  const colors = useColors();
  const lock = useAiLock();
  const tab = tabOfPath(usePathname());
  const locked = lock.unlockKey === null;

  function openLockedAlert() {
    Alert.alert(
      LOCKED_ALERT.title,
      lock.relocked ? LOCKED_ALERT.relockedBody : LOCKED_ALERT.body,
      [
        { text: LOCKED_ALERT.close, style: "cancel" },
        {
          text: LOCKED_ALERT.toSettings,
          onPress: () => {
            lock.requestCodeFocus();
            router.navigate("/settings");
          },
        },
      ],
    );
  }

  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={locked ? LOCKED_BAR_READER : SHEET_TITLE}
      accessibilityHint={locked ? LOCKED_BAR_HINT : BAR_HINT}
      onPress={locked ? openLockedAlert : () => router.push(TALK_PATHS[tab])}
      onLayout={
        reportsTop
          ? (event) => {
              const target = event.currentTarget as unknown as {
                measureInWindow?: (
                  callback: (x: number, y: number) => void,
                ) => void;
              };
              target.measureInWindow?.((_x, y) => reportBottomAccessoryTop(y));
            }
          : undefined
      }
      testID="assistant-bar"
      style={styles.bar}
    >
      {locked ? (
        <View style={styles.row}>
          <SfSymbol
            name="lock.fill"
            textStyle="subheadline"
            color={colors.inkMuted}
          />
          <Text
            numberOfLines={1}
            style={[styles.text, { color: colors.inkMuted }]}
          >
            {LOCKED_BAR_LABEL}
          </Text>
        </View>
      ) : (
        <View style={styles.row}>
          <SfSymbol
            name="sparkles"
            textStyle="subheadline"
            color={colors.accent}
          />
          <Text
            numberOfLines={1}
            style={[styles.text, styles.title, { color: colors.ink }]}
          >
            {SHEET_TITLE}
          </Text>
          {!compact && (
            <Text
              numberOfLines={1}
              style={[styles.text, styles.example, { color: colors.inkMuted }]}
            >
              {EXAMPLES[tab]}
            </Text>
          )}
        </View>
      )}
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: size.hit,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  text: { ...font.subheadline },
  title: { fontWeight: fontWeight.semibold },
  example: { flexShrink: 1 },
});
