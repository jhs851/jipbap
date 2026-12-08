import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import {
  CHEAT_SLOTS,
  WEEKDAYS,
  type Weekday,
} from "../../../domain/settings.ts";
import { SLOT_LABELS, WEEKDAY_SHORT } from "../plan/plan-format";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { SegmentedChoice } from "../ui/segmented-choice";
import { SelectRow } from "../ui/select-row";
import type {
  SettingsDraft,
  SettingsErrorField,
  SettingsErrors,
} from "./settings-draft";
import { fieldErrorText } from "./settings-messages";

/** 끼니 분할 단추의 폭 (docs/design-v2.md 5.1의 3번) */
const SLOT_CHOICE_WIDTH = 160;

type CheatGroupProps = {
  draft: SettingsDraft;
  errors: SettingsErrors;
  /** 맨 위 오류 칸과 저장 횟수 (그 칸의 오류 줄로 VoiceOver 포커스, 5.3) */
  focus: { field: SettingsErrorField; token: number } | null;
  onChange: (patch: Partial<SettingsDraft>) => void;
};

const weekdayName = (weekday: Weekday) => `${WEEKDAY_SHORT[weekday]}요일`;

/**
 * 치팅밀 (docs/design-v2.md 5.1의 3번): 요일은 목록에서 고르기(월요일~일요일), 끼니는 라벨 오른쪽 분할 단추 점심/저녁 (간식 없음, Q11).
 * 바꾸기만 해서는 저장되지 않는다 (5.3).
 */
export function CheatGroup({
  draft,
  errors,
  focus,
  onChange,
}: CheatGroupProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  return (
    <FormGroup header="치팅밀">
      <SelectRow
        label="요일"
        accessibilityLabel="치팅밀 요일"
        valueLabel={weekdayName(draft.cheatWeekday)}
        invalid={errors.cheatWeekday !== undefined}
        options={WEEKDAYS.map((weekday) => ({
          label: weekdayName(weekday),
          value: weekday,
        }))}
        onSelect={(value) => {
          const weekday = WEEKDAYS.find((candidate) => candidate === value);
          if (weekday !== undefined) onChange({ cheatWeekday: weekday });
        }}
        testID="settings-cheat-weekday"
      />
      {errors.cheatWeekday !== undefined && (
        <FormFieldError
          message={fieldErrorText("cheatWeekday", errors.cheatWeekday)}
          focusToken={focus?.field === "cheatWeekday" ? focus.token : undefined}
        />
      )}
      <View style={[styles.slotRow, stacked && styles.slotRowStacked]}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.ink }]}
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          끼니
        </Text>
        <SegmentedChoice
          label="치팅밀 끼니"
          options={CHEAT_SLOTS.map((slot) => ({
            label: SLOT_LABELS[slot],
            value: slot,
          }))}
          value={draft.cheatSlot}
          width={SLOT_CHOICE_WIDTH}
          onChange={(value) => {
            const slot = CHEAT_SLOTS.find((candidate) => candidate === value);
            if (slot !== undefined) onChange({ cheatSlot: slot });
          }}
        />
      </View>
      {errors.cheatSlot !== undefined && (
        <FormFieldError
          message={fieldErrorText("cheatSlot", errors.cheatSlot)}
          focusToken={focus?.field === "cheatSlot" ? focus.token : undefined}
        />
      )}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  slotRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  slotRowStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.xxs,
    paddingVertical: space.xs,
  },
  label: { ...font.body },
});
