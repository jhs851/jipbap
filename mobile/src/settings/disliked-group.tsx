import {
  type FieldErrorFocusRequest,
  FormFieldError,
} from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { TextInputRow } from "../ui/text-input-row";
import type {
  SettingsDraft,
  SettingsErrorField,
  SettingsErrors,
} from "./settings-draft";
import { DISLIKED_FOOTER, fieldErrorText } from "./settings-messages";

type DislikedGroupProps = {
  draft: SettingsDraft;
  errors: SettingsErrors;
  /** 맨 위 오류 칸과 저장 횟수 (그 칸의 오류 줄로 VoiceOver 포커스, 5.3) */
  focus: { field: SettingsErrorField; token: number } | null;
  onChange: (patch: Partial<SettingsDraft>) => void;
  /** 맨 위 오류 줄의 포커스를 부르는 쪽이 옮길 때 (온보딩, design-v3 34.3). 없으면 오류 줄이 바로 포커스를 받는다 */
  onErrorFocusRequest?: (request: FieldErrorFocusRequest) => void;
  /** 꼬리말. 기본은 설정의 문장 (온보딩은 다른 문장, design-v3 34.3) */
  footer?: string;
};

/**
 * 싫어하는 재료 (docs/design-v2.md 13.6): 치팅밀 다음, 안내 상자 앞. 여러 줄 글자 칸 하나(라벨 없음, 최소 3줄),
 * 줄 바꿈 키는 줄을 바꾸고 키보드 위 완료 막대로 닫는다. 500자까지(앱은 세어 보이지 않는다). 저장 단추 하나가 함께 저장한다.
 */
export function DislikedGroup({
  draft,
  errors,
  focus,
  onChange,
  onErrorFocusRequest,
  footer = DISLIKED_FOOTER,
}: DislikedGroupProps) {
  const code = errors.dislikedIngredients;
  return (
    <FormGroup header="싫어하는 재료" footer={footer}>
      <TextInputRow
        accessibilityLabel="싫어하는 재료"
        placeholder="예: 오이, 가지, 대부분의 채소"
        value={draft.dislikedIngredients}
        onChangeText={(dislikedIngredients) =>
          onChange({ dislikedIngredients })
        }
        invalid={code !== undefined}
        lineBreaksDoneBarId="settings-disliked-done"
        testID="settings-disliked"
      />
      {code !== undefined && (
        <FormFieldError
          message={fieldErrorText("dislikedIngredients", code)}
          focusToken={
            focus?.field === "dislikedIngredients" ? focus.token : undefined
          }
          onFocusRequest={onErrorFocusRequest}
        />
      )}
    </FormGroup>
  );
}
