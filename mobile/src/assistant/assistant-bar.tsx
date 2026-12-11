import { router, usePathname } from "expo-router";
import { useRef } from "react";
import {
  type GestureResponderEvent,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { consentHref } from "../ai/ai-consent-paths";
import {
  DISABLED_BAR_HINT,
  DISABLED_BAR_LABEL,
  DISABLED_BAR_READER,
} from "../ai/ai-messages";
import { showAiAlert } from "../ai/show-ai-alert";
import { useAiState } from "../ai/use-ai-state";
import { reportBottomAccessoryTop } from "../navigation/bottom-accessory-inset";
import { font, fontScale, fontWeight, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";
import { BAR_HINT, EXAMPLES, SHEET_TITLE } from "./assistant-messages";
import { TALK_PATHS, tabOfPath } from "./assistant-tab";

/**
 * 누르기로 보는 손가락 움직임의 한도 (pt). 넘으면 스크롤 몸짓이다. iOS의 탭 판정과 비슷한 크기로 space.xs(8)를 쓴다 (보고에 적음)
 */
const TAP_SLOP = space.xs;

type AssistantBarProps = {
  /** 보통 모양일 때 자기 위 끝을 알린다 (탭 화면의 아래 여백, navigation/bottom-accessory-inset.ts) */
  reportsTop?: boolean;
  /** 탭 바가 작아져 그 옆 한 줄에 들어간 모양 (16.1): 예시 없이 아이콘 + 말로 시키기 */
  compact: boolean;
};

/**
 * 대화 막대 (docs/design-v2.md 16.1, 14.2): 탭 바 위 부속 막대, 4개 탭 같은 자리. 막대 전체가 하나의 단추다.
 * - 보통: `sparkles` + **말로 시키기** + 탭마다의 예시(한 줄, 넘치면 끝을 자름). 켜짐이면 그 탭 위에 대화 시트,
 *   동의 전이면 동의 시트(design-v3 33장), 앱의 동의 문구가 옛것이면 "앱을 업데이트해 주세요" 경고창.
 * - 꺼짐: `sparkles`(inkMuted) + **말로 시키기 · 꺼짐**. 누르면 경고창 (14.3). 문장을 보낼 수 없다.
 * - 글자와 sparkles는 배율 약 1.35까지만 커진다 (16.1, 막대 높이는 시스템이 정해 AX5에서 글자가 잘렸다)
 */
export function AssistantBar({
  compact,
  reportsTop = false,
}: AssistantBarProps) {
  const colors = useColors();
  const ai = useAiState();
  const tab = tabOfPath(usePathname());
  const disabled = ai === "disabled";
  // 누른 자리. 손가락이 움직였으면(스크롤 몸짓이 막대에서 시작함) 누르기로 보지 않는다
  const pressStart = useRef<{ x: number; y: number } | null>(null);

  function moved(event: GestureResponderEvent): boolean {
    const start = pressStart.current;
    if (start === null) return false;
    const { pageX, pageY } = event.nativeEvent;
    return (
      Math.abs(pageX - start.x) > TAP_SLOP ||
      Math.abs(pageY - start.y) > TAP_SLOP
    );
  }

  function open() {
    if (ai === "disabled" || ai === "outdated") showAiAlert(ai);
    else if (ai === "required") router.push(consentHref(tab, "bar"));
    // 켜짐, 또는 아직 모름(서버가 거절하면 14.6 문구로 알린다)
    else router.push(TALK_PATHS[tab]);
  }

  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={disabled ? DISABLED_BAR_READER : SHEET_TITLE}
      accessibilityHint={disabled ? DISABLED_BAR_HINT : BAR_HINT}
      onPressIn={(event) => {
        const { pageX, pageY } = event.nativeEvent;
        pressStart.current = { x: pageX, y: pageY };
      }}
      onPress={(event) => {
        if (moved(event)) return;
        open();
      }}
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
      containerStyle={styles.fill}
      style={styles.bar}
    >
      {disabled ? (
        <View style={styles.row}>
          <SfSymbol
            name="sparkles"
            textStyle="subheadline"
            maxFontScale={fontScale.talkBarMax}
            color={colors.inkMuted}
          />
          <Text
            lineBreakStrategyIOS="hangul-word"
            numberOfLines={1}
            maxFontSizeMultiplier={fontScale.talkBarMax}
            style={[styles.text, { color: colors.inkMuted }]}
          >
            {DISABLED_BAR_LABEL}
          </Text>
        </View>
      ) : (
        <View style={styles.row}>
          <SfSymbol
            name="sparkles"
            textStyle="subheadline"
            maxFontScale={fontScale.talkBarMax}
            color={colors.accent}
          />
          <Text
            lineBreakStrategyIOS="hangul-word"
            numberOfLines={1}
            maxFontSizeMultiplier={fontScale.talkBarMax}
            style={[styles.text, styles.title, { color: colors.ink }]}
          >
            {SHEET_TITLE}
          </Text>
          {!compact && (
            <Text
              lineBreakStrategyIOS="hangul-word"
              numberOfLines={1}
              maxFontSizeMultiplier={fontScale.talkBarMax}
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
  // 시스템 부속 막대 그릇(약 48) 높이를 채우고 그 안에서 세로 가운데 (design-v2 16.1 "세로 자리").
  // 따로 최소 높이를 두면 그릇 맨 위에 붙어 글자가 2pt 위로 쏠렸다. 누르는 영역은 시스템 막대 전체.
  // FadePressable은 style을 안쪽 뷰에 주므로 누르는 영역(containerStyle)도 채워야 안쪽 flex: 1이 높이를 받는다
  fill: { flex: 1 },
  bar: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  text: { ...font.subheadline },
  title: { fontWeight: fontWeight.semibold },
  example: { flexShrink: 1 },
});
