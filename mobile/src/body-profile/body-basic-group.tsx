import type { ReactNode } from "react";
import type { BodyProfileField } from "../../../domain/body-profile-input.ts";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import {
  type BodyInputDraft,
  limitDecimal,
  limitInteger,
} from "./body-input-draft";
import {
  BASIC_FOOTER,
  BASIC_HEADER,
  LABEL,
  PLACEHOLDER,
  SKELETAL_LABEL,
  WEIGHT_LABEL,
  WEIGHT_NOTE,
} from "./body-profile-messages";
import { FieldNote } from "./field-note";

type BodyBasicGroupProps = {
  draft: BodyInputDraft;
  onChange: (patch: Partial<BodyInputDraft>) => void;
  /** 그 칸의 오류 줄 (없으면 null) */
  errorOf: (field: BodyProfileField) => ReactNode;
  invalid: (field: BodyProfileField) => boolean;
  /** 몸무게 칸 아래 둘째 줄 (마지막 기록, 오늘 건강 앱 기록) */
  weightSecondNote: string | null;
  disabled: boolean;
};

/** 기본 묶음 (design-v3 48.3): 태어난 해, 몸무게(늘 오늘 값), 골격근량(선택) */
export function BodyBasicGroup({
  draft,
  onChange,
  errorOf,
  invalid,
  weightSecondNote,
  disabled,
}: BodyBasicGroupProps) {
  return (
    <FormGroup header={BASIC_HEADER} footer={BASIC_FOOTER}>
      <NumberInputRow
        label={LABEL.birthYear}
        value={draft.birthYear}
        onChangeText={(value) => onChange({ birthYear: limitInteger(value) })}
        unit="년"
        placeholder={PLACEHOLDER.birthYear}
        invalid={invalid("birthYear")}
        editable={!disabled}
        testID="body-birth-year"
      />
      {errorOf("birthYear")}
      <>
        <NumberInputRow
          label={WEIGHT_LABEL}
          value={draft.weightKg}
          onChangeText={(value) => onChange({ weightKg: limitDecimal(value) })}
          unit="kg"
          decimal
          placeholder={PLACEHOLDER.weight}
          invalid={invalid("weightKg")}
          editable={!disabled}
          testID="body-weight"
        />
        <FieldNote text={WEIGHT_NOTE} />
        {weightSecondNote !== null && (
          <FieldNote text={weightSecondNote} testID="body-weight-last" />
        )}
      </>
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
        testID="body-skeletal"
      />
      {errorOf("skeletalMuscleKg")}
    </FormGroup>
  );
}
