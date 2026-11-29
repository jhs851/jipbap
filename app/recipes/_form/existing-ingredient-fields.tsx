import type { RecipeFormIngredient } from "@/domain/recipe-pool-view";
import { CoupangQueryLine } from "./coupang-query-line";
import { FieldError } from "./field-error";
import type { LineDraft } from "./recipe-draft";
import { errorIdOf, type LineMessages, lineFieldId } from "./recipe-errors";
import { TextField } from "./text-field";

interface ExistingIngredientFieldsProps {
  line: LineDraft;
  ingredient: RecipeFormIngredient;
  errors: LineMessages;
  onChange: (patch: Partial<LineDraft>) => void;
}

/**
 * 기존 재료를 골랐을 때의 카드 아랫부분 (docs/design.md 4.3의 재료 카드 2번).
 * 분량 칸(폭 절반, 소수 키패드, 칸 안 오른쪽에 단위) 또는 `분량 없음 · 상시 재고`, 그 아래 쿠팡 검색어 줄.
 * 분량 없는 재료의 분량 오류(not_allowed)는 입력 칸이 없으므로 그 글자 아래에 나온다 (4.4).
 */
export function ExistingIngredientFields({
  line,
  ingredient,
  errors,
  onChange,
}: ExistingIngredientFieldsProps) {
  const amountId = lineFieldId(line.key, "amount");

  return (
    <>
      {ingredient.noAmount || ingredient.unit === null ? (
        <div className="mt-3">
          <p className="text-caption text-ink-muted">분량 없음 · 상시 재고</p>
          {errors.amount !== undefined && (
            <FieldError id={errorIdOf(amountId)} message={errors.amount} />
          )}
        </div>
      ) : (
        <div className="mt-3 w-1/2">
          <TextField
            id={amountId}
            ariaLabel={`${ingredient.name} 분량`}
            value={line.amount}
            onChange={(amount) => onChange({ amount })}
            error={errors.amount}
            unit={ingredient.unit}
            inputMode="decimal"
          />
        </div>
      )}
      <div className="mt-2">
        <CoupangQueryLine
          inputId={lineFieldId(line.key, "coupangQuery")}
          currentQuery={ingredient.coupangQuery}
          isEditing={line.isEditingQuery}
          value={line.coupangQuery}
          onStartEditing={() =>
            onChange({
              isEditingQuery: true,
              coupangQuery: ingredient.coupangQuery,
            })
          }
          onChange={(coupangQuery) => onChange({ coupangQuery })}
          error={errors.coupangQuery}
        />
      </div>
    </>
  );
}
