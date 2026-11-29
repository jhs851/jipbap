import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { NutritionStandard } from "../../../domain/settings.ts";
import type { DayView } from "../../../domain/week-plan-view.ts";
import { font, fontScale, fontWeight, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import {
  DAY_STATUS_FULL,
  DAY_STATUS_READER,
  dayStatusColor,
  dayStatusKindOf,
} from "./day-status";
import {
  formatDayShort,
  formatNutrition,
  formatStandard,
  forReader,
} from "./plan-format";

type DaySummaryProps = {
  day: DayView;
  isToday: boolean;
  standard: NutritionStandard;
};

/**
 * 고른 하루 요약 (docs/design-v2.md 2.5). 두 줄: 날짜와 하루 합계 / 상태 문구와 기준.
 * 합계와 판정은 서버 값 그대로다. 판정 제외인 날은 기준 글자를 두지 않는다.
 * 한 줄에 다 들어가지 않으면 오른쪽 덩어리가 아래 줄로 내려가 왼쪽 정렬, 글자 배율 1.5 이상이면 늘 네 줄.
 * VoiceOver는 두 줄을 하나로 읽는다.
 */
export function DaySummary({ day, isToday, standard }: DaySummaryProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const kind = dayStatusKindOf(day.verdict);
  const title = isToday
    ? `${formatDayShort(day.date)} · 오늘`
    : formatDayShort(day.date);
  const totals = formatNutrition(day.verdict.kcal, day.verdict.proteinG);
  const standardText =
    kind === "excluded"
      ? null
      : formatStandard(standard.dailyKcal, standard.dailyProteinG);
  const readerParts = [title, totals, DAY_STATUS_READER[kind]];
  if (standardText !== null) readerParts.push(standardText);

  return (
    <View
      accessible
      accessibilityLabel={forReader(readerParts.join(", "))}
      style={styles.summary}
      testID="day-summary"
    >
      <View style={[styles.line, stacked && styles.stacked]}>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.totals, { color: colors.ink }]}>{totals}</Text>
      </View>
      <View style={[styles.line, stacked && styles.stacked]}>
        <Text style={[styles.status, { color: colors[dayStatusColor(kind)] }]}>
          {DAY_STATUS_FULL[kind]}
        </Text>
        {standardText !== null && (
          <Text style={[styles.standard, { color: colors.inkMuted }]}>
            {standardText}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { paddingHorizontal: space.md, gap: space.xxs },
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  title: { ...font.title3, fontVariant: ["tabular-nums"] },
  totals: { ...font.headline, fontVariant: ["tabular-nums"] },
  status: { ...font.subheadline, fontWeight: fontWeight.semibold },
  standard: { ...font.footnote, fontVariant: ["tabular-nums"] },
});
