import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { DayView, MealView } from "../../../domain/week-plan-view.ts";
import {
  type ColorToken,
  font,
  fontScale,
  fontWeight,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import {
  DAY_STATUS_READER,
  DAY_STATUS_SHORT,
  dayStatusColor,
  dayStatusKindOf,
} from "./day-status";
import { formatDayForReader, formatDayShort, SLOT_LABELS } from "./plan-format";

/** 2.4의 값 가운데 1.15 토큰 목록에 없는 것 (보고에 적었다) */
const ROW = {
  /** 날 칸 최소 높이 */
  minHeight: 56,
  /** 왼쪽 열(날짜·상태) 폭 */
  dateColumnWidth: 72,
} as const;

/** 메뉴 이름. 외식·스킵·치팅은 고정 낱말을 inkMuted로 (2.4) */
function menuOf(meal: MealView | undefined): {
  text: string;
  color: ColorToken;
} {
  if (meal === undefined) return { text: "", color: "inkMuted" };
  switch (meal.kind) {
    case "recipe":
      return { text: meal.recipe.name, color: "ink" };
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
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const kind = dayStatusKindOf(day.verdict);
  const lunch = menuOf(day.meals.find((meal) => meal.slot === "lunch"));
  const dinner = menuOf(day.meals.find((meal) => meal.slot === "dinner"));
  const label = [
    formatDayShort(day.date),
    formatDayForReader(day.date),
    DAY_STATUS_READER[kind],
    `${SLOT_LABELS.lunch} ${lunch.text}`,
    `${SLOT_LABELS.dinner} ${dinner.text}`,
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
      <View style={!stacked && styles.dateColumn}>
        <Text style={[styles.date, { color: colors.ink }]}>
          {formatDayShort(day.date)}
        </Text>
        <Text style={[styles.status, { color: colors[dayStatusColor(kind)] }]}>
          {DAY_STATUS_SHORT[kind]}
        </Text>
      </View>
      <View style={styles.menus}>
        {[
          { slot: SLOT_LABELS.lunch, menu: lunch },
          { slot: SLOT_LABELS.dinner, menu: dinner },
        ].map(({ slot, menu }) => (
          <View key={slot} style={styles.menuLine}>
            <Text style={[styles.slot, { color: colors.inkMuted }]}>
              {slot}
            </Text>
            <Text style={[styles.menu, { color: colors[menu.color] }]}>
              {menu.text}
            </Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: ROW.minHeight,
    flexDirection: "row",
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
  },
  stacked: { flexDirection: "column" },
  dateColumn: { width: ROW.dateColumnWidth },
  date: {
    ...font.subheadline,
    fontWeight: fontWeight.semibold,
    fontVariant: ["tabular-nums"],
  },
  status: { ...font.caption1, fontWeight: fontWeight.semibold },
  menus: { flex: 1 },
  menuLine: { flexDirection: "row", alignItems: "baseline", gap: space.xxs },
  menu: { ...font.subheadline, flex: 1 },
  slot: { ...font.footnote },
});
