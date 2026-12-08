import type { ReactNode, Ref } from "react";
import { type HostInstance, View } from "react-native";
import { BODY_SEXES } from "../../../domain/body-profile.ts";
import type { BodyProfileField } from "../../../domain/body-profile-input.ts";
import {
  HEIGHT_FILLED_READER,
  heightFilledNote,
} from "../health-app/health-app-messages";
import { FormGroup } from "../ui/form-group";
import { LabeledSegmentedRow } from "../ui/labeled-segmented-row";
import { NumberInputRow } from "../ui/number-input-row";
import { type BodyInputDraft, limitDecimal } from "./body-input-draft";
import { formatBodyDate } from "./body-profile-format";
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
  /** 칸의 위 끝(칸 이름 줄)을 잴 뷰를 붙인다 (오류 칸으로 가는 스크롤, 48.3 "스크롤 자리") */
  fieldRef: (field: BodyProfileField) => Ref<HostInstance>;
  disabled: boolean;
  /** 서버의 오늘 (건강 앱 키를 기록한 날의 표기, v2 1.13) */
  today: string;
};

/**
 * 계산에 쓰는 성별과 키 (design-v3 48.3). 기초대사량이 비어 있을 때만 이 묶음이 있다 (부르는 쪽이 가린다).
 * 저장된 키 출처가 건강 앱이고 키를 고치지 않았으면 설명 줄 (331행). 숫자를 바꾸면 설명 줄이 사라지고 직접 값이 된다.
 * 빈 키 칸을 건강 앱에서 채웠으면(51.6) 그 설명 줄과 VoiceOver "건강 앱에서 채움". 고치면 둘 다 사라진다.
 */
export function BodySexHeightGroup({
  draft,
  onChange,
  errorOf,
  invalid,
  fieldRef,
  disabled,
  today,
}: BodySexHeightGroupProps) {
  const untouched = !draft.heightEdited && draft.heightCm !== "";
  const filledOn = untouched ? draft.healthHeightOn : null;
  const healthNote =
    filledOn !== null
      ? heightFilledNote(formatBodyDate(filledOn, today))
      : untouched && draft.savedHeightSource === "health"
        ? HEIGHT_HEALTH_SAVED_NOTE
        : null;
  return (
    <FormGroup header={SEX_HEIGHT_HEADER} footer={SEX_HEIGHT_FOOTER}>
      <View ref={fieldRef("sex")} collapsable={false}>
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
      </View>
      {errorOf("sex")}
      <View ref={fieldRef("heightCm")} collapsable={false}>
        <NumberInputRow
          label={LABEL.height}
          accessibilityLabel={
            filledOn !== null
              ? `${LABEL.height}, ${HEIGHT_FILLED_READER}`
              : undefined
          }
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
        {healthNote !== null && (
          <FieldNote text={healthNote} testID="body-height-health-note" />
        )}
      </View>
      {errorOf("heightCm")}
    </FormGroup>
  );
}
