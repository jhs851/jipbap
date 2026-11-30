import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import { OutlinePill } from "../ui/outline-pill";
import { NutritionCalcButton } from "./nutrition-calc-button";
import { NutritionCalcResults } from "./nutrition-calc-results";
import type { RecipeDraft } from "./recipe-draft";
import type { FieldMessages } from "./recipe-errors";
import type { CalcLine } from "./use-nutrition-calc";

const ESTIMATED_FOOTER =
  "탄수화물·지방은 추정값입니다. 값을 고쳐 저장하면 추정 표시가 빠집니다.";
const CALC_NEEDS_INGREDIENTS = "재료를 넣으면 계산할 수 있습니다.";

type RecipeNutritionGroupProps = {
  draft: RecipeDraft;
  errors: FieldMessages;
  disabled: boolean;
  /** 탄수화물·지방 칸 라벨 뒤 추정 알약과 꼬리말 문장을 보일지 (13.4) */
  estimated: boolean;
  onChange: (patch: Partial<RecipeDraft>) => void;
  /** 재료로 계산 (15.2, 15.3) */
  calc: {
    enabled: boolean;
    calculating: boolean;
    onCalculate: () => void;
    resultLines: readonly CalcLine[];
  };
};

/**
 * 레시피 폼의 영양 묶음 (docs/design-v2.md 15.1, 13.4): 칼로리 → 단백질 → 탄수화물 → 지방.
 * 탄수화물·지방은 비워 둘 수 있고 빈 칸에는 `값 없음`. 추정이면 두 라벨 뒤에 추정 알약, 꼬리말에 한 문장.
 * 묶음 끝에 재료로 계산 단추 칸과 결과 줄 (15.1의 5·6). 꼬리말: 추정 문장, 단추를 누를 수 없는 이유.
 */
export function RecipeNutritionGroup({
  draft,
  errors,
  disabled,
  estimated,
  onChange,
  calc,
}: RecipeNutritionGroupProps) {
  const pill = estimated ? <OutlinePill label="추정" /> : undefined;
  const footer = [
    ...(estimated ? [ESTIMATED_FOOTER] : []),
    ...(calc.enabled ? [] : [CALC_NEEDS_INGREDIENTS]),
  ].join("\n");
  return (
    <FormGroup header="영양" footer={footer === "" ? undefined : footer}>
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
      <NutritionCalcButton
        enabled={calc.enabled}
        calculating={calc.calculating}
        onPress={calc.onCalculate}
      />
      {calc.resultLines.length > 0 && (
        <NutritionCalcResults lines={calc.resultLines} />
      )}
    </FormGroup>
  );
}
