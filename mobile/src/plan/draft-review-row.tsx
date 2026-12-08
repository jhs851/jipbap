import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { DayView, MealView } from "../../../domain/week-plan-view.ts";
import { RecipeIcon } from "../recipes/recipe-icon";
import {
  type ColorToken,
  font,
  fontScale,
  fontWeight,
  size,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import {
  DAY_STATUS_READER,
  DAY_STATUS_SHORT,
  dayStatusColor,
  dayStatusKindOf,
} from "./day-status";
import { LEFTOVER_SLOT_SUFFIX } from "./leftover-messages";
import { formatDayForReader, formatDayShort, SLOT_LABELS } from "./plan-format";

/** 메뉴 이름. 외식·스킵·치팅은 고정 낱말을 inkMuted로 (2.4) */
function menuOf(meal: MealView | undefined): {
  text: string;
  color: ColorToken;
  /** 그림 (design-v3 39.3). 외식·스킵·치팅은 undefined(빈 16 + 4) */
  protein?: string | null;
  /** 남은 끼니 칸이면 이름 뒤 ` · 남은 끼니` (design-v3 38.6) */
  leftover?: boolean;
} {
  if (meal === undefined) return { text: "", color: "inkMuted" };
  switch (meal.kind) {
    case "recipe":
      return {
        text: meal.recipe.name,
        color: "ink",
        protein: meal.recipe.mainProtein,
        leftover: meal.leftover?.role === "leftover",
      };
    case "eat_out":
      return { text: "외식", color: "inkMuted" };
    case "skip":
      return { text: "스킵", color: "inkMuted" };
    case "cheat":
      return { text: "치팅밀", color: "inkMuted" };
  }
}

type DraftReviewRowProps = {
  day: DayView;
  onPress: () => void;
};

/**
 * 초안 훑어보기의 날 칸 하나 (docs/design-v2.md 2.4).
 * 왼쪽 열: `월 11.30`과 좁은 곳 상태 표시. 오른쪽 열: 점심·저녁 메뉴 이름 (간식은 넣지 않는다).
 * 누르면 그 날이 골라진다. 누르는 동안 바탕 surfaceMuted. 글자 배율 1.5 이상이면 두 열을 위아래로 쌓는다.
 */
export function DraftReviewRow({ day, onPress }: DraftReviewRowProps) {
  const colors = useColors();
  const scale = useWindowDimensions().fontScale;
  const stacked = scale >= fontScale.stackAt;
  const kind = dayStatusKindOf(day.verdict);
  const lunch = menuOf(day.meals.find((meal) => meal.slot === "lunch"));
  const dinner = menuOf(day.meals.find((meal) => meal.slot === "dinner"));
  const label = [
    formatDayShort(day.date),
    formatDayForReader(day.date),
    DAY_STATUS_READER[kind],
    `${SLOT_LABELS.lunch} ${lunch.text}${lunch.leftover ? `, ${LEFTOVER_SLOT_SUFFIX}` : ""}`,
    `${SLOT_LABELS.dinner} ${dinner.text}${dinner.leftover ? `, ${LEFTOVER_SLOT_SUFFIX}` : ""}`,
  ].join(", ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="두 번 탭하면 아래에 그 날의 세 끼가 보입니다"
      onPress={onPress}
      testID={`draft-review-${day.date}`}
      style={({ pressed }) => [
        styles.row,
        stacked && styles.stacked,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View
        style={
          // 왼쪽 열 폭은 글자 배율을 곱한다. 1.5 이상은 두 열을 쌓으므로 쓰지 않는다 (2.4)
          stacked ? null : { width: size.overviewDateColumn * scale }
        }
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.date, { color: colors.ink }]}
        >
          {formatDayShort(day.date)}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.status, { color: colors[dayStatusColor(kind)] }]}
        >
          {DAY_STATUS_SHORT[kind]}
        </Text>
      </View>
      <View style={styles.menus}>
        {[
          { slot: SLOT_LABELS.lunch, menu: lunch },
          { slot: SLOT_LABELS.dinner, menu: dinner },
        ].map(({ slot, menu }) => (
          <View key={slot} style={styles.menuLine}>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.slot, { color: colors.inkMuted }]}
            >
              {slot}
            </Text>
            <View style={styles.menuWithIcon}>
              {/* 그림 16 + 4, 메뉴 이름 첫 줄 가운데 (design-v3 39.3) */}
              <View
                style={[
                  styles.iconSlot,
                  { height: font.subheadline.lineHeight * scale },
                ]}
              >
                <RecipeIcon protein={menu.protein} size="inline" />
              </View>
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.menu, { color: colors[menu.color] }]}
              >
                {menu.text}
                {menu.leftover === true && (
                  <Text style={[styles.leftover, { color: colors.inkMuted }]}>
                    {` · ${LEFTOVER_SLOT_SUFFIX}`}
                  </Text>
                )}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.overviewRow,
    flexDirection: "row",
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
  },
  stacked: { flexDirection: "column" },
  date: {
    ...font.subheadline,
    fontWeight: fontWeight.semibold,
    fontVariant: ["tabular-nums"],
  },
  status: { ...font.caption1, fontWeight: fontWeight.semibold },
  menus: { flex: 1 },
  menuLine: { flexDirection: "row", alignItems: "baseline", gap: space.xxs },
  menuWithIcon: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  iconSlot: { justifyContent: "center" },
  menu: { ...font.subheadline, flex: 1 },
  slot: { ...font.footnote },
  leftover: { ...font.footnote },
});
