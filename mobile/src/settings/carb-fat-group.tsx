import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import type {
  SettingsDraft,
  SettingsErrorField,
  SettingsErrors,
} from "./settings-draft";
import { CARB_FAT_FOOTER, fieldErrorText } from "./settings-messages";

type CarbFatGroupProps = {
  draft: SettingsDraft;
  errors: SettingsErrors;
  /** 맨 위 오류 칸과 저장 횟수 (그 칸의 오류 줄로 VoiceOver 포커스, 5.3) */
  focus: { field: SettingsErrorField; token: number } | null;
  onChange: (patch: Partial<SettingsDraft>) => void;
};

/**
 * 탄수화물·지방 참고값 (docs/design-v2.md 13.5): 하루 영양 기준 다음, 치팅밀 앞. 판정에 쓰지 않는 참고값이라 기준과 묶음을 나눈다.
 * 숫자 키패드(소수점 없음), 단위 g. 저장 단추 하나가 함께 저장한다 (13.7).
 */
export function CarbFatGroup({
  draft,
  errors,
  focus,
  onChange,
}: CarbFatGroupProps) {
  const tokenOf = (field: SettingsErrorField) =>
    focus?.field === field ? focus.token : undefined;
  return (
    <FormGroup header="탄수화물·지방 참고값" footer={CARB_FAT_FOOTER}>
      <NumberInputRow
        label="탄수화물"
        value={draft.dailyCarbG}
        onChangeText={(dailyCarbG) => onChange({ dailyCarbG })}
        unit="g"
        invalid={errors.dailyCarbG !== undefined}
        testID="settings-carb"
      />
      {errors.dailyCarbG !== undefined && (
        <FormFieldError
          message={fieldErrorText("dailyCarbG", errors.dailyCarbG)}
          focusToken={tokenOf("dailyCarbG")}
        />
      )}
      <NumberInputRow
        label="지방"
        value={draft.dailyFatG}
        onChangeText={(dailyFatG) => onChange({ dailyFatG })}
        unit="g"
        invalid={errors.dailyFatG !== undefined}
        testID="settings-fat"
      />
      {errors.dailyFatG !== undefined && (
        <FormFieldError
          message={fieldErrorText("dailyFatG", errors.dailyFatG)}
          focusToken={tokenOf("dailyFatG")}
        />
      )}
    </FormGroup>
  );
}
