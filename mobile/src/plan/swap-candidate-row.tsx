import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { SwapCandidateView } from "../../../domain/week-plan-view.ts";
import { RecipeIcon } from "../recipes/recipe-icon";
import { font, fontWeight, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import { SfSymbol } from "../ui/sf-symbol";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { formatNutrition, forReader } from "./plan-format";

type SwapCandidateRowProps = {
  candidate: SwapCandidateView;
  /** 기준 벗어남인 날: 판정 줄을 붙인다 (2.8) */
  showJudgement: boolean;
  saving: boolean;
  disabled: boolean;
  onPress: () => void;
};

/**
 * 교체 후보 한 줄 (docs/design-v2.md 2.8): 이름, 영양, (기준 벗어남인 날) 판정 줄, (간식이 함께 바뀌면) 간식 줄.
 * 줄 전체가 누르는 영역이고, 누르면 확인 없이 바로 저장한다. 저장 중에는 오른쪽 끝에 처리 중 표시.
 */
export function SwapCandidateRow({
  candidate,
  showJudgement,
  saving,
  disabled,
  onPress,
}: SwapCandidateRowProps) {
  const colors = useColors();
  // 누르는 동안 바탕은 시트 안 묶음 칸 규칙 (design-v3 33.2-1)
  const groupColors = useSheetGroupColors();
  const { recipe, snackChange, staysMissed } = candidate;
  const nutrition = formatNutrition(recipe.kcal, recipe.proteinG);
  const judgement = staysMissed ? "! 넣어도 기준 벗어남" : "✓ 넣으면 기준 충족";
  const snackLine =
    snackChange === null ? null : `간식도 함께 바뀜 → ${snackChange.to.name}`;
  const readerParts = [
    recipe.twoMeals === true ? `${recipe.name}, 두 끼` : recipe.name,
    nutrition,
  ];
  if (showJudgement) readerParts.push(judgement.slice(2));
  if (snackLine !== null) readerParts.push(snackLine);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={forReader(readerParts.join(", "))}
      accessibilityState={{ disabled, busy: saving }}
      disabled={disabled}
      onPress={onPress}
      testID={`swap-candidate-${recipe.id}`}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: groupColors.pressed },
      ]}
    >
      {/* 그림 24 + 12 (design-v3 39.3) */}
      <View style={styles.icon}>
        <RecipeIcon protein={recipe.mainProtein} size="meal" />
      </View>
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.name, { color: colors.ink }]}
          >
            {recipe.name}
          </Text>
          {recipe.twoMeals === true && <OutlinePill label="두 끼" />}
        </View>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.detail, { color: colors.inkMuted }]}
        >
          {nutrition}
        </Text>
        {showJudgement && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[
              styles.judgement,
              { color: staysMissed ? colors.warn : colors.ok },
            ]}
          >
            {judgement}
          </Text>
        )}
        {snackLine !== null && (
          <View style={styles.snack}>
            <SfSymbol
              name="info.circle.fill"
              textStyle="footnote"
              color={colors.warn}
            />
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.snackText, { color: colors.warn }]}
            >
              {snackLine}
            </Text>
          </View>
        )}
      </View>
      {saving && <ActivityIndicator accessibilityLabel="저장 중" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.hit,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  icon: { marginRight: space.xxs },
  text: { flex: 1 },
  nameLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
  },
  name: { ...font.headline, flexShrink: 1 },
  detail: { ...font.subheadline, fontVariant: ["tabular-nums"] },
  judgement: { ...font.subheadline, fontWeight: fontWeight.semibold },
  snack: { flexDirection: "row", alignItems: "flex-start", gap: space.xxs },
  snackText: { ...font.footnote, flex: 1 },
});
