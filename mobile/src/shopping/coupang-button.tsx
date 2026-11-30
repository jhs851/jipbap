import { StyleSheet, Text, View } from "react-native";
import { borderWidth, font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";

type CoupangButtonProps = {
  itemName: string;
  opened: boolean;
  /** PC 확장에서 상품을 저장한 품목이면 그 상품을 여는 버튼 (22.3). 아니면 검색 */
  saved: boolean;
  /** 저장한 상품 버튼의 VoiceOver 힌트에 더할 담을 수 안내 (22.3) */
  savedHint?: string;
  onPress: () => void;
};

const LABELS = {
  search: { fresh: "쿠팡에서 찾기", opened: "열어봄 · 쿠팡에서 다시 찾기" },
  saved: {
    fresh: "쿠팡에서 저장한 상품 열기",
    opened: "열어봄 · 저장한 상품 다시 열기",
  },
} as const;

const HINT = "쿠팡 앱이나 Safari에서 열립니다";

/**
 * 쿠팡 버튼 (docs/design-v2.md 3.4, 22.3): 폭 전체, 높이 50.
 * 열어 보지 않음: 보조 버튼 "쿠팡에서 찾기"(저장한 상품이면 "쿠팡에서 저장한 상품 열기") + 바깥 링크 아이콘 /
 * 열어봄: 조용한 테두리 버튼 "✓ 열어봄 · 쿠팡에서 다시 찾기"("✓ 열어봄 · 저장한 상품 다시 열기").
 */
export function CoupangButton({
  itemName,
  opened,
  saved,
  savedHint,
  onPress,
}: CoupangButtonProps) {
  const colors = useColors();
  const labels = LABELS[saved ? "saved" : "search"];
  const label = opened ? labels.opened : labels.fresh;
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={`${itemName} ${label.replace(" · ", ", ")}`}
      accessibilityHint={
        saved && savedHint !== undefined ? `${HINT}. ${savedHint}` : HINT
      }
      onPress={onPress}
      style={[
        styles.button,
        opened
          ? { borderWidth: borderWidth.control, borderColor: colors.line }
          : { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={styles.row}>
        {opened && (
          <SfSymbol
            name="checkmark"
            textStyle="headline"
            color={colors.inkMuted}
          />
        )}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.label,
            { color: opened ? colors.inkMuted : colors.accent },
          ]}
        >
          {label}
        </Text>
        {!opened && (
          <SfSymbol
            name="arrow.up.right.square"
            textStyle="headline"
            color={colors.accent}
          />
        )}
      </View>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: size.buttonLarge,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  // 큰 글자에서 글자가 버튼 밖으로 넘치지 않게 줄여 접는다 (버튼 높이는 최소 50에서 늘어난다, 1.5)
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
    maxWidth: "100%",
  },
  label: { ...font.headline, textAlign: "center", flexShrink: 1 },
});
