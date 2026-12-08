import type { ReactElement } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import type {
  RatingReminderSlot,
  RatingReminders,
} from "../../../domain/rating-reminder.ts";
import { type Colors, font, size, space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import { SelectRow } from "../ui/select-row";
import { SkeletonBlock } from "../ui/skeleton-block";
import { formatReminderTime, reminderTimeOptions } from "./reminder-time";

const SLOT_NAMES: Record<RatingReminderSlot, string> = {
  lunch: "점심",
  dinner: "저녁",
};

type Options = {
  /** 아직 설정을 읽지 못했으면 null (뼈대) */
  value: RatingReminders | null;
  notice: string | null;
  colors: Colors;
  /** 글자 배율 1.5 이상이면 라벨 아래에 스위치 (1.5 쌓기 규칙) */
  stacked: boolean;
  onChange: (next: RatingReminders) => void;
};

/**
 * 알림 묶음의 평가 요청 칸들 (docs/design-v2.md 11.5): 점심 평가 요청 스위치 → (켜져 있으면) 시각 → 저녁 … → 실패 문구.
 * 권한 상태와 상관없이 늘 보인다. 묶음(FormGroup)이 칸마다 구분선을 그으므로 칸 목록으로 돌려준다.
 * 시각은 고를 수 있는 30분 간격 값만 있는 iOS 메뉴로 고른다 (시스템 시각 고르기는 분 간격을 정할 수 없어서. 보고에 적음).
 */
export function ratingReminderRows({
  value,
  notice,
  colors,
  stacked,
  onChange,
}: Options): (ReactElement | null)[] {
  if (value === null) {
    // 설정을 읽는 동안: 칸 4개 자리 (11.5 "평가 요청 칸 4개 자리(176)만 뼈대")
    return [
      <View key="reminders-skeleton">
        <SkeletonBlock width="100%" height={size.row * 4} />
      </View>,
    ];
  }
  const rows: (ReactElement | null)[] = [];
  for (const slot of ["lunch", "dinner"] as const) {
    const name = SLOT_NAMES[slot];
    const reminder = value[slot];
    rows.push(
      <View
        key={`${slot}-switch`}
        style={[styles.row, stacked && styles.rowStacked]}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.ink }]}
        >
          {name} 평가 요청
        </Text>
        <Switch
          accessibilityLabel={`${name} 평가 요청`}
          value={reminder.enabled}
          onValueChange={(enabled) =>
            onChange({ ...value, [slot]: { ...reminder, enabled } })
          }
          testID={`settings-reminder-${slot}`}
          // RN의 iOS Switch는 기본 스타일에 alignSelf: "flex-start"를 넣어 줄의 alignItems: "center"를 무시하고 위에 붙는다
          // (심바 실기기 2026-12-01). 나란한 줄에서는 가운데로 되돌린다. 쌓인 줄은 라벨 아래 왼쪽이라 기본 그대로
          style={stacked ? undefined : styles.switchCentered}
        />
      </View>,
    );
    if (reminder.enabled) {
      rows.push(
        <SelectRow
          key={`${slot}-time`}
          label="시각"
          accessibilityLabel={`${name} 평가 요청 시각`}
          valueLabel={formatReminderTime(reminder.time)}
          options={reminderTimeOptions(slot).map((time) => ({
            label: formatReminderTime(time),
            value: time,
          }))}
          onSelect={(time) =>
            onChange({ ...value, [slot]: { ...reminder, time } })
          }
          testID={`settings-reminder-${slot}-time`}
        />,
      );
    }
  }
  if (notice !== null) {
    rows.push(
      <View key="reminders-notice" style={styles.notice}>
        <NoticeLine kind="failure" text={notice} />
      </View>,
    );
  }
  return rows;
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  rowStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingVertical: space.xs,
  },
  label: { ...font.body, flexShrink: 1 },
  switchCentered: { alignSelf: "center" },
  notice: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
