import { StyleSheet, Text } from "react-native";
import { font, fontWeight, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import type { ValueLine } from "./change-confirm-text";

/**
 * 레시피 영향 칸의 칼로리·단백질 줄 (design-v3 58.4 표 3·4번): `subheadline` `inkMuted`, 끝에 한 칸 띄우고 `(오름)`·`(내림)`.
 * 방향 표시만 600 `ink`로 굵기를 바꾼다. 색은 쓰지 않는다 (글자가 방향이다).
 */
export function ImpactValueLine({ line }: { line: ValueLine }) {
  const colors = useColors();
  return (
    <Text
      lineBreakStrategyIOS="hangul-word"
      style={[styles.line, { color: colors.inkMuted }]}
    >
      {line.text}
      {line.direction !== null && (
        <>
          {" "}
          <Text style={[styles.direction, { color: colors.ink }]}>
            {line.direction}
          </Text>
        </>
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: {
    ...font.subheadline,
    marginTop: space.xxs,
    fontVariant: ["tabular-nums"],
  },
  direction: { fontWeight: fontWeight.semibold },
});
