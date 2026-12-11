/**
 * 재료 화면이 받은 미리 보기를 바뀌는 것 확인 화면(58.4)에 건네는 작은 저장소.
 * 확인 화면은 미리 보기를 받은 뒤 열리는 화면이라(당겨서 새로 고침 없음) 주소 값 대신 이 값을 읽는다.
 */
import type {
  IngredientDeletePreview,
  UnitChangePreview,
} from "../../../domain/ingredient-manage.ts";

export type PendingIngredientChange =
  | { kind: "delete"; preview: IngredientDeletePreview }
  | { kind: "unit"; preview: UnitChangePreview };

let pending: PendingIngredientChange | null = null;

export function setPendingIngredientChange(
  change: PendingIngredientChange,
): void {
  pending = change;
}

export function pendingIngredientChange(): PendingIngredientChange | null {
  return pending;
}
