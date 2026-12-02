import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import type { MealRating } from "../../../domain/meal-rating.ts";
import type { Slot } from "../../../domain/recipe.ts";
import type { MealView } from "../../../domain/week-plan-view.ts";
import { radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { MealRow, type MealSaving } from "./meal-row";
import type { Notice } from "./plan-notices-context";

type MealGroupProps = {
  meals: readonly MealView[];
  readOnly: boolean;
  busy: boolean;
  noticeOf: (slot: Slot) => Notice | null;
  onSwap: (slot: Slot) => void;
  onMarkOut: (slot: Slot, kind: "eat_out" | "skip") => void;
  onReleaseOut: (slot: Slot, kind: "eat_out" | "skip") => void;
  onLeftover: (slot: Slot) => void;
  onRate: (slot: Slot, rating: MealRating | null) => void;
  savingOf: (slot: Slot) => MealSaving | null;
};

/**
 * 끼니 묶음 (docs/design-v2.md 2.6, 1.7 묶음 목록): 점심·간식·저녁 세 칸을 surface 바탕 둥근 사각형 하나에.
 * 칸 사이 구분선은 가장 얇은 선이고 글자 시작점(왼쪽 16)부터 오른쪽 끝까지.
 */
export function MealGroup({
  meals,
  readOnly,
  busy,
  noticeOf,
  onSwap,
  onMarkOut,
  onReleaseOut,
  onLeftover,
  onRate,
  savingOf,
}: MealGroupProps) {
  const colors = useColors();
  return (
    <View style={[styles.group, { backgroundColor: colors.surface }]}>
      {meals.map((meal, index) => (
        <Fragment key={meal.slot}>
          {index > 0 && (
            <View
              style={[styles.separator, { backgroundColor: colors.line }]}
            />
          )}
          <MealRow
            meal={meal}
            readOnly={readOnly}
            busy={busy}
            notice={noticeOf(meal.slot)}
            onSwap={() => onSwap(meal.slot)}
            onMarkOut={(kind) => onMarkOut(meal.slot, kind)}
            onReleaseOut={() =>
              onReleaseOut(meal.slot, meal.kind === "skip" ? "skip" : "eat_out")
            }
            onLeftover={() => onLeftover(meal.slot)}
            onRate={(rating) => onRate(meal.slot, rating)}
            saving={savingOf(meal.slot)}
          />
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: space.md,
  },
});
