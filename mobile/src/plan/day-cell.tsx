import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { weekdayOf } from "../../../domain/date.ts";
import {
  font,
  fontScale,
  fontWeight,
  radius,
  size,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SkeletonBlock } from "../ui/skeleton-block";
import {
  DAY_STATUS_READER,
  DAY_STATUS_SHORT,
  DAY_STATUS_SHORT_LETTERS,
  type DayStatusKind,
  dayStatusColor,
  NO_PLAN_READER,
  NO_PLAN_SHORT,
} from "./day-status";
import { dayOfMonth, formatDayForReader, WEEKDAY_SHORT } from "./plan-format";

/** 2.5의 칸 안 값 가운데 1.15 토큰 목록에 없는 것 (보고에 적었다) */
const CELL = {
  /** 요일 → 날짜 → 상태 사이 */
  innerGap: 2,
  /** 날짜 원의 가장 작은 지름 */
  dateCircleMin: 24,
  /** 날짜 원 지름 = 날짜 글자 줄 높이 + 4 */
  dateCirclePad: 4,
  /** 오늘 동그라미 테두리 */
  todayRing: 1.5,
  /** 상태 표시 자리의 로딩 뼈대 (2.10: 16 × 24) */
  skeleton: { height: 16, width: 24 },
} as const;

/** 칸의 상태: 판정 결과, 식단 없음(null), 불러오는 중 */
export type DayCellStatus = DayStatusKind | null | "loading";

type DayCellProps = {
  date: string;
  status: DayCellStatus;
  isToday: boolean;
  selected: boolean;
  /** 식단 없는 주: 누를 수 없다 */
  disabled: boolean;
  onPress: () => void;
};

function readerName(
  date: string,
  status: DayCellStatus,
  isToday: boolean,
): string {
  const letters =
    status === null || status === "loading"
      ? null
      : DAY_STATUS_SHORT_LETTERS[status];
  const head = `${WEEKDAY_SHORT[weekdayOf(date)]} ${dayOfMonth(date)}${letters === null ? "" : ` ${letters}`}`;
  const parts = [head, formatDayForReader(date)];
  if (isToday) parts.push("오늘");
  if (status === null) parts.push(NO_PLAN_READER);
  else if (status !== "loading") parts.push(DAY_STATUS_READER[status]);
  return parts.join(", ");
}

/**
 * 요일 줄의 칸 하나 (docs/design-v2.md 2.5): 요일, 날짜 숫자(오늘이면 동그라미), 좁은 곳 상태 표시.
 * 칸 전체가 누르는 영역. 고른 날은 바탕 accent, 칸 안 글자는 모두 onAccent.
 * 글자 배율은 1.3까지만 커진다 (1.5).
 */
export function DayCell({
  date,
  status,
  isToday,
  selected,
  disabled,
  onPress,
}: DayCellProps) {
  const colors = useColors();
  const scale = Math.min(useWindowDimensions().fontScale, fontScale.dayRowMax);
  const circle = Math.max(
    CELL.dateCircleMin,
    font.subheadline.lineHeight * scale + CELL.dateCirclePad,
  );
  const ink = selected ? colors.onAccent : colors.ink;
  const muted = selected ? colors.onAccent : colors.inkMuted;
  const statusColor =
    status === "loading"
      ? muted
      : selected
        ? colors.onAccent
        : colors[dayStatusColor(status)];

  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={readerName(date, status, isToday)}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      containerStyle={styles.container}
      style={[
        styles.cell,
        { backgroundColor: selected ? colors.accent : colors.surface },
      ]}
    >
      <Text
        maxFontSizeMultiplier={fontScale.dayRowMax}
        style={[styles.weekday, { color: muted }]}
      >
        {WEEKDAY_SHORT[weekdayOf(date)]}
      </Text>
      <View
        style={[
          styles.dateCircle,
          { width: circle, height: circle, borderRadius: circle / 2 },
          isToday && {
            borderWidth: CELL.todayRing,
            borderColor: selected ? colors.onAccent : colors.accent,
          },
        ]}
      >
        <Text
          maxFontSizeMultiplier={fontScale.dayRowMax}
          style={[styles.date, { color: ink }]}
        >
          {dayOfMonth(date)}
        </Text>
      </View>
      {status === "loading" ? (
        <SkeletonBlock
          width={CELL.skeleton.width}
          height={CELL.skeleton.height}
        />
      ) : (
        <Text
          maxFontSizeMultiplier={fontScale.dayRowMax}
          style={[styles.status, { color: statusColor }]}
        >
          {status === null ? NO_PLAN_SHORT : DAY_STATUS_SHORT[status]}
        </Text>
      )}
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  cell: {
    flexGrow: 1,
    minHeight: size.dayCell,
    borderRadius: radius.control,
    alignItems: "center",
    paddingVertical: space.xxs,
    gap: CELL.innerGap,
  },
  weekday: { ...font.caption1 },
  dateCircle: { alignItems: "center", justifyContent: "center" },
  date: {
    ...font.subheadline,
    fontWeight: fontWeight.semibold,
    fontVariant: ["tabular-nums"],
  },
  status: { ...font.caption1, fontWeight: fontWeight.semibold },
});
