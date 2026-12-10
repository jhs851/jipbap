import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { COUPANG_SAVE_TEXT } from "../coupang-webview/coupang-save-text";
import { font, fontScale, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { TextButton } from "../ui/text-button";

type SavedProductExtrasProps = {
  itemName: string;
  /** `저장한 상품 1개 500 g · 1개 담으면 됩니다` 또는 `저장한 상품 · 수량은 직접` */
  line: string;
  onSearch: () => void;
  /** 앱 안 쿠팡 화면에서 저장한 상품 바꾸기 (design-v3 55.2). 자동 담기가 꺼진 사람은 없다 */
  onChange: (() => void) | null;
};

/**
 * 저장한 상품 버튼 아래 (docs/design-v2.md 22.3): 8 아래 footnote inkMuted 한 줄(앱은 쿠팡 수량 칸을 채우지 못해
 * 담을 수를 글자로 알린다), 그 아래 글자 버튼 "검색으로 찾기"(footnote 600 accent, 누르는 영역 44).
 * 검색은 저장한 상품이 품절일 때 다른 상품을 찾는 길이다.
 * 자동 담기가 켜진 사람은 오른쪽 16에 같은 모양의 "저장한 상품 바꾸기"(55.2). 배율 1.5 이상이면 위아래로 쌓는다(사이 0).
 */
export function SavedProductExtras({
  itemName,
  line,
  onSearch,
  onChange,
}: SavedProductExtrasProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  return (
    <View style={styles.extras}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.line, { color: colors.inkMuted }]}
      >
        {line}
      </Text>
      <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
        <TextButton
          label="검색으로 찾기"
          accessibilityLabel={`${itemName} 검색으로 찾기`}
          textStyle="footnote"
          onPress={onSearch}
        />
        {onChange !== null && (
          <TextButton
            label={COUPANG_SAVE_TEXT.entryChange}
            accessibilityLabel={`${itemName} ${COUPANG_SAVE_TEXT.entryChange}`}
            accessibilityHint={COUPANG_SAVE_TEXT.entryHint}
            textStyle="footnote"
            onPress={onChange}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  extras: { marginTop: space.xs },
  line: { ...font.footnote, fontVariant: ["tabular-nums"] },
  buttons: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  buttonsStacked: { flexDirection: "column", gap: 0 },
});
