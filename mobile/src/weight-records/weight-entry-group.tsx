import type { ReactNode, RefObject } from "react";
import type { TextInputInstance } from "react-native";
import type { WeightRecordField } from "../../../domain/body-profile-input.ts";
import { limitDecimal } from "../body-profile/body-input-draft";
import { formatBodyDate } from "../body-profile/body-profile-format";
import {
  BASIC_FOOTER,
  PLACEHOLDER,
  SKELETAL_LABEL,
  WEIGHT_LABEL,
} from "../body-profile/body-profile-messages";
import { DatePickerRow } from "../ui/date-picker-row";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import { ValueRow } from "../ui/value-row";
import type { WeightEntryDraft } from "./weight-entry-draft";
import { DATE_LABEL, WEIGHT_PLACEHOLDER } from "./weight-record-messages";

type WeightEntryGroupProps = {
  draft: WeightEntryDraft;
  /** 고치기면 날짜를 바꿀 수 없다 (서버가 날짜로 줄을 찾는다, 49.3) */
  editing: boolean;
  today: string;
  onChange: (patch: Partial<WeightEntryDraft>) => void;
  /** 그 칸의 오류 줄 (없으면 null) */
  errorOf: (field: WeightRecordField) => ReactNode;
  invalid: (field: WeightRecordField) => boolean;
  weightRef: RefObject<TextInputInstance | null>;
  disabled: boolean;
};

/**
 * 몸무게 넣기·고치기의 칸 묶음 (design-v3 49.3 칸 표): 날짜, 몸무게, 골격근량(선택), 꼬리말은 48.3과 같다.
 * 날짜는 넣기면 시스템 날짜 고르기(최대 오늘), 고치기면 고를 수 없는 값 `12.5(토)`.
 */
export function WeightEntryGroup({
  draft,
  editing,
  today,
  onChange,
  errorOf,
  invalid,
  weightRef,
  disabled,
}: WeightEntryGroupProps) {
  return (
    <FormGroup footer={BASIC_FOOTER}>
      {editing ? (
        <ValueRow
          label={DATE_LABEL}
          value={formatBodyDate(draft.date, today)}
          testID="weight-entry-date"
        />
      ) : (
        <DatePickerRow
          label={DATE_LABEL}
          value={draft.date}
          today={today}
          onChange={(date) => onChange({ date })}
          fallbackText={formatBodyDate(draft.date, today)}
          testID="weight-entry-date"
        />
      )}
      {errorOf("date")}
      <NumberInputRow
        label={WEIGHT_LABEL}
        value={draft.weightKg}
        onChangeText={(value) => onChange({ weightKg: limitDecimal(value) })}
        unit="kg"
        decimal
        placeholder={WEIGHT_PLACEHOLDER}
        invalid={invalid("weightKg")}
        editable={!disabled}
        inputRef={weightRef}
        testID="weight-entry-weight"
      />
      {errorOf("weightKg")}
      <NumberInputRow
        label={SKELETAL_LABEL}
        value={draft.skeletalMuscleKg}
        onChangeText={(value) =>
          onChange({ skeletalMuscleKg: limitDecimal(value) })
        }
        unit="kg"
        decimal
        placeholder={PLACEHOLDER.optional}
        invalid={invalid("skeletalMuscleKg")}
        editable={!disabled}
        testID="weight-entry-skeletal"
      />
      {errorOf("skeletalMuscleKg")}
    </FormGroup>
  );
}
