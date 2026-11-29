/**
 * 레시피 화면 테스트용 서버 데이터. 시드 일부만 손으로 적었다.
 */
import type {
  RecipeDetail,
  RecipeFormIngredient,
} from "../../../../domain/recipe-pool-view.ts";

/**
 * be가 재료에 항목을 더해 가는 중이라(영양 값 등) 화면이 쓰는 항목만 적고 형으로 맞춘다.
 * 레시피 폼은 이 항목만 읽는다.
 */
function ingredient(value: {
  id: number;
  name: string;
  category: RecipeFormIngredient["category"];
  unit: RecipeFormIngredient["unit"];
  noAmount: boolean;
  coupangQuery: string;
}): RecipeFormIngredient {
  return value as RecipeFormIngredient;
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
