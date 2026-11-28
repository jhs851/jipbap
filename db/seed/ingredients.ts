/**
 * 재료 시드 (B-03). SPEC 4장 레시피에 쓰인 재료 22개와 소금·후추, 합계 23개.
 *
 * - 카테고리와 단위는 docs/tickets.md B-03의 3번·4번 그대로다.
 * - unit이 null인 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)는 SPEC이 분량을 정하지 않은 품목이다.
 *   단위와 분량을 지어내지 않는다.
 * - coupangQuery를 적지 않은 재료의 검색어는 재료 이름이다 (Q10). 따로 적은 것은 셋이다:
 *   목살은 SPEC 5장의 예시 "돼지 목살 구이용", 대구(또는 광어)는 "대구", 현미밥은 "즉석 현미밥" (2026-11-28 심바 결정).
 *   이미 시드가 들어간 DB의 대구와 현미밥은 마이그레이션 0001_seed_coupang_queries.sql이 고친다.
 * - packSize는 SPEC 5장-4의 구매 단위다: 계란은 10구/15구 판, 두부는 모 단위, 즉석 현미밥은 개수.
 */
import type {
  IngredientCategory,
  IngredientUnit,
} from "../../domain/ingredient.ts";

export type SeedIngredient = {
  name: string;
  category: IngredientCategory;
  unit: IngredientUnit | null;
  isStaple: boolean;
  /** 없으면 재료 이름을 검색어로 쓴다. */
  coupangQuery?: string;
  packSize?: number[];
};

export const SEED_INGREDIENTS: readonly SeedIngredient[] = [
  // 단백질
  { name: "등심", category: "protein", unit: "g", isStaple: false },
  { name: "안심", category: "protein", unit: "g", isStaple: false },
  {
    name: "목살",
    category: "protein",
    unit: "g",
    isStaple: false,
    coupangQuery: "돼지 목살 구이용",
  },
  { name: "손질 오징어", category: "protein", unit: "g", isStaple: false },
  { name: "차돌박이", category: "protein", unit: "g", isStaple: false },
  { name: "새우", category: "protein", unit: "g", isStaple: false },
  { name: "연어", category: "protein", unit: "g", isStaple: false },
  {
    name: "대구(또는 광어)",
    category: "protein",
    unit: "g",
    isStaple: false,
    coupangQuery: "대구",
  },
  { name: "닭가슴살", category: "protein", unit: "g", isStaple: false },
  {
    name: "계란",
    category: "protein",
    unit: "개",
    isStaple: false,
    packSize: [10, 15],
  },
  {
    name: "두부",
    category: "protein",
    unit: "모",
    isStaple: false,
    packSize: [1],
  },
  { name: "단백질 파우더", category: "protein", unit: "스쿱", isStaple: true },

  // 탄수화물
  {
    // 즉석 현미밥 1개 = 130 g
    name: "현미밥",
    category: "carb",
    unit: "개",
    isStaple: false,
    coupangQuery: "즉석 현미밥",
    packSize: [1],
  },
  { name: "바나나", category: "carb", unit: "개", isStaple: false },
  { name: "사과", category: "carb", unit: "개", isStaple: false },

  // 채소·양념
  { name: "김치", category: "veg_seasoning", unit: null, isStaple: true },
  { name: "양파", category: "veg_seasoning", unit: "개", isStaple: false },
  { name: "다진마늘", category: "veg_seasoning", unit: null, isStaple: true },
  { name: "마늘", category: "veg_seasoning", unit: "쪽", isStaple: false },
  { name: "고추장", category: "veg_seasoning", unit: null, isStaple: true },
  { name: "숙주", category: "veg_seasoning", unit: "봉", isStaple: false },
  { name: "올리브유", category: "veg_seasoning", unit: null, isStaple: true },
  { name: "소금·후추", category: "veg_seasoning", unit: null, isStaple: true },
];
