import type { ReactNode } from "react";
import { BODY_SEXES } from "../../../domain/body-profile.ts";
import type { BodyProfileField } from "../../../domain/body-profile-input.ts";
import { FormGroup } from "../ui/form-group";
import { LabeledSegmentedRow } from "../ui/labeled-segmented-row";
import { NumberInputRow } from "../ui/number-input-row";
import { type BodyInputDraft, limitDecimal } from "./body-input-draft";
import {
  HEIGHT_HEALTH_SAVED_NOTE,
  LABEL,
  PLACEHOLDER,
  SEX_HEIGHT_FOOTER,
  SEX_HEIGHT_HEADER,
  SEX_LABEL,
  SEX_LABELS,
} from "./body-profile-messages";
import { FieldNote } from "./field-note";

/** 성별 분할 단추의 폭 (design-v3 48.3: 폭 160, 라벨 오른쪽) */
const SEX_CHOICE_WIDTH = 160;

type BodySexHeightGroupProps = {
  draft: BodyInputDraft;
  onChange: (patch: Partial<BodyInputDraft>) => void;
  errorOf: (field: BodyProfileField) => ReactNode;
  invalid: (field: BodyProfileField) => boolean;
  disabled: boolean;
};

/**
 * 계산에 쓰는 성별과 키 (design-v3 48.3). 기초대사량이 비어 있을 때만 이 묶음이 있다 (부르는 쪽이 가린다).
 * 저장된 키 출처가 건강 앱이고 키를 고치지 않았으면 설명 줄 (331행). 숫자를 바꾸면 설명 줄이 사라지고 직접 값이 된다.
 * 건강 앱에서 키를 채우는 일(51.6)은 건강 앱 티켓이 이 묶음에 더한다.
 */
export function BodySexHeightGroup({
  draft,
  onChange,
  errorOf,
  invalid,
  disabled,
}: BodySexHeightGroupProps) {
  const healthHeight =
    !draft.heightEdited &&
    draft.savedHeightSource === "health" &&
    draft.heightCm !== "";
  return (
    <FormGroup header={SEX_HEIGHT_HEADER} footer={SEX_HEIGHT_FOOTER}>
      <LabeledSegmentedRow
        label={SEX_LABEL}
        accessibilityLabel={LABEL.sex}
        options={BODY_SEXES.map((sex) => ({
          label: SEX_LABELS[sex],
          value: sex,
        }))}
        value={draft.sex}
        width={SEX_CHOICE_WIDTH}
        disabled={disabled}
        onChange={(value) => {
          const sex = BODY_SEXES.find((candidate) => candidate === value);
          if (sex !== undefined) onChange({ sex });
        }}
      />
      {errorOf("sex")}
      <>
        <NumberInputRow
          label={LABEL.height}
          value={draft.heightCm}
          onChangeText={(value) =>
            onChange({ heightCm: limitDecimal(value), heightEdited: true })
          }
          placeholder={PLACEHOLDER.height}
          unit="cm"
          decimal
          invalid={invalid("heightCm")}
          editable={!disabled}
          testID="body-height"
        />
        {healthHeight && <FieldNote text={HEIGHT_HEALTH_SAVED_NOTE} />}
      </>
      {errorOf("heightCm")}
    </FormGroup>
  );
}
