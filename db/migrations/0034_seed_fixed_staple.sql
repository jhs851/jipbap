-- v3 B3-29 (Q-T3-4 B): 이미 있는 사용자의 기본 품목 표시.
-- 이 마이그레이션 전에는 사용자가 분량 없는 재료를 만들 길이 없었다(레시피 폼 새 재료 줄은 단위가 필수였다).
-- 그래서 단위가 없는 재료는 모두 시드(승인 때 복사, 심바 계정은 B로 옮긴 시드)의 5개다: 김치, 다진마늘, 고추장, 올리브유, 소금·후추.
-- 그 줄을 기본 품목으로 표시한다. 옛 검사(ingredients_unitless_is_staple_check)가 이 줄들을 상시 재고로 지켜 왔으므로 새 검사도 통과한다.
-- 새 사용자는 승인 때 시드(db/seed/seed-database.ts)가 같은 값으로 넣는다 (db/fixed-staple-migration.b3-29.test.ts가 둘을 비교한다).
-- 다시 실행해도 결과가 같다.
UPDATE "ingredients" SET "is_fixed_staple" = true WHERE "unit" IS NULL AND "is_fixed_staple" = false;
