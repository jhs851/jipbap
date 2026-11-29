/**
 * 설정 화면의 "상시 재고 품목" 카드 (B-23, docs/design.md 5.5). 값과 타입, 순수 함수만 둔다.
 *
 * - 상시 재고 품목은 장보기에서 수량 대신 "재고 확인"으로 나온다 (B-15 6번). DB의 ingredients.is_staple이다.
 * - 해제할 수 없는 품목은 분량을 정하지 않는 5개(단위가 없는 재료: 김치, 다진마늘, 고추장, 올리브유, 소금·후추)뿐이다 (N5).
 *   단위가 없으면 장보기에서 수량을 낼 수 없어서다. 단백질 파우더와 직접 추가한 품목은 해제할 수 있다.
 * - 상시 재고 여부는 레시피의 "분량을 정하지 않는 품목"(noAmount)과 상관없다. noAmount는 단위로만 정한다
 *   (domain/recipe-pool-view.ts, 2026-11-29 결정). 양파를 상시 재고로 추가해도 레시피에는 분량을 받는다.
 */
import type { IngredientUnit } from "./ingredient.ts";

/** 카드의 품목 줄 하나. */
export type StapleItem = {
  /** 재료 id. 해제할 때 setStapleIngredient의 ingredientId로 돌려보낸다. */
  id: number;
  name: string;
  /** false면 `해제 불가` 표시, true면 `해제` 버튼 (5.5). */
  removable: boolean;
};

/** 추가 줄의 선택 칸 항목 하나. */
export type StapleOption = {
  id: number;
  name: string;
};

export type StapleSettingsView = {
  /** 해제할 수 없는 품목이 먼저(재료 순서), 그 뒤에 해제할 수 있는 품목(이름 가나다순). */
  staples: readonly StapleItem[];
  /** 상시 재고가 아닌 재료 전부. 이름 가나다순. */
  options: readonly StapleOption[];
};

/** isStaple: true면 추가, false면 해제. */
export type SetStapleIngredientInput = {
  ingredientId: number;
  isStaple: boolean;
};

/**
 * 상시 재고 추가·해제(setStapleIngredient)의 결과.
 * - ok: 저장됐다. 이미 그 상태였어도(이미 상시 재고인 품목을 다시 추가) ok이고 아무것도 바뀌지 않는다.
 * - invalid_input: ingredientId가 양의 정수가 아니거나 isStaple이 참/거짓이 아니다
 * - unknown_ingredient: 그런 재료가 없다
 * - not_removable: 분량을 정하지 않는 품목이라 해제할 수 없다 (N5)
 */
export type SetStapleIngredientResult =
  | { ok: true; isStaple: boolean }
  | {
      ok: false;
      reason: "invalid_input" | "unknown_ingredient" | "not_removable";
    };

/** 단위가 없는 재료(분량을 정하지 않는 품목)는 상시 재고에서 뺄 수 없다. */
export function isRemovableStaple(unit: IngredientUnit | null): boolean {
  return unit !== null;
}

/** DB의 재료(id순)를 카드의 품목 줄과 선택 칸으로 나눈다. */
export function buildStapleSettingsView(
  rows: readonly {
    id: number;
    name: string;
    unit: IngredientUnit | null;
    isStaple: boolean;
  }[],
): StapleSettingsView {
  const byId = [...rows].sort((a, b) => a.id - b.id);
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, "ko");

  const fixed = byId
    .filter((row) => row.isStaple && !isRemovableStaple(row.unit))
    .map((row) => ({ id: row.id, name: row.name, removable: false }));
  const removable = byId
    .filter((row) => row.isStaple && isRemovableStaple(row.unit))
    .map((row) => ({ id: row.id, name: row.name, removable: true }))
    .sort(byName);
  const options = byId
    .filter((row) => !row.isStaple)
    .map((row) => ({ id: row.id, name: row.name }))
    .sort(byName);

  return { staples: [...fixed, ...removable], options };
}
