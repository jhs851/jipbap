import { StyleSheet, Text, View } from "react-native";
import type { MealView } from "../../../domain/week-plan-view.ts";
import { type ColorToken, font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { MealMenu } from "./meal-menu";
import { formatNutrition, forReader, SLOT_LABELS } from "./plan-format";
import type { Notice } from "./plan-notices-context";

/** 칸 오른쪽 안쪽 여백 (2.6: 12) */
const PADDING_RIGHT = space.sm;

type MealRowProps = {
  meal: MealView;
  /** 과거 주: "…" 단추가 없다 */
  readOnly: boolean;
  /** 다른 저장이 진행 중: "…"를 누를 수 없다 (2.7) */
  busy: boolean;
  /** 칸 안 알림 (간식이 함께 바뀜 등, 2.6) */
  notice: Notice | null;
  /** 교체 시트를 연다 (F2-05) */
  onSwap: () => void;
};

/** kind별 둘째·셋째 줄 (docs/design-v2.md 2.6 표) */
function linesOf(meal: MealView): {
  name: string;
  nameColor: ColorToken;
  detail: string;
} {
  switch (meal.kind) {
    case "recipe":
      return {
        name: meal.recipe.name,
        nameColor: "ink",
        detail: formatNutrition(meal.recipe.kcal, meal.recipe.proteinG),
      };
    case "eat_out":
      return { name: "외식", nameColor: "inkMuted", detail: "장보기에서 빠짐" };
    case "skip":
      return { name: "스킵", nameColor: "inkMuted", detail: "장보기에서 빠짐" };
    case "cheat":
      return {
        name: "치팅밀",
        nameColor: "inkMuted",
        detail: "자유 메뉴 · 요일과 끼니는 설정에서",
      };
  }
}

/**
 * 끼니 칸 하나 (docs/design-v2.md 2.6): 끼니 이름 → 메뉴 이름(또는 외식·스킵·치팅밀) → 영양 또는 설명, 오른쪽 "…".
 * 치팅 칸은 "…" 자리를 비워 둔다. 과거 주는 "…"가 없다. 메뉴 이름은 자르지 않고 줄을 바꾼다.
 */
export function MealRow({
  meal,
  readOnly,
  busy,
  notice,
  onSwap,
}: MealRowProps) {
  const colors = useColors();
  const slot = SLOT_LABELS[meal.slot];
  const { name, nameColor, detail } = linesOf(meal);

  return (
    <View style={styles.row} testID={`meal-${meal.slot}`}>
      <View style={styles.text}>
        <View
          accessible
          accessibilityLabel={forReader([slot, name, detail].join(", "))}
        >
          <Text style={[styles.slot, { color: colors.inkMuted }]}>{slot}</Text>
          <Text style={[styles.name, { color: colors[nameColor] }]}>
            {name}
          </Text>
          <Text style={[styles.detail, { color: colors.inkMuted }]}>
            {detail}
          </Text>
        </View>
        {notice !== null && (
          <View style={styles.notice}>
            <NoticeLine kind={notice.kind} text={notice.text} />
          </View>
        )}
      </View>
      {!readOnly &&
        (meal.kind === "recipe" ? (
          <MealMenu
            label={`${slot} 바꾸기`}
            disabled={busy}
            items={[
              {
                label: "교체",
                icon: "arrow.triangle.2.circlepath",
                onPress: onSwap,
              },
            ]}
          />
        ) : (
          // 치팅 칸은 "…" 자리를 비워 둔다 (2.6). 외식·스킵의 해제 메뉴는 F2-06에서 단다.
          <View style={styles.emptyButtonSlot} />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.mealRow,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xs,
    paddingLeft: space.md,
    paddingRight: PADDING_RIGHT,
  },
  text: { flex: 1 },
  slot: { ...font.footnote },
  name: { ...font.headline },
  detail: { ...font.subheadline, fontVariant: ["tabular-nums"] },
  emptyButtonSlot: { width: size.moreButton },
  notice: { marginTop: space.xxs },
});
