import { StyleSheet, Text, View } from "react-native";
import type { RecipeImpact } from "../../../domain/ingredient-manage.ts";
import { forReader } from "../plan/plan-format";
import { RecipeIcon } from "../recipes/recipe-icon";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import { impactLines } from "./change-confirm-text";

type ImpactRowProps = {
  impact: RecipeImpact;
  ingredientName: string;
  /** 다시 계산하는 칸이면 줄 바꿈·칼로리·단백질 줄, ★17 칸이면 이 글 한 줄 */
  keptLine: string | null;
  showLineChange: boolean;
};

/**
 * 바뀌는 것 확인 화면의 레시피 칸 (design-v3 58.4 표): 그림 28 + 12 + 이름과 알약(두 끼·비활성·휴지통),
 * 이름 시작점에서 (단위 바꾸기만) 줄 바꿈 → 칼로리 → 단백질 → 0으로 계산. ★17 칸은 이름 줄 + 그대로 둔다는 글.
 * 누를 수 없고 VoiceOver는 칸 하나를 한 덩어리로 읽는다.
 */
export function ImpactRow({
  impact,
  ingredientName,
  keptLine,
  showLineChange,
}: ImpactRowProps) {
  const colors = useColors();
  const pills = [
    ...(impact.twoMeals ? ["두 끼"] : []),
    ...(impact.isActive ? [] : ["비활성"]),
    ...(impact.inTrash ? ["휴지통"] : []),
  ];
  const lines = impactLines(impact, ingredientName, showLineChange);
  const reader =
    keptLine === null
      ? lines.reader
      : [impact.name, ...pills, keptLine].join(", ");
  const muted = [styles.sub, { color: colors.inkMuted }];
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={forReader(reader)}
      testID={`impact-${impact.id}`}
    >
      <View style={styles.icon}>
        <RecipeIcon protein={impact.mainProtein} size="list" />
      </View>
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.name, { color: colors.ink }]}
          >
            {impact.name}
          </Text>
          {pills.map((pill) => (
            <OutlinePill key={pill} label={pill} />
          ))}
        </View>
        {keptLine !== null ? (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.footnote, { color: colors.inkMuted }]}
          >
            {keptLine}
          </Text>
        ) : (
          <>
            {lines.lineChange !== null && (
              <Text lineBreakStrategyIOS="hangul-word" style={muted}>
                {lines.lineChange}
              </Text>
            )}
            <Text lineBreakStrategyIOS="hangul-word" style={muted}>
              {lines.kcal}
            </Text>
            <Text lineBreakStrategyIOS="hangul-word" style={muted}>
              {lines.protein}
            </Text>
            {lines.zero !== null && (
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.footnote, { color: colors.inkMuted }]}
              >
                {lines.zero}
              </Text>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    // 그림은 이름 첫 줄과 위를 맞춘다 (39.3, 휴지통 칸과 같은 규칙)
    alignItems: "flex-start",
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  // 그림과 글자 사이 12 (8 + 4, design-v3 39.3)
  icon: { marginRight: space.xxs },
  text: { flex: 1 },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xxs,
  },
  name: { ...font.headline, flexShrink: 1, marginRight: space.xxs },
  sub: {
    ...font.subheadline,
    marginTop: space.xxs,
    fontVariant: ["tabular-nums"],
  },
  footnote: { ...font.footnote, marginTop: space.xxs },
});
