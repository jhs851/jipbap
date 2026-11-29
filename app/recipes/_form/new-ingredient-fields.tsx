import { INGREDIENT_CATEGORIES, INGREDIENT_UNITS } from "@/domain/ingredient";
import { CATEGORY_LABELS } from "../recipe-format";
import type { LineDraft } from "./recipe-draft";
import { type LineMessages, lineFieldId } from "./recipe-errors";
import { SelectField } from "./select-field";
import { TextField } from "./text-field";

interface NewIngredientFieldsProps {
  line: LineDraft;
  errors: LineMessages;
  onChange: (patch: Partial<LineDraft>) => void;
}

/**
 * `+ 새 재료 만들기`를 골랐을 때 카드 안에 차례로 나오는 칸 (docs/design.md 4.3의 재료 카드 3번):
 * 새 재료 이름, 카테고리, 단위, 쿠팡 검색어(선택), 분량. 레시피를 저장할 때 새 재료도 함께 만들어진다.
 */
export function NewIngredientFields({
  line,
  errors,
  onChange,
}: NewIngredientFieldsProps) {
  return (
    <div className="mt-4 flex flex-col gap-4">
      <TextField
        id={lineFieldId(line.key, "newName")}
        label="새 재료 이름"
        value={line.newName}
        onChange={(newName) => onChange({ newName })}
        error={errors.newName}
      />
      <SelectField
        id={lineFieldId(line.key, "category")}
        label="카테고리"
        value={line.category}
        onChange={(value) =>
          onChange({
            category:
              INGREDIENT_CATEGORIES.find((item) => item === value) ?? "",
          })
        }
        error={errors.category}
      >
        <option value="">고르기</option>
        {INGREDIENT_CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {CATEGORY_LABELS[category]}
          </option>
        ))}
      </SelectField>
      <SelectField
        id={lineFieldId(line.key, "unit")}
        label="단위"
        value={line.unit}
        onChange={(value) =>
          onChange({
            unit: INGREDIENT_UNITS.find((item) => item === value) ?? "",
          })
        }
        error={errors.unit}
      >
        <option value="">고르기</option>
        {INGREDIENT_UNITS.map((unit) => (
          <option key={unit} value={unit}>
            {unit}
          </option>
        ))}
      </SelectField>
      <TextField
        id={lineFieldId(line.key, "coupangQuery")}
        label="쿠팡 검색어"
        value={line.coupangQuery}
        onChange={(coupangQuery) => onChange({ coupangQuery })}
        error={errors.coupangQuery}
        placeholder="비우면 재료 이름으로 검색"
      />
      <TextField
        id={lineFieldId(line.key, "amount")}
        label="분량"
        value={line.amount}
        onChange={(amount) => onChange({ amount })}
        error={errors.amount}
        unit={line.unit || undefined}
        inputMode="decimal"
      />
    </div>
  );
}
