import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import { OutlinePill } from "../ui/outline-pill";
import type { RecipeDraft } from "./recipe-draft";
import type { FieldMessages } from "./recipe-errors";

const ESTIMATED_FOOTER =
  "탄수화물·지방은 추정값입니다. 값을 고쳐 저장하면 추정 표시가 빠집니다.";

type RecipeNutritionGroupProps = {
  draft: RecipeDraft;
  errors: FieldMessages;
  disabled: boolean;
  /** 탄수화물·지방 칸 라벨 뒤 추정 알약과 꼬리말 문장을 보일지 (13.4) */
  estimated: boolean;
  onChange: (patch: Partial<RecipeDraft>) => void;
};

/**
 * 레시피 폼의 영양 묶음 (docs/design-v2.md 15.1, 13.4): 칼로리 → 단백질 → 탄수화물 → 지방.
 * 탄수화물·지방은 비워 둘 수 있고 빈 칸에는 `값 없음`. 추정이면 두 라벨 뒤에 추정 알약, 꼬리말에 한 문장.
 * (재료로 계산 단추와 결과 줄은 F2-34에서 이 묶음 끝에 더한다)
 */
export function RecipeNutritionGroup({
  draft,
  errors,
  disabled,
  estimated,
  onChange,
}: RecipeNutritionGroupProps) {
  const pill = estimated ? <OutlinePill label="추정" /> : undefined;
  return (
    <FormGroup header="영양" footer={estimated ? ESTIMATED_FOOTER : undefined}>
      <NumberInputRow
        label="칼로리"
        value={draft.kcal}
        onChangeText={(kcal) => onChange({ kcal })}
        unit="kcal"
        editable={!disabled}
        invalid={errors.kcal !== undefined}
      />
      {errors.kcal !== undefined && <FormFieldError message={errors.kcal} />}
      <NumberInputRow
        label="단백질"
        value={draft.proteinG}
        onChangeText={(proteinG) => onChange({ proteinG })}
        unit="g"
        editable={!disabled}
        invalid={errors.proteinG !== undefined}
      />
      {errors.proteinG !== undefined && (
        <FormFieldError message={errors.proteinG} />
      )}
      <NumberInputRow
        label="탄수화물"
        accessibilityLabel={estimated ? "탄수화물, 추정값" : "탄수화물"}
        labelAccessory={pill}
        value={draft.carbG}
        onChangeText={(carbG) => onChange({ carbG })}
        placeholder="값 없음"
        unit="g"
        editable={!disabled}
        invalid={errors.carbG !== undefined}
      />
      {errors.carbG !== undefined && <FormFieldError message={errors.carbG} />}
      <NumberInputRow
        label="지방"
        accessibilityLabel={estimated ? "지방, 추정값" : "지방"}
        labelAccessory={pill}
        value={draft.fatG}
        onChangeText={(fatG) => onChange({ fatG })}
        placeholder="값 없음"
        unit="g"
        editable={!disabled}
        invalid={errors.fatG !== undefined}
      />
      {errors.fatG !== undefined && <FormFieldError message={errors.fatG} />}
    </FormGroup>
  );
}
