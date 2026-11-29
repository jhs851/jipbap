import { X } from "lucide-react";
import type { RecipeFormIngredient } from "@/domain/recipe-pool-view";
import { ExistingIngredientFields } from "./existing-ingredient-fields";
import { NewIngredientFields } from "./new-ingredient-fields";
import {
  chosenIngredient,
  type LineDraft,
  NEW_INGREDIENT,
} from "./recipe-draft";
import { type LineMessages, lineFieldId } from "./recipe-errors";
import { SelectField } from "./select-field";

interface IngredientLineCardProps {
  line: LineDraft;
  ingredients: readonly RecipeFormIngredient[];
  errors: LineMessages;
  onChange: (patch: Partial<LineDraft>) => void;
  onRemove: () => void;
}

/**
 * 재료 카드 한 장 (docs/design.md 4.3). 안쪽 여백 12.
 * 첫 줄: 재료 선택 칸(맨 위 `재료 고르기`, 기존 재료 가나다순, 맨 아래 `+ 새 재료 만들기`) + 삭제 버튼(x, 44 × 44).
 * 고른 것에 따라 아래가 기존 재료의 칸 또는 새 재료의 칸이 된다. 재료를 바꾸면 검색어 고치기는 처음 상태로 돌아간다.
 */
export function IngredientLineCard({
  line,
  ingredients,
  errors,
  onChange,
  onRemove,
}: IngredientLineCardProps) {
  const ingredient = chosenIngredient(line, ingredients);

  return (
    <li className="rounded-card border border-line bg-surface p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <SelectField
            id={lineFieldId(line.key, "ingredient")}
            ariaLabel="재료 선택"
            value={line.choice}
            onChange={(choice) =>
              onChange({ choice, isEditingQuery: false, coupangQuery: "" })
            }
            error={errors.ingredient}
          >
            <option value="">재료 고르기</option>
            {ingredients.map((item) => (
              <option key={item.id} value={String(item.id)}>
                {item.name}
              </option>
            ))}
            <option value={NEW_INGREDIENT}>+ 새 재료 만들기</option>
          </SelectField>
        </div>
        {/* 선택 칸(48)의 세로 가운데에 둔다. 선택 칸 아래에 오류 문구가 붙어도 자리는 그대로다 */}
        <div className="flex h-12 shrink-0 items-center">
          <button
            type="button"
            aria-label="재료 삭제"
            className="pressable flex size-11 items-center justify-center text-ink-muted"
            onClick={onRemove}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>
      {line.choice === NEW_INGREDIENT && (
        <NewIngredientFields line={line} errors={errors} onChange={onChange} />
      )}
      {ingredient !== undefined && (
        <ExistingIngredientFields
          line={line}
          ingredient={ingredient}
          errors={errors}
          onChange={onChange}
        />
      )}
    </li>
  );
}
