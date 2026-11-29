import { StyleSheet, View } from "react-native";
import { weekDates } from "../../../domain/date.ts";
import type { DayView } from "../../../domain/week-plan-view.ts";
import { space } from "../theme/tokens";
import { DayCell, type DayCellStatus } from "./day-cell";
import { dayStatusKindOf } from "./day-status";

type DayRowProps = {
  weekStart: string;
  today: string;
  selectedDay: string;
  /** 불러오는 중이면 "loading", 식단 없는 주면 null */
  days: readonly DayView[] | null | "loading";
  onPickDay: (date: string) => void;
};

function statusOf(days: DayRowProps["days"], date: string): DayCellStatus {
  if (days === "loading") return "loading";
  const day = days?.find((candidate) => candidate.date === date);
  return day === undefined ? null : dayStatusKindOf(day.verdict);
}

/**
 * 요일 줄 (docs/design-v2.md 2.5): 월~일 7칸, 같은 폭, 칸 사이 4, 좌우 여백 16.
 * 요일·날짜는 주가 정해지는 즉시 보이고(불러오는 중에도), 상태 표시만 서버 값을 기다린다.
 * 식단 없는 주는 7칸이 `–`이고 누를 수 없으며 고른 날 표시가 없다.
 */
export function DayRow({
  weekStart,
  today,
  selectedDay,
  days,
  onPickDay,
}: DayRowProps) {
  const noPlan = days === null;
  return (
    <View style={styles.row} testID="day-row">
      {weekDates(weekStart).map((date) => (
        <DayCell
          key={date}
          date={date}
          status={statusOf(days, date)}
          isToday={date === today}
          selected={!noPlan && date === selectedDay}
          disabled={noPlan}
          onPress={() => onPickDay(date)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: space.xxs,
    paddingHorizontal: space.md,
  },
});
