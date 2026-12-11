import type { Ref } from "react";
import type { HostInstance } from "react-native";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import { OutlinePill } from "../ui/outline-pill";
import { NutritionCalcButton } from "./nutrition-calc-button";
import { NutritionCalcResults } from "./nutrition-calc-results";
import { PerMealRow } from "./per-meal-row";
import type { RecipeDraft } from "./recipe-draft";
import { AI_ESTIMATE_PILL, AI_NUTRITION_FOOTER } from "./recipe-draft-messages";
import type { FieldMessages } from "./recipe-errors";
import { TargetRangeWarning } from "./target-range-warning";
import type { CalcLine } from "./use-nutrition-calc";
import type { TargetRangeWarnings } from "./use-target-range-warnings";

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
  /** 말로 시키기 초안의 AI 추정 알약을 붙일 칸 (19.3). 하나라도 있으면 꼬리말에 한 문장 */
  aiEstimated: AiNutritionPills;
  /** 칼로리·단백질의 목표 범위 경고 (22.4) */
  rangeWarnings: TargetRangeWarnings;
  /** 재료로 계산 (15.2, 15.3) */
  calc: {
    enabled: boolean;
    calculating: boolean;
    onCalculate: () => void;
    resultLines: readonly CalcLine[];
    /** 계산 뒤 화면 자리 (15.3): 기준 칸인 단추, 보이게 할 결과 줄 묶음과 그 첫 줄 */
    buttonRef?: Ref<HostInstance>;
    resultsRef?: Ref<HostInstance>;
    firstResultRef?: Ref<HostInstance>;
  };
};

export type AiNutritionPills = Record<
  "kcal" | "proteinG" | "carbG" | "fatG",
  boolean
>;

export const NO_AI_PILLS: AiNutritionPills = {
  kcal: false,
  proteinG: false,
  carbG: false,
  fatG: false,
};

/**
 * 레시피 폼의 영양 묶음 (docs/design-v2.md 15.1, 13.4): 칼로리 → 단백질 → 탄수화물 → 지방.
 * 탄수화물·지방은 비워 둘 수 있고 빈 칸에는 `값 없음`. 추정이면 두 라벨 뒤에 추정 알약, 꼬리말에 한 문장.
 * 묶음 끝에 재료로 계산 단추 칸과 결과 줄 (15.1의 5·6). 꼬리말: 추정 문장, 단추를 누를 수 없는 이유.
 * 칼로리·단백질 칸 아래에는 입력 오류 줄 다음에 목표 범위 경고 줄 (22.4).
 */
export function RecipeNutritionGroup({
  draft,
  errors,
  disabled,
  estimated,
  onChange,
  aiEstimated,
  rangeWarnings,
  calc,
}: RecipeNutritionGroupProps) {
  const { messages: rangeMessages } = rangeWarnings;
  // 두 끼 분량이면 칸은 두 끼 몫이고 아래에 한 끼 몫 칸 (design-v3 38.1)
  const twoMeals = draft.twoMeals && draft.meal !== "snack";
  const pill = estimated ? <OutlinePill label="추정" /> : undefined;
  const aiPill = <OutlinePill label={AI_ESTIMATE_PILL} />;
  const anyAi = Object.values(aiEstimated).some((value) => value);
  const footer = [
    ...(anyAi ? [AI_NUTRITION_FOOTER] : []),
    ...(estimated ? [ESTIMATED_FOOTER] : []),
    ...(calc.enabled ? [] : [CALC_NEEDS_INGREDIENTS]),
  ].join("\n");
  return (
    <FormGroup
      header={twoMeals ? "영양 (두 끼 몫)" : "영양"}
      footer={footer === "" ? undefined : footer}
    >
      <NumberInputRow
        label="칼로리"
        accessibilityLabel={aiEstimated.kcal ? "칼로리, AI 추정" : "칼로리"}
        labelAccessory={aiEstimated.kcal ? aiPill : undefined}
        value={draft.kcal}
        onChangeText={(kcal) => onChange({ kcal })}
        onBlur={() => rangeWarnings.check("kcal")}
        unit="kcal"
        editable={!disabled}
        invalid={errors.kcal !== undefined}
      />
      {errors.kcal !== undefined && <FormFieldError message={errors.kcal} />}
      {rangeMessages.kcal !== undefined && (
        <TargetRangeWarning messages={rangeMessages.kcal} />
      )}
      <NumberInputRow
        label="단백질"
        accessibilityLabel={aiEstimated.proteinG ? "단백질, AI 추정" : "단백질"}
        labelAccessory={aiEstimated.proteinG ? aiPill : undefined}
        value={draft.proteinG}
        onChangeText={(proteinG) => onChange({ proteinG })}
        onBlur={() => rangeWarnings.check("proteinG")}
        unit="g"
        editable={!disabled}
        invalid={errors.proteinG !== undefined}
      />
      {errors.proteinG !== undefined && (
        <FormFieldError message={errors.proteinG} />
      )}
      {rangeMessages.proteinG !== undefined && (
        <TargetRangeWarning messages={rangeMessages.proteinG} />
      )}
      <NumberInputRow
        label="탄수화물"
        accessibilityLabel={
          aiEstimated.carbG
            ? "탄수화물, AI 추정"
            : estimated
              ? "탄수화물, 추정값"
              : "탄수화물"
        }
        labelAccessory={aiEstimated.carbG ? aiPill : pill}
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
        accessibilityLabel={
          aiEstimated.fatG
            ? "지방, AI 추정"
            : estimated
              ? "지방, 추정값"
              : "지방"
        }
        labelAccessory={aiEstimated.fatG ? aiPill : pill}
        value={draft.fatG}
        onChangeText={(fatG) => onChange({ fatG })}
        placeholder="값 없음"
        unit="g"
        editable={!disabled}
        invalid={errors.fatG !== undefined}
      />
      {errors.fatG !== undefined && <FormFieldError message={errors.fatG} />}
      {twoMeals && <PerMealRow draft={draft} />}
      <NutritionCalcButton
        enabled={calc.enabled}
        calculating={calc.calculating}
        onPress={calc.onCalculate}
        ref={calc.buttonRef}
      />
      {calc.resultLines.length > 0 && (
        <NutritionCalcResults
          lines={calc.resultLines}
          twoMeals={twoMeals}
          ref={calc.resultsRef}
          firstLineRef={calc.firstResultRef}
        />
      )}
    </FormGroup>
  );
}
