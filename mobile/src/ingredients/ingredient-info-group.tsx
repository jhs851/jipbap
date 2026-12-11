import type { IngredientDetailView } from "../../../domain/ingredient-manage.ts";
import { FormGroup } from "../ui/form-group";
import { ValueRow } from "../ui/value-row";
import { coupangText, nutritionText, packSizeText } from "./ingredient-format";

/**
 * 재료 화면의 정보 묶음 (design-v3 58.3-3, 보기 전용): 단위를 바꾸면 비워지는 값(★5)을 미리 본다.
 * 영양(분량 없는 재료는 칸 없음, 값이 없으면 `값 없음`) · 쿠팡 상품 · 묶음 크기(있을 때만).
 */
export function IngredientInfoGroup({
  ingredient,
}: {
  ingredient: IngredientDetailView;
}) {
  const { unit, nutrition, coupangProduct, packSize } = ingredient;
  return (
    <FormGroup header="정보">
      {unit === null ? null : (
        <ValueRow
          key="nutrition"
          label="영양"
          value={nutrition === null ? "값 없음" : nutritionText(nutrition)}
        />
      )}
      <ValueRow
        key="coupang"
        label="쿠팡 상품"
        value={coupangText(coupangProduct, unit)}
      />
      {packSize === null || packSize.length === 0 ? null : (
        <ValueRow
          key="pack"
          label="묶음 크기"
          value={packSizeText(packSize, unit)}
        />
      )}
    </FormGroup>
  );
}
