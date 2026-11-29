/**
 * 시드 19개 레시피의 탄수화물·지방 추정치 (v2 A4, B2-11 1번). po의 PO2-01 조사 결과(docs/v2-plan.md 7.5.1) 그대로다.
 *
 * - 값은 조사표의 소수 첫째 자리 그대로 적고, DB에는 반올림한 정수 g로 넣는다 (칼로리·단백질과 같은 정수 규칙,
 *   docs/api-v2.md 2.1). 반올림은 roundCarbFat 하나로 한다.
 * - **추정치다** (2026-11-29 심바 결정): USDA 날것 재료 값을 분량대로 더했고, 분량이 없는 양념·기름은 빠졌다.
 *   그래서 DB에 carb_fat_estimated = true로 넣고, 앱이 "추정" 표시를 붙인다. 심바가 값을 고치면 false가 된다.
 * - 이미 시드가 들어간 DB에는 마이그레이션 0004_seed_carb_fat.sql이 같은 값을 넣는다
 *   (db/seed-carb-fat-migration.test.ts가 이 파일과 SQL이 같은지 본다).
 */
import type { Slot } from "../../domain/recipe.ts";

export type SeedRecipeCarbFat = {
  slot: Slot;
  /** db/seed/recipes.ts의 레시피 이름. */
  name: string;
  /** PO2-01 조사표의 값 (g, 소수 첫째 자리). */
  carbG: number;
  fatG: number;
};

export const SEED_RECIPE_CARB_FAT: readonly SeedRecipeCarbFat[] = [
  { slot: "lunch", name: "소고기 등심 + 밥", carbG: 49.3, fatG: 41.3 },
  { slot: "lunch", name: "소고기 안심 + 밥", carbG: 39.4, fatG: 32.6 },
  { slot: "lunch", name: "제육볶음 + 밥", carbG: 49.3, fatG: 23.4 },
  { slot: "lunch", name: "오징어볶음 + 밥", carbG: 57.3, fatG: 9.3 },
  { slot: "lunch", name: "차돌박이 숙주볶음 + 밥", carbG: 65.9, fatG: 43.6 },
  { slot: "lunch", name: "두부 김치찌개 + 밥", carbG: 54.9, fatG: 31.6 },
  { slot: "lunch", name: "돼지 목살 구이 + 밥", carbG: 48.9, fatG: 26.0 },
  { slot: "lunch", name: "새우 볶음 + 밥", carbG: 41.8, fatG: 8.9 },
  { slot: "dinner", name: "연어 구이 + 밥", carbG: 42.2, fatG: 37.0 },
  { slot: "dinner", name: "새우 + 두부 + 밥", carbG: 42.2, fatG: 13.7 },
  { slot: "dinner", name: "대구 구이 + 밥", carbG: 42.2, fatG: 14.3 },
  { slot: "dinner", name: "돼지 목살 구이 + 밥", carbG: 51.7, fatG: 33.1 },
  { slot: "dinner", name: "닭가슴살 스테이크 + 밥", carbG: 42.2, fatG: 17.6 },
  { slot: "dinner", name: "차돌박이 숙주볶음 + 밥", carbG: 65.9, fatG: 43.6 },
  { slot: "dinner", name: "소고기 등심 + 밥", carbG: 49.6, fatG: 46.1 },
  { slot: "snack", name: "셰이크 2스쿱 + 바나나", carbG: 30.7, fatG: 1.3 },
  { slot: "snack", name: "셰이크 2스쿱 + 사과", carbG: 28.9, fatG: 1.2 },
  { slot: "snack", name: "셰이크 1스쿱 + 바나나", carbG: 28.8, fatG: 0.9 },
  { slot: "snack", name: "셰이크 1스쿱 + 삶은 계란", carbG: 2.2, fatG: 5.2 },
];

/** 조사표 값(소수 첫째 자리)을 DB에 넣는 정수 g로 바꾼다. 반올림이다. */
export function roundCarbFat(grams: number): number {
  return Math.round(grams);
}
