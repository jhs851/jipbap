import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { CarbFatStandard } from "../../../domain/carb-fat-standard.ts";
import type { NutritionStandard } from "../../../domain/settings.ts";
import type { DayView } from "../../../domain/week-plan-view.ts";
import { font, fontScale, fontWeight, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { OutlinePill } from "../ui/outline-pill";
import {
  DAY_STATUS_FULL,
  DAY_STATUS_READER,
  dayStatusColor,
  dayStatusKindOf,
} from "./day-status";
import {
  CARB_FAT_ESTIMATED_LABEL,
  CARB_FAT_ESTIMATED_READER,
  formatCarbFatReference,
  formatDayShort,
  formatKcal,
  formatStandard,
  forReader,
  joinBreakingAfterDots,
  macroParts,
} from "./plan-format";

type DaySummaryProps = {
  day: DayView;
  isToday: boolean;
  standard: NutritionStandard;
  carbFatStandard: CarbFatStandard;
};

/**
 * 고른 하루 요약 (docs/design-v2.md 2.5, 13.2, 22.1). 세 줄: 날짜와 하루 칼로리 / 상태 문구와 기준 /
 * 탄수·단백질·지방과 참고값. 셋째 줄 왼쪽이 넘치면 `·` 다음에서만 줄이 바뀐다.
 * 셋째 줄은 보여 주기만 한다: 상태 기호·상태색이 없고 참고값보다 많거나 적어도 모양이 같다 (판정은 칼로리·단백질만).
 * 합계와 판정은 서버 값 그대로다. 판정 제외인 날은 기준 글자를 두지 않는다.
 * 한 줄에 다 들어가지 않으면 오른쪽 덩어리가 아래 줄로 내려가 왼쪽 정렬, 글자 배율 1.5 이상이면 늘 네 줄.
 * VoiceOver는 세 줄을 하나로 읽는다.
 */
export function DaySummary({
  day,
  isToday,
  standard,
  carbFatStandard,
}: DaySummaryProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const kind = dayStatusKindOf(day.verdict);
  const title = isToday
    ? `${formatDayShort(day.date)} · 오늘`
    : formatDayShort(day.date);
  const totals = formatKcal(day.verdict.kcal);
  const standardText =
    kind === "excluded"
      ? null
      : formatStandard(standard.dailyKcal, standard.dailyProteinG);
  const macros = macroParts(
    day.carbFat.carbG,
    day.verdict.proteinG,
    day.carbFat.fatG,
  );
  const reference =
    kind === "excluded"
      ? null
      : formatCarbFatReference(
          carbFatStandard.dailyCarbG,
          carbFatStandard.dailyFatG,
        );
  const readerParts = [title, totals, DAY_STATUS_READER[kind]];
  if (standardText !== null) readerParts.push(standardText);
  readerParts.push(...macros);
  if (day.carbFat.estimated) readerParts.push(CARB_FAT_ESTIMATED_READER);
  if (reference !== null) readerParts.push(reference);

  return (
    <View
      accessible
      accessibilityLabel={forReader(readerParts.join(", "))}
      style={styles.summary}
      testID="day-summary"
    >
      <View style={[styles.line, stacked && styles.stacked]}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.title, { color: colors.ink }]}
        >
          {title}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.totals, { color: colors.ink }]}
        >
          {totals}
        </Text>
      </View>
      <View style={[styles.line, stacked && styles.stacked]}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.status, { color: colors[dayStatusColor(kind)] }]}
        >
          {DAY_STATUS_FULL[kind]}
        </Text>
        {standardText !== null && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.standard, { color: colors.inkMuted }]}
          >
            {standardText}
          </Text>
        )}
      </View>
      <View style={[styles.line, stacked && styles.stacked]}>
        <View style={styles.carbFat}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.carbFatText, { color: colors.inkMuted }]}
          >
            {joinBreakingAfterDots(macros)}
          </Text>
          {day.carbFat.estimated && (
            <OutlinePill label={CARB_FAT_ESTIMATED_LABEL} />
          )}
        </View>
        {reference !== null && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.standard, { color: colors.inkMuted }]}
          >
            {reference}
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
  carbFat: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    flexShrink: 1,
    maxWidth: "100%",
    gap: space.xs,
  },
  carbFatText: {
    ...font.subheadline,
    flexShrink: 1,
    fontVariant: ["tabular-nums"],
  },
});
