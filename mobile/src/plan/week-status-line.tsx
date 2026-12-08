import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import {
  font,
  fontScale as fontScaleToken,
  size,
  skeleton,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { SkeletonBlock } from "../ui/skeleton-block";
import { TextButton } from "../ui/text-button";

type WeekStatusLineProps = {
  /** 불러오는 중이면 null */
  text: string | null;
  /** 과거 주: 맨 앞 자물쇠 */
  past: boolean;
  /** 이번 주가 아니면 오른쪽 끝에 "이번 주로" */
  onGoToThisWeek: (() => void) | null;
};

/**
 * 주 상태 줄 (docs/design-v2.md 2.3): `{주 라벨} · {초안 | 확정됨 | 식단 없음}`, 과거 주는 자물쇠와 `· 보기 전용`.
 * 이번 주면 가운데 정렬, 아니면 왼쪽 정렬 + "이번 주로". 두 경우 모두 높이 32.
 * 글자 배율 1.5 이상이면 `·`로 이어진 덩어리를 덩어리마다 한 줄로 두고(`다음 주` / `식단 없음`, `·` 없음),
 * "이번 주로"는 그 아래 줄(왼쪽 정렬, 위 4). 자물쇠는 첫 줄 앞. 32는 최소 높이가 된다 (1.5, 2.3, qa BUG2-10).
 */
export function WeekStatusLine({
  text,
  past,
  onGoToThisWeek,
}: WeekStatusLineProps) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  if (text === null) {
    return (
      <View style={[styles.line, styles.centered]}>
        <SkeletonBlock
          width={skeleton.lineWidth}
          height={font.subheadline.lineHeight * fontScale}
        />
      </View>
    );
  }
  const centered = onGoToThisWeek === null;
  const stacked = fontScale >= fontScaleToken.stackAt;
  return (
    <View
      style={[
        styles.line,
        centered && styles.centered,
        stacked && !centered && styles.stacked,
      ]}
    >
      <View
        style={[
          styles.label,
          centered && styles.centered,
          stacked && styles.labelStacked,
        ]}
        accessible
        accessibilityLabel={text.replaceAll(" · ", ", ")}
      >
        {past && (
          <SfSymbol
            name="lock.fill"
            textStyle="subheadline"
            color={colors.inkMuted}
          />
        )}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.text,
            centered && styles.textCentered,
            { color: colors.inkMuted },
          ]}
        >
          {stacked ? text.split(" · ").join("\n") : text}
        </Text>
      </View>
      {onGoToThisWeek !== null && (
        <TextButton
          label="이번 주로"
          onPress={onGoToThisWeek}
          verticalHitSlop={(size.hit - size.weekStatus) / 2}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    minHeight: size.weekStatus,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
  },
  centered: { justifyContent: "center" },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  label: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
  },
  // 쌓였을 때 자물쇠는 첫 줄 앞
  labelStacked: { alignItems: "flex-start" },
  text: { ...font.subheadline, flexShrink: 1 },
  textCentered: { textAlign: "center" },
});
