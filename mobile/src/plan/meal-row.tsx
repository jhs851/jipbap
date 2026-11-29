import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import type { MealView } from "../../../domain/week-plan-view.ts";
import { type ColorToken, font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { MealMenu, type MealMenuItem } from "./meal-menu";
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
  /** 외식·스킵으로 표시 (F2-06) */
  onMarkOut: (kind: "eat_out" | "skip") => void;
  /** 외식·스킵 해제 (F2-06) */
  onReleaseOut: () => void;
  /** 이 칸의 저장이 진행 중이면 그 동작 ("…" 자리에 처리 중 표시, 2.6·2.7) */
  saving: "mark" | "release" | "swap" | null;
};

const SAVING_READER = {
  mark: "표시 중",
  release: "해제 중",
  swap: "저장 중",
} as const;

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
  onMarkOut,
  onReleaseOut,
  saving,
}: MealRowProps) {
  const colors = useColors();
  const slot = SLOT_LABELS[meal.slot];
  const { name, nameColor, detail } = linesOf(meal);

  function menuOf() {
    if (saving !== null) {
      return (
        <View style={styles.buttonSlot}>
          <ActivityIndicator accessibilityLabel={SAVING_READER[saving]} />
        </View>
      );
    }
    // 치팅 칸은 "…" 자리를 비워 둔다 (2.6)
    if (meal.kind === "cheat") return <View style={styles.buttonSlot} />;
    const items: MealMenuItem[] =
      meal.kind === "recipe"
        ? [
            {
              label: "교체",
              icon: "arrow.triangle.2.circlepath",
              onPress: onSwap,
            },
            {
              label: "외식으로 표시",
              icon: "fork.knife",
              onPress: () => onMarkOut("eat_out"),
            },
            {
              label: "스킵으로 표시",
              icon: "forward.end",
              onPress: () => onMarkOut("skip"),
            },
          ]
        : [
            {
              label: meal.kind === "eat_out" ? "외식 해제" : "스킵 해제",
              icon: "arrow.uturn.backward",
              onPress: onReleaseOut,
            },
          ];
    return <MealMenu label={`${slot} 바꾸기`} disabled={busy} items={items} />;
  }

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
      {!readOnly && menuOf()}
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
  buttonSlot: {
    width: size.moreButton,
    alignItems: "center",
    justifyContent: "center",
  },
  notice: { marginTop: space.xxs },
});
