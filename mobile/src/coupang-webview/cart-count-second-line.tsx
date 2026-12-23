import { StyleSheet, Text, View } from "react-native";
import { font } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type CartCountSecondLineProps = {
  /** confirmSecondLinePiecesOf의 조각 (앞말 / 수량 / `· 원래 …`) */
  pieces: string[];
};

/**
 * 담기 확인 품목 줄의 둘째 줄 (design-v3 54.5 "둘째 줄의 줄 바꿈", C-40).
 * 조각마다 글 하나를 가로로 놓고 줄이 차면 조각 단위로 넘긴다 — 숫자와 단위 사이에서 끊기지 않는다.
 * 조각 사이는 마지막이 아닌 조각 끝의 공백 하나. 이어 붙인 글은 둘째 줄 글과 같다.
 * VoiceOver는 조각이 아니라 줄 하나로 읽는다(조각은 접근성 요소가 아니다, 전처럼 한 글로).
 */
export function CartCountSecondLine({ pieces }: CartCountSecondLineProps) {
  const colors = useColors();
  const label = pieces.join(" ");

  return (
    <View accessible accessibilityLabel={label} style={styles.line}>
      {pieces.map((piece, index) => (
        <Text
          // 한 줄의 조각(앞말·수량·원래)은 글이 서로 다르다
          key={piece}
          lineBreakStrategyIOS="hangul-word"
          style={[styles.piece, { color: colors.inkMuted }]}
        >
          {index < pieces.length - 1 ? `${piece} ` : piece}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start" },
  piece: { ...font.subheadline },
});
