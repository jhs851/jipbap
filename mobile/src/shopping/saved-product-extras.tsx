import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { TextButton } from "../ui/text-button";

type SavedProductExtrasProps = {
  itemName: string;
  /** `저장한 상품 1개 500 g · 1개 담으면 됩니다` 또는 `저장한 상품 · 수량은 직접` */
  line: string;
  onSearch: () => void;
};

/**
 * 저장한 상품 버튼 아래 (docs/design-v2.md 22.3): 8 아래 footnote inkMuted 한 줄(앱은 쿠팡 수량 칸을 채우지 못해
 * 담을 수를 글자로 알린다), 그 아래 글자 버튼 "검색으로 찾기"(footnote 600 accent, 누르는 영역 44).
 * 검색은 저장한 상품이 품절일 때 다른 상품을 찾는 길이다.
 */
export function SavedProductExtras({
  itemName,
  line,
  onSearch,
}: SavedProductExtrasProps) {
  const colors = useColors();
  return (
    <View style={styles.extras}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.line, { color: colors.inkMuted }]}
      >
        {line}
      </Text>
      <View style={styles.search}>
        <TextButton
          label="검색으로 찾기"
          accessibilityLabel={`${itemName} 검색으로 찾기`}
          textStyle="footnote"
          onPress={onSearch}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  extras: { marginTop: space.xs },
  line: { ...font.footnote, fontVariant: ["tabular-nums"] },
  search: { alignItems: "flex-start" },
});
