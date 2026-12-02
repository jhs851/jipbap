import { describe, expect, it } from "vitest";
import type {
  KnownIngredient,
  RecipeFormInput,
  RecipeLineInput,
} from "./recipe-input.ts";
import { parseRecipeInput } from "./recipe-input.ts";

// B-18 2·12번의 오류 코드를 순수 함수로 하나씩 확인한다. DB를 거친 저장·거절은 data/recipes.b18.test.ts.
// 재료는 시드의 일부를 옮겨 적었다 (id는 이 파일 안에서만 쓰는 값이다).

const KNOWN: readonly KnownIngredient[] = [
  { id: 1, name: "닭가슴살", unit: "g" },
  { id: 2, name: "현미밥", unit: "개" },
  { id: 3, name: "김치", unit: null },
  { id: 4, name: "단백질 파우더", unit: "스쿱" },
];

const CHICKEN: RecipeLineInput = {
  kind: "existing",
  ingredientId: 1,
  amount: 200,
};
const RICE: RecipeLineInput = { kind: "existing", ingredientId: 2, amount: 1 };
const KIMCHI: RecipeLineInput = {
  kind: "existing",
  ingredientId: 3,
  amount: null,
};

const VALID: RecipeFormInput = {
  slot: "dinner",
  name: "테스트 닭다리",
  mainProtein: "chicken",
  kcal: 700,
  proteinG: 60,
  ingredients: [CHICKEN, RICE, KIMCHI],
};

function errorsOf(input: unknown) {
  const result = parseRecipeInput(input, KNOWN);
  if (result.ok) throw new Error("거절돼야 한다");
  return { errors: result.errors, lineErrors: result.lineErrors };
}

function lineErrorsOf(...lines: unknown[]) {
  return errorsOf({ ...VALID, ingredients: lines }).lineErrors;
}

describe("통과하는 입력", () => {
  it("저장할 값으로 바뀐다. 김치(단위 없음)는 분량이 null이다", () => {
    expect(parseRecipeInput(VALID, KNOWN)).toEqual({
      ok: true,
      recipe: {
        meal: "dinner",
        name: "테스트 닭다리",
        mainProtein: "chicken",
        kcal: 700,
        proteinG: 60,
        lines: [
          {
            kind: "existing",
            ingredientId: 1,
            amount: 200,
            coupangQuery: null,
          },
          { kind: "existing", ingredientId: 2, amount: 1, coupangQuery: null },
          {
            kind: "existing",
            ingredientId: 3,
            amount: null,
            coupangQuery: null,
          },
        ],
      },
    });
  });

  it("단백질 0 g, 분량 0.5와 0.25, 이름 40자는 경계 안이다", () => {
    const result = parseRecipeInput(
      {
        ...VALID,
        name: "가".repeat(40),
        proteinG: 0,
        ingredients: [
          { ...CHICKEN, amount: "0.25" },
          { ...RICE, amount: 0.5 },
        ],
      },
      KNOWN,
    );
    expect(result.ok).toBe(true);
  });

  it("새 재료의 검색어를 비우면 재료 이름이다", () => {
    const result = parseRecipeInput(
      {
        ...VALID,
        ingredients: [
          {
            kind: "new",
            name: " 부채살 ",
            category: "protein",
            unit: "g",
            coupangQuery: "",
            amount: "200",
          },
        ],
      },
      KNOWN,
    );
    expect(result.ok && result.recipe.lines).toEqual([
      {
        kind: "new",
        name: "부채살",
        category: "protein",
        unit: "g",
        coupangQuery: "부채살",
        amount: 200,
        // 영양 값을 보내지 않은 새 재료는 값 없음이다 (B2-26)
        nutrition: null,
        nutritionSource: null,
      },
    ]);
  });
});

describe("레시피 항목의 오류 (docs/design.md 4.4)", () => {
  it("객체가 아닌 입력은 모든 항목이 빈 것으로 본다", () => {
    expect(errorsOf(null).errors).toEqual([
      { field: "slot", code: "required" },
      { field: "name", code: "required" },
      { field: "kcal", code: "required" },
      { field: "proteinG", code: "required" },
      { field: "ingredients", code: "required" },
    ]);
  });

  it("고를 수 없는 슬롯과 주 단백질은 invalid_choice", () => {
    expect(
      errorsOf({ ...VALID, slot: "breakfast", mainProtein: "lamb" }).errors,
    ).toEqual([
      { field: "slot", code: "invalid_choice" },
      { field: "mainProtein", code: "invalid_choice" },
    ]);
  });

  it("간식에 주 단백질을 넣으면 not_allowed", () => {
    expect(
      errorsOf({ ...VALID, slot: "snack", mainProtein: "beef" }).errors,
    ).toEqual([{ field: "mainProtein", code: "not_allowed" }]);
  });

  it("이름 41자는 too_long", () => {
    expect(errorsOf({ ...VALID, name: "가".repeat(41) }).errors).toEqual([
      { field: "name", code: "too_long" },
    ]);
  });

  it.each([
    ["abc", "not_integer"],
    [700.5, "not_integer"],
    ["1,000", "not_integer"],
    [-1, "out_of_range"],
    [0, "out_of_range"],
  ])("칼로리 %s는 %s", (kcal, code) => {
    expect(errorsOf({ ...VALID, kcal }).errors).toEqual([
      { field: "kcal", code },
    ]);
  });

  it.each([
    ["", "required"],
    ["12.5", "not_integer"],
    [-1, "out_of_range"],
  ])("단백질 %s는 %s", (proteinG, code) => {
    expect(errorsOf({ ...VALID, proteinG }).errors).toEqual([
      { field: "proteinG", code },
    ]);
  });
});

describe("재료 줄의 오류: 몇 번째 줄인지와 코드", () => {
  it("재료를 고르지 않음은 required, 없는 재료는 unknown_ingredient", () => {
    expect(
      lineErrorsOf(
        CHICKEN,
        { kind: "existing", ingredientId: null, amount: 1 },
        { kind: "existing", ingredientId: 99, amount: 1 },
        { kind: "existing", ingredientId: "abc", amount: 1 },
      ),
    ).toEqual([
      { line: 1, field: "ingredient", code: "required" },
      { line: 2, field: "ingredient", code: "unknown_ingredient" },
      { line: 3, field: "ingredient", code: "unknown_ingredient" },
    ]);
  });

  it("같은 재료가 두 줄에 있으면 뒤 줄이 duplicate", () => {
    expect(lineErrorsOf(CHICKEN, RICE, { ...CHICKEN, amount: 100 })).toEqual([
      { line: 2, field: "ingredient", code: "duplicate" },
    ]);
  });

  it.each([
    [null, "required"],
    ["", "required"],
    ["abc", "not_number"],
    [0, "out_of_range"],
    [-0.5, "out_of_range"],
    [1_000_000, "out_of_range"],
    ["0.333", "too_precise"],
  ])("분량 %s는 %s", (amount, code) => {
    expect(lineErrorsOf({ ...CHICKEN, amount })).toEqual([
      { line: 0, field: "amount", code },
    ]);
  });

  it("단위가 있는 상시 재고(단백질 파우더)도 분량이 있어야 한다 (2026-11-29 결정)", () => {
    expect(
      lineErrorsOf({ kind: "existing", ingredientId: 4, amount: null }),
    ).toEqual([{ line: 0, field: "amount", code: "required" }]);
  });

  it("분량을 정하지 않는 재료(김치)에 분량을 넣으면 not_allowed", () => {
    expect(lineErrorsOf(CHICKEN, { ...KIMCHI, amount: 1 })).toEqual([
      { line: 1, field: "amount", code: "not_allowed" },
    ]);
  });

  it("새 재료: 이름·카테고리·단위·분량이 비었음", () => {
    expect(
      lineErrorsOf({
        kind: "new",
        name: "",
        category: null,
        unit: "",
        coupangQuery: null,
        amount: null,
      }),
    ).toEqual([
      { line: 0, field: "newName", code: "required" },
      { line: 0, field: "category", code: "required" },
      { line: 0, field: "unit", code: "required" },
      { line: 0, field: "amount", code: "required" },
    ]);
  });

  it("새 재료: 기존 재료와 같은 이름은 name_taken, 새 재료끼리 같은 이름은 뒤 줄이 duplicate", () => {
    const line = {
      kind: "new",
      category: "protein",
      unit: "g",
      coupangQuery: null,
      amount: 100,
    };
    expect(
      lineErrorsOf(
        { ...line, name: "닭가슴살" },
        { ...line, name: "부채살" },
        { ...line, name: "부채살" },
      ),
    ).toEqual([
      { line: 0, field: "newName", code: "name_taken" },
      { line: 2, field: "newName", code: "duplicate" },
    ]);
  });

  it("새 재료: 고를 수 없는 카테고리와 단위는 invalid_choice", () => {
    expect(
      lineErrorsOf({
        kind: "new",
        name: "부채살",
        category: "meat",
        unit: "kg",
        coupangQuery: null,
        amount: 1,
      }),
    ).toEqual([
      { line: 0, field: "category", code: "invalid_choice" },
      { line: 0, field: "unit", code: "invalid_choice" },
    ]);
  });

  it("레시피 항목과 재료 줄의 오류가 함께 온다", () => {
    expect(
      errorsOf({
        ...VALID,
        kcal: "",
        ingredients: [{ ...CHICKEN, amount: "" }],
      }),
    ).toEqual({
      errors: [{ field: "kcal", code: "required" }],
      lineErrors: [{ line: 0, field: "amount", code: "required" }],
    });
  });
});
