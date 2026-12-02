/**
 * 레시피 시드 (B-04). SPEC 4장의 점심 8개, 저녁 7개, 간식 4개.
 *
 * - 이름, 칼로리, 단백질, 분량은 SPEC 4장 표 그대로다. 값을 바꾸거나 레시피를 더하지 않는다.
 * - 저녁의 칼로리와 단백질은 괄호 밖 값(현미밥 130g 포함)이다.
 * - 재료는 SPEC 표의 "재료" 칸에 적힌 순서대로 적었다.
 * - SPEC이 분량을 적지 않은 재료:
 *   양파는 1끼당 1개, 마늘(통마늘)은 1끼당 10쪽 (SPEC 4장 "분량이 적히지 않은 재료", Q9).
 *   김치, 다진마늘, 고추장, 올리브유는 분량을 정하지 않는다(null).
 * - 현미밥 130g은 즉석 현미밥 1개다. 두부 반 모는 0.5모다.
 * - 주 단백질 분류는 docs/tickets.md B-04 4번(Q2)을 따른다.
 * - 쓰일 끼니(meal)는 v3 B3-23에서 더했다. SPEC 표의 끼니는 slot에 그대로 남아 있다.
 */
import type { MainProtein, RecipeMeal, Slot } from "../../domain/recipe.ts";

export type SeedRecipeIngredient = {
  /** db/seed/ingredients.ts의 재료 이름. */
  name: string;
  /** 재료의 단위로 센 분량. 분량을 정하지 않는 품목은 null. */
  amount: number | null;
};

export type SeedRecipe = {
  /** SPEC 4장 표에서 이 레시피가 있던 끼니 (점심 / 저녁 / 간식). 시드 파일끼리 레시피를 가리키는 열쇠로도 쓴다. */
  slot: Slot;
  /**
   * 쓰일 끼니 (v3 C-3, B3-23 5번). SPEC 4장의 끼니를 domain/recipe-meal-move.ts 규칙으로 옮긴 값이다:
   * 같은 이름 3쌍은 그 끼니 그대로, 나머지 점심·저녁 9개는 둘 다, 간식은 간식 (점심만 3·저녁만 3·둘 다 9·간식 4).
   * 이미 있는 사용자를 옮기는 마이그레이션과 같은 결과인지 db/recipe-meal-move.b3-23.test.ts가 본다.
   */
  meal: RecipeMeal;
  name: string;
  mainProtein: MainProtein | null;
  kcal: number;
  proteinG: number;
  ingredients: readonly SeedRecipeIngredient[];
};

const RICE = { name: "현미밥", amount: 1 };
const KIMCHI = { name: "김치", amount: null };
const ONION = { name: "양파", amount: 1 };
const GARLIC = { name: "마늘", amount: 10 };
const MINCED_GARLIC = { name: "다진마늘", amount: null };
const GOCHUJANG = { name: "고추장", amount: null };
const OLIVE_OIL = { name: "올리브유", amount: null };
const EGG = { name: "계란", amount: 1 };
const HALF_TOFU = { name: "두부", amount: 0.5 };

export const SEED_RECIPES: readonly SeedRecipe[] = [
  // 점심 (현미밥 130g 포함)
  {
    slot: "lunch",
    meal: "lunch",
    name: "소고기 등심 + 밥",
    mainProtein: "beef",
    kcal: 720,
    proteinG: 60,
    ingredients: [{ name: "등심", amount: 200 }, RICE, KIMCHI, ONION],
  },
  {
    slot: "lunch",
    meal: "lunch_dinner",
    name: "소고기 안심 + 밥",
    mainProtein: "beef",
    kcal: 650,
    proteinG: 53,
    ingredients: [{ name: "안심", amount: 150 }, RICE, KIMCHI, EGG],
  },
  {
    slot: "lunch",
    meal: "lunch_dinner",
    name: "제육볶음 + 밥",
    mainProtein: "pork",
    kcal: 700,
    proteinG: 45,
    ingredients: [
      { name: "목살", amount: 180 },
      ONION,
      MINCED_GARLIC,
      GOCHUJANG,
      RICE,
      KIMCHI,
    ],
  },
  {
    slot: "lunch",
    meal: "lunch_dinner",
    name: "오징어볶음 + 밥",
    mainProtein: "seafood",
    kcal: 650,
    proteinG: 50,
    ingredients: [
      { name: "손질 오징어", amount: 250 },
      ONION,
      MINCED_GARLIC,
      GOCHUJANG,
      RICE,
      KIMCHI,
      EGG,
    ],
  },
  {
    slot: "lunch",
    meal: "lunch",
    name: "차돌박이 숙주볶음 + 밥",
    mainProtein: "beef",
    kcal: 750,
    proteinG: 45,
    ingredients: [
      { name: "차돌박이", amount: 200 },
      { name: "숙주", amount: 1 },
      ONION,
      RICE,
      KIMCHI,
    ],
  },
  {
    slot: "lunch",
    meal: "lunch_dinner",
    name: "두부 김치찌개 + 밥",
    mainProtein: "tofu",
    kcal: 650,
    proteinG: 50,
    ingredients: [
      { name: "두부", amount: 1 },
      KIMCHI,
      { name: "목살", amount: 130 },
      ONION,
      MINCED_GARLIC,
      RICE,
    ],
  },
  {
    slot: "lunch",
    meal: "lunch",
    name: "돼지 목살 구이 + 밥",
    mainProtein: "pork",
    kcal: 720,
    proteinG: 55,
    ingredients: [{ name: "목살", amount: 200 }, GARLIC, RICE, KIMCHI],
  },
  {
    slot: "lunch",
    meal: "lunch_dinner",
    name: "새우 볶음 + 밥",
    mainProtein: "seafood",
    kcal: 620,
    proteinG: 45,
    ingredients: [
      { name: "새우", amount: 150 },
      MINCED_GARLIC,
      OLIVE_OIL,
      HALF_TOFU,
      RICE,
      KIMCHI,
    ],
  },

  // 저녁 (현미밥 130g 포함 값)
  {
    slot: "dinner",
    meal: "lunch_dinner",
    name: "연어 구이 + 밥",
    mainProtein: "seafood",
    kcal: 675,
    proteinG: 55,
    ingredients: [{ name: "연어", amount: 180 }, HALF_TOFU, KIMCHI, EGG, RICE],
  },
  {
    slot: "dinner",
    meal: "lunch_dinner",
    name: "새우 + 두부 + 밥",
    mainProtein: "seafood",
    kcal: 625,
    proteinG: 53,
    ingredients: [
      { name: "새우", amount: 150 },
      MINCED_GARLIC,
      OLIVE_OIL,
      HALF_TOFU,
      KIMCHI,
      EGG,
      RICE,
    ],
  },
  {
    slot: "dinner",
    meal: "lunch_dinner",
    name: "대구 구이 + 밥",
    mainProtein: "seafood",
    kcal: 625,
    proteinG: 58,
    ingredients: [
      { name: "대구(또는 광어)", amount: 200 },
      HALF_TOFU,
      KIMCHI,
      EGG,
      RICE,
    ],
  },
  {
    slot: "dinner",
    meal: "dinner",
    name: "돼지 목살 구이 + 밥",
    mainProtein: "pork",
    kcal: 695,
    proteinG: 58,
    ingredients: [
      { name: "목살", amount: 200 },
      GARLIC,
      HALF_TOFU,
      KIMCHI,
      RICE,
    ],
  },
  {
    slot: "dinner",
    meal: "lunch_dinner",
    name: "닭가슴살 스테이크 + 밥",
    mainProtein: "chicken",
    kcal: 655,
    proteinG: 65,
    ingredients: [
      { name: "닭가슴살", amount: 180 },
      HALF_TOFU,
      KIMCHI,
      EGG,
      RICE,
    ],
  },
  {
    slot: "dinner",
    meal: "dinner",
    name: "차돌박이 숙주볶음 + 밥",
    mainProtein: "beef",
    kcal: 725,
    proteinG: 48,
    ingredients: [
      { name: "차돌박이", amount: 200 },
      { name: "숙주", amount: 1 },
      ONION,
      KIMCHI,
      RICE,
    ],
  },
  {
    slot: "dinner",
    meal: "dinner",
    name: "소고기 등심 + 밥",
    mainProtein: "beef",
    kcal: 755,
    proteinG: 65,
    ingredients: [{ name: "등심", amount: 200 }, ONION, KIMCHI, EGG, RICE],
  },

  // 간식
  {
    slot: "snack",
    meal: "snack",
    name: "셰이크 2스쿱 + 바나나",
    mainProtein: null,
    kcal: 340,
    proteinG: 50,
    ingredients: [
      { name: "단백질 파우더", amount: 2 },
      { name: "바나나", amount: 1 },
    ],
  },
  {
    slot: "snack",
    meal: "snack",
    name: "셰이크 2스쿱 + 사과",
    mainProtein: null,
    kcal: 330,
    proteinG: 50,
    ingredients: [
      { name: "단백질 파우더", amount: 2 },
      { name: "사과", amount: 1 },
    ],
  },
  {
    slot: "snack",
    meal: "snack",
    name: "셰이크 1스쿱 + 바나나",
    mainProtein: null,
    kcal: 220,
    proteinG: 25,
    ingredients: [
      { name: "단백질 파우더", amount: 1 },
      { name: "바나나", amount: 1 },
    ],
  },
  {
    slot: "snack",
    meal: "snack",
    name: "셰이크 1스쿱 + 삶은 계란",
    mainProtein: null,
    kcal: 190,
    proteinG: 31,
    ingredients: [{ name: "단백질 파우더", amount: 1 }, EGG],
  },
];
