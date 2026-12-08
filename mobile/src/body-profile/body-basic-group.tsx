import type { ReactNode, Ref } from "react";
import { type HostInstance, View } from "react-native";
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
  /** 칸의 위 끝(칸 이름 줄)을 잴 뷰를 붙인다 (오류 칸으로 가는 스크롤, 48.3 "스크롤 자리") */
  fieldRef: (field: BodyProfileField) => Ref<HostInstance>;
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
  fieldRef,
  weightSecondNote,
  disabled,
}: BodyBasicGroupProps) {
  return (
    <FormGroup header={BASIC_HEADER} footer={BASIC_FOOTER}>
      <View ref={fieldRef("birthYear")} collapsable={false}>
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
      </View>
      {errorOf("birthYear")}
      <View ref={fieldRef("weightKg")} collapsable={false}>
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
      </View>
      {errorOf("weightKg")}
      <View ref={fieldRef("skeletalMuscleKg")} collapsable={false}>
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
      </View>
      {errorOf("skeletalMuscleKg")}
    </FormGroup>
  );
}
