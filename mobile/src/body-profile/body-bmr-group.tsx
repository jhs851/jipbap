import type { ReactNode, Ref } from "react";
import { type HostInstance, View } from "react-native";
import type { BodyProfileField } from "../../../domain/body-profile-input.ts";
import { DatePickerRow } from "../ui/date-picker-row";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import { type BodyInputDraft, limitInteger } from "./body-input-draft";
import { formatBodyDate } from "./body-profile-format";
import {
  BMR_DATE_LABEL,
  BMR_FOOTER,
  LABEL,
  PLACEHOLDER,
} from "./body-profile-messages";

type BodyBmrGroupProps = {
  draft: BodyInputDraft;
  today: string;
  onChange: (patch: Partial<BodyInputDraft>) => void;
  errorOf: (field: BodyProfileField) => ReactNode;
  invalid: (field: BodyProfileField) => boolean;
  /** 칸의 위 끝(칸 이름 줄)을 잴 뷰를 붙인다 (오류 칸으로 가는 스크롤, 48.3 "스크롤 자리") */
  fieldRef: (field: BodyProfileField) => Ref<HostInstance>;
  disabled: boolean;
};

/**
 * 기초대사량 묶음 (design-v3 48.3): 넣으면 이 값으로 계산하고 성별·키를 묻지 않는다.
 * 잰 날 칸은 기초대사량에 값이 있을 때만 생긴다 (처음은 오늘, 저장된 날이 있으면 그날).
 */
export function BodyBmrGroup({
  draft,
  today,
  onChange,
  errorOf,
  invalid,
  fieldRef,
  disabled,
}: BodyBmrGroupProps) {
  return (
    <FormGroup header={LABEL.bmr} footer={BMR_FOOTER}>
      <View ref={fieldRef("bmrKcal")} collapsable={false}>
        <NumberInputRow
          label={LABEL.bmr}
          value={draft.bmrKcal}
          onChangeText={(value) => onChange({ bmrKcal: limitInteger(value) })}
          unit="kcal"
          placeholder={PLACEHOLDER.bmr}
          invalid={invalid("bmrKcal")}
          editable={!disabled}
          testID="body-bmr"
        />
      </View>
      {errorOf("bmrKcal")}
      {draft.bmrKcal !== "" && (
        <View ref={fieldRef("bmrMeasuredOn")} collapsable={false}>
          <DatePickerRow
            label={BMR_DATE_LABEL}
            value={draft.bmrMeasuredOn}
            today={today}
            onChange={(bmrMeasuredOn) => onChange({ bmrMeasuredOn })}
            fallbackText={formatBodyDate(draft.bmrMeasuredOn, today)}
            testID="body-bmr-date"
          />
        </View>
      )}
      {draft.bmrKcal !== "" && errorOf("bmrMeasuredOn")}
    </FormGroup>
  );
}
