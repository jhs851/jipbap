import {
  type FieldErrorFocusRequest,
  FormFieldError,
} from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import type {
  SettingsDraft,
  SettingsErrorField,
  SettingsErrors,
} from "./settings-draft";
import { fieldErrorText, STANDARD_FOOTER } from "./settings-messages";

type NutritionGroupProps = {
  draft: SettingsDraft;
  errors: SettingsErrors;
  /** 맨 위 오류 칸과 저장 횟수 (그 칸의 오류 줄로 VoiceOver 포커스, 5.3) */
  focus: { field: SettingsErrorField; token: number } | null;
  onChange: (patch: Partial<SettingsDraft>) => void;
  /** 맨 위 오류 줄의 포커스를 부르는 쪽이 옮길 때 (온보딩, design-v3 34.3). 없으면 오류 줄이 바로 포커스를 받는다 */
  onErrorFocusRequest?: (request: FieldErrorFocusRequest) => void;
};

/** 하루 영양 기준 (docs/design-v2.md 5.1의 2번): 칼로리 kcal, 단백질 g. 거절되면 그 칸 아래에 항목 문구 (5.3) */
export function NutritionGroup({
  draft,
  errors,
  focus,
  onChange,
  onErrorFocusRequest,
}: NutritionGroupProps) {
  return (
    <FormGroup header="하루 영양 기준" footer={STANDARD_FOOTER}>
      <NumberInputRow
        label="칼로리"
        value={draft.dailyKcal}
        onChangeText={(dailyKcal) => onChange({ dailyKcal })}
        unit="kcal"
        invalid={errors.dailyKcal !== undefined}
        testID="settings-kcal"
      />
      {errors.dailyKcal !== undefined && (
        <FormFieldError
          message={fieldErrorText("dailyKcal", errors.dailyKcal)}
          focusToken={focus?.field === "dailyKcal" ? focus.token : undefined}
          onFocusRequest={onErrorFocusRequest}
        />
      )}
      <NumberInputRow
        label="단백질"
        value={draft.dailyProteinG}
        onChangeText={(dailyProteinG) => onChange({ dailyProteinG })}
        unit="g"
        invalid={errors.dailyProteinG !== undefined}
        testID="settings-protein"
      />
      {errors.dailyProteinG !== undefined && (
        <FormFieldError
          message={fieldErrorText("dailyProteinG", errors.dailyProteinG)}
          focusToken={
            focus?.field === "dailyProteinG" ? focus.token : undefined
          }
          onFocusRequest={onErrorFocusRequest}
        />
      )}
    </FormGroup>
  );
}
