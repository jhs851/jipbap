import { Fragment } from "react";
import { StyleSheet, Text, View } from "react-native";
import { font } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { TextButton } from "../ui/text-button";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { formatWeekRange } from "./plan-format";
import { useUpcomingRememberedMeals } from "./remembered-meals-requests";
import { OTHER_WEEKS_REMEMBERED } from "./remembered-messages";
import { useWeekPlan } from "./use-week-plan";

type OtherWeeksRememberedProps = {
  /** 보고 있는 주. 이 주의 기억은 빼고 센다 */
  weekStart: string;
  today: string;
};

/**
 * "다른 주에도 기억해 둔 일정이 있습니다:" 한 줄 (docs/design-v2.md 22.5, B-7). footnote inkMuted 글 뒤에
 * 주마다 글자 버튼 `{12.14(월) ~ 12.20(일)} {2}개`(footnote 600 accent, 쉼표로 이음). 누르면 그 주로 넘어간다
 * (2.3 주 이동과 같다). 보고 있는 주 말고 기억이 있는 주가 없으면 아무것도 그리지 않는다.
 * 기억은 앞으로의 주에만 있어 그 주로 넘어가기 전에는 볼 길이 없어서 둔다.
 * 읽는 중이거나 읽지 못하면 그리지 않는다 (명세에 상태가 없다. 보고에 적었다).
 */
export function OtherWeeksRemembered({
  weekStart,
  today,
}: OtherWeeksRememberedProps) {
  const colors = useColors();
  const { goToWeek } = useViewedWeek();
  // 보고 있는 주 식단을 다시 읽으면 함께 다시 읽는다 (당겨서 새로 고침·다시 나타남·대화 적용 뒤)
  const planReadAt = useWeekPlan(weekStart).dataUpdatedAt;
  const query = useUpcomingRememberedMeals(planReadAt);
  const weeks = (query.data ?? []).filter(
    (week) => week.weekStart !== weekStart && week.meals.length > 0,
  );
  if (weeks.length === 0) return null;

  return (
    <View style={styles.line} testID="other-weeks-remembered">
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.inkMuted }]}
      >
        {`${OTHER_WEEKS_REMEMBERED} `}
      </Text>
      {weeks.map((week, index) => {
        const label = `${formatWeekRange(week.weekStart, today)} ${week.meals.length}개`;
        return (
          <Fragment key={week.weekStart}>
            {index > 0 && (
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.text, { color: colors.inkMuted }]}
              >
                {", "}
              </Text>
            )}
            <TextButton
              label={label}
              accessibilityLabel={`${label}, 그 주로 가기`}
              textStyle="footnote"
              onPress={() => goToWeek(week.weekStart)}
            />
          </Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  text: { ...font.footnote },
});
