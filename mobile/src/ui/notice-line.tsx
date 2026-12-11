import { useEffect } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { type ColorToken, font, fontScale, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol, type SfSymbolName } from "./sf-symbol";
import { TextButton } from "./text-button";

export type NoticeKind = "failure" | "notice" | "done" | "progress";

const KIND: Record<
  NoticeKind,
  { icon: SfSymbolName | null; color: ColorToken }
> = {
  failure: { icon: "exclamationmark.circle.fill", color: "danger" },
  notice: { icon: "info.circle.fill", color: "warn" },
  done: { icon: "checkmark.circle.fill", color: "ok" },
  progress: { icon: null, color: "inkMuted" },
};

type NoticeLineProps = {
  kind: NoticeKind;
  text: string;
  action?: { label: string; onPress: () => void };
  /**
   * 글자 버튼을 문구 아래 4에 둔다 (2.9 "레시피 화면으로 가기"). 기본은 오른쪽 끝.
   * 글자 배율이 fontScale.stackAt 이상이면 주지 않아도 아래다 (design-v3 58.12 3차 fe 2번)
   */
  actionBelow?: boolean;
  /** 글자 크기: 기본 footnote, 앱 웹뷰 담기의 확인 주의·멈춘 이유는 subheadline (design-v3 54.5·54.8) */
  textStyle?: "footnote" | "subheadline";
  /** 나올 때 VoiceOver가 읽는다. 여러 줄을 한 번에 읽히는 쪽(레시피 폼 다시 계산 결과 줄)은 끄고 직접 읽힌다 */
  announce?: boolean;
};

/** 숫자 바로 뒤에 붙은 한글 음절 사이에 넣는 WORD JOINER (줄 바꿈 금지, U+2060) */
const DIGIT_BEFORE_HANGUL = /([0-9])(?=[가-힣])/g;

/** 보이는 글자: "1인분", "3개의"가 숫자와 한글 사이에서 갈리지 않게 한다 (design-v3 58.12 3차 fe 1번) */
export function joinDigitHangul(text: string): string {
  return text.replace(DIGIT_BEFORE_HANGUL, "$1\u2060");
}

/**
 * 알림 줄 (docs/design-v2.md 1.11): 아이콘(글자 크기) + 4 + footnote 글자, 종류의 색.
 * 나오면 VoiceOver가 한 번 읽는다. 스스로 사라지지 않는다 (없애는 일은 부르는 쪽이 한다).
 * 보이는 글자만 숫자+한글 사이에 줄 바꿈 금지 문자를 넣는다. 접근성 라벨·읽히는 글자는 원래 문자열.
 */
export function NoticeLine({
  kind,
  text,
  action,
  actionBelow = false,
  textStyle = "footnote",
  announce = true,
}: NoticeLineProps) {
  const colors = useColors();
  const largeText = useWindowDimensions().fontScale >= fontScale.stackAt;
  const { icon, color } = KIND[kind];
  // 글자 버튼이 오른쪽에 남으면 큰 글자에서 문구 폭이 눌린다 (58.12 3차 3번)
  const below = actionBelow || (action !== undefined && largeText);

  useEffect(() => {
    if (announce) AccessibilityInfo.announceForAccessibility(text);
  }, [text, announce]);

  return (
    <View
      style={[styles.row, below && styles.rowBelow]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.message} accessible accessibilityLabel={text}>
        {icon === null ? (
          <ActivityIndicator size="small" color={colors[color]} />
        ) : (
          <SfSymbol name={icon} textStyle={textStyle} color={colors[color]} />
        )}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.text, font[textStyle], { color: colors[color] }]}
        >
          {joinDigitHangul(text)}
        </Text>
      </View>
      {action !== undefined && (
        <TextButton
          label={action.label}
          onPress={action.onPress}
          textStyle="footnote"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  rowBelow: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  message: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  text: { ...font.footnote, flex: 1 },
});
