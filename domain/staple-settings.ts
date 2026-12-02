/**
 * 설정 화면의 "상시 재고 품목" 카드 (B-23, docs/design.md 5.5). 값과 타입, 순수 함수만 둔다.
 *
 * - 상시 재고 품목은 장보기에서 수량 대신 "재고 확인"으로 나온다 (B-15 6번). DB의 ingredients.is_staple이다.
 * - 해제할 수 없는 품목은 기본 품목 5개(시드의 분량 없는 재료: 김치, 다진마늘, 고추장, 올리브유, 소금·후추)뿐이다 (N5).
 *   DB의 ingredients.is_fixed_staple이다 (v3 B3-29). 단백질 파우더, 직접 추가한 품목, 사용자가 만든 분량 없는 재료는 해제할 수 있다.
 *   사용자가 만든 분량 없는 재료를 빼면 장보기에 "분량 없는 살 것" 줄로 나온다 (Q-T3-4 B, B3-34).
 * - 상시 재고 여부는 레시피의 "분량을 정하지 않는 품목"(noAmount)과 상관없다. noAmount는 단위로만 정한다
 *   (domain/recipe-pool-view.ts, 2026-11-29 결정). 양파를 상시 재고로 추가해도 레시피에는 분량을 받는다.
 * - 새 재료 만들기 (v3 B3-29): 이름과 카테고리만으로 분량 없는 재료를 만들고 상시 재고에 넣는다.
 */
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_NAME_MAX_LENGTH,
  type IngredientCategory,
  type IngredientUnit,
} from "./ingredient.ts";

/** 카드의 품목 줄 하나. */
export type StapleItem = {
  /** 재료 id. 해제할 때 setStapleIngredient의 ingredientId로 돌려보낸다. */
  id: number;
  name: string;
  /** false면 `해제 불가` 표시, true면 `해제` 버튼 (5.5). 기본 품목 5개만 false다. */
  removable: boolean;
  /**
   * 분량 없는 재료인가 (단위가 없음, v3 B3-29). 해제할 때 확인 창을 띄울지 가른다 (화면 명세(v3) 40.2).
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  noAmount?: boolean;
};

/** 추가 줄의 선택 칸 항목 하나. */
export type StapleOption = {
  id: number;
  name: string;
  /**
   * 분량 없는 재료인가 (v3 B3-29). 메뉴 항목의 부제 "분량 없음"에 쓴다 (화면 명세(v3) 40.2).
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  noAmount?: boolean;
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
 * - not_removable: 기본 품목이라 해제할 수 없다 (N5)
 */
export type SetStapleIngredientResult =
  | { ok: true; isStaple: boolean }
  | {
      ok: false;
      reason: "invalid_input" | "unknown_ingredient" | "not_removable";
    };

/**
 * DB의 재료(id순)를 카드의 품목 줄과 선택 칸으로 나눈다.
 * isFixedStaple은 서버(data/staples.ts)가 늘 넘긴다. 빠진 줄(앱의 가짜 API 시험 자료)은 v2 규칙대로 "단위가 없으면 기본 품목"으로 본다.
 */
export function buildStapleSettingsView(
  rows: readonly {
    id: number;
    name: string;
    unit: IngredientUnit | null;
    isStaple: boolean;
    isFixedStaple?: boolean;
  }[],
): StapleSettingsView {
  const byId = [...rows].sort((a, b) => a.id - b.id);
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, "ko");
  const isFixed = (row: (typeof rows)[number]) =>
    row.isFixedStaple ?? row.unit === null;
  const item = (row: (typeof rows)[number]) => ({
    id: row.id,
    name: row.name,
    removable: !isFixed(row),
    noAmount: row.unit === null,
  });

  const fixed = byId.filter((row) => row.isStaple && isFixed(row)).map(item);
  const removable = byId
    .filter((row) => row.isStaple && !isFixed(row))
    .map(item)
    .sort(byName);
  const options = byId
    .filter((row) => !row.isStaple)
    .map((row) => ({ id: row.id, name: row.name, noAmount: row.unit === null }))
    .sort(byName);

  return { staples: [...fixed, ...removable], options };
}

/** 새 재료 만들기의 항목 오류 (v3 B3-29). */
export type NewStapleField = "name" | "category";
export type NewStapleErrorCode =
  | "required"
  | "not_text"
  | "too_long"
  | "invalid_choice";

/**
 * 새 재료 만들기(createStapleIngredient)의 결과 (v3 B3-29).
 * - ok: 분량 없는 재료가 상시 재고로 생겼다. ingredient는 카드의 품목 줄 그대로다 (해제할 수 있음, 분량 없음).
 * - invalid_input: 이름이 비었거나 공백뿐(required), 40자 넘음(too_long), 글자가 아님(not_text), 카테고리가 없음·목록 밖
 * - name_taken: 그 사람에게 같은 이름(앞뒤 공백을 뗀 뒤)의 재료가 이미 있다. 상시 재고인지는 앱이 받은 목록으로 가른다 (40.1)
 */
export type CreateStapleIngredientResult =
  | { ok: true; ingredient: StapleItem }
  | {
      ok: false;
      reason: "invalid_input";
      errors: { field: NewStapleField; code: NewStapleErrorCode }[];
    }
  | { ok: false; reason: "name_taken" };

/** 새 재료 만들기의 입력 { name, category }을 검사한다. 이름은 앞뒤 공백을 뗀다. 이름 겹침은 data/가 본다. */
export function parseNewStapleIngredient(
  input: unknown,
):
  | { ok: true; name: string; category: IngredientCategory }
  | Extract<CreateStapleIngredientResult, { reason: "invalid_input" }> {
  const raw =
    typeof input === "object" && input !== null
      ? (input as Record<string, unknown>)
      : {};
  const errors: { field: NewStapleField; code: NewStapleErrorCode }[] = [];
  let name = "";
  if (raw.name === undefined || raw.name === null) {
    errors.push({ field: "name", code: "required" });
  } else if (typeof raw.name !== "string") {
    errors.push({ field: "name", code: "not_text" });
  } else {
    name = raw.name.trim();
    if (name === "") errors.push({ field: "name", code: "required" });
    else if ([...name].length > INGREDIENT_NAME_MAX_LENGTH) {
      errors.push({ field: "name", code: "too_long" });
    }
  }
  const category = INGREDIENT_CATEGORIES.find((item) => item === raw.category);
  if (
    raw.category === undefined ||
    raw.category === null ||
    raw.category === ""
  ) {
    errors.push({ field: "category", code: "required" });
  } else if (category === undefined) {
    errors.push({ field: "category", code: "invalid_choice" });
  }
  if (errors.length > 0 || category === undefined) {
    return { ok: false, reason: "invalid_input", errors };
  }
  return { ok: true, name, category };
}
