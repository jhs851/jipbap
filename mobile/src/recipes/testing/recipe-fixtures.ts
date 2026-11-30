/**
 * 레시피 화면 테스트용 서버 데이터. 시드 일부만 손으로 적었다.
 */
import type {
  RecipeDetail,
  RecipeFormIngredient,
} from "../../../../domain/recipe-pool-view.ts";

/** 재료 하나. 영양 값을 적지 않으면 값 없음 (B2-26) */
function ingredient(value: {
  id: number;
  name: string;
  category: RecipeFormIngredient["category"];
  unit: RecipeFormIngredient["unit"];
  noAmount: boolean;
  coupangQuery: string;
  nutrition?: RecipeFormIngredient["nutrition"];
  nutritionSource?: string | null;
}): RecipeFormIngredient {
  return { nutrition: null, nutritionSource: null, ...value };
}

export function exampleIngredients(): RecipeFormIngredient[] {
  return [
    ingredient({
      id: 1,
      name: "김치",
      category: "veg_seasoning",
      unit: null,
      noAmount: true,
      coupangQuery: "김치",
    }),
    ingredient({
      id: 2,
      name: "등심",
      category: "protein",
      unit: "g",
      noAmount: false,
      coupangQuery: "등심",
      nutrition: {
        kcal: 185,
        proteinG: 21.3,
        carbG: 0,
        fatG: 10.6,
        basis: { amount: 100, unit: "g" },
      },
      nutritionSource: "테스트 출처 (식약처 표준데이터)",
    }),
    ingredient({
      id: 3,
      name: "목살",
      category: "protein",
      unit: "g",
      noAmount: false,
      coupangQuery: "돼지 목살 구이용",
    }),
    ingredient({
      id: 4,
      name: "안심",
      category: "protein",
      unit: "g",
      noAmount: false,
      coupangQuery: "안심",
    }),
    ingredient({
      id: 5,
      name: "현미밥",
      category: "carb",
      unit: "개",
      noAmount: false,
      coupangQuery: "즉석 현미밥",
    }),
  ];
}

const NO_CARB_FAT = { carbG: null, fatG: null, carbFatEstimated: false };

export function exampleRecipes(): RecipeDetail[] {
  return [
    {
      id: 11,
      name: "소고기 안심 + 밥",
      slot: "lunch",
      mainProtein: "beef",
      kcal: 650,
      proteinG: 53,
      ...NO_CARB_FAT,
      isActive: true,
      lines: [
        { ingredientId: 4, amount: 150 },
        { ingredientId: 5, amount: 1 },
      ],
    },
    {
      id: 12,
      name: "제육볶음 + 밥",
      slot: "lunch",
      mainProtein: "pork",
      kcal: 700,
      proteinG: 45,
      ...NO_CARB_FAT,
      isActive: false,
      lines: [
        { ingredientId: 3, amount: 180 },
        { ingredientId: 1, amount: null },
      ],
    },
    {
      id: 21,
      name: "돼지 목살 구이 + 밥",
      slot: "dinner",
      mainProtein: "pork",
      kcal: 695,
      proteinG: 58,
      ...NO_CARB_FAT,
      isActive: true,
      lines: [{ ingredientId: 3, amount: 200 }],
    },
    {
      id: 31,
      name: "셰이크 2스쿱 + 바나나",
      slot: "snack",
      mainProtein: null,
      kcal: 340,
      proteinG: 50,
      ...NO_CARB_FAT,
      isActive: true,
      lines: [],
    },
  ];
}
