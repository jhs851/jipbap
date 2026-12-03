-- v3 B3-32: 운영 심바 계정의 간장·맛술을 g에서 ml로 한 번 옮긴다 (decisions 2026-12-03 B3-32 숫자 확인, docs/b3-32-seasoning-ml.md).
-- 대상은 운영 id로 지정한다: 간장 186, 맛술 187, 레시피 3(제육볶음 + 밥)·21(오징어볶음 + 밥). 고춧가루(185)는 g 그대로라 건드리지 않는다.
-- 모든 문장에 "주인이 role=admin 계정, 재료 단위가 아직 g" 조건을 건다(이름은 조건에 넣지 않는다: 공백 하나 차이로 아무것도 안 바뀌는 일을 막으려고).
--   - 다른 DB(테스트·개발)에서 같은 id가 다른 사람의 줄이면 아무것도 바뀌지 않는다.
--   - 다시 돌려도 두 번 바뀌지 않는다: 두 번째에는 단위가 이미 ml이라 어느 문장도 맞는 줄이 없다.
-- 순서: 레시피 줄 → 쿠팡 1개의 양 → 재료 단위. 재료 단위를 마지막에 바꿔야 앞의 두 문장이 "아직 g" 조건으로 줄을 찾는다.
-- 마이그레이션 실행기가 한 트랜잭션으로 적용하므로 셋은 함께 되거나 함께 안 된다.
-- 레시피에 저장된 칼로리·단백질은 바꾸지 않는다.

-- 1. 레시피 줄 분량: 확인받은 세 줄을 10 g → 15 ml(1큰술). 분량이 지금 10일 때만.
UPDATE "recipe_ingredients" AS ri
SET "amount" = 15
FROM "ingredients" AS i, "recipes" AS r
WHERE i."id" = ri."ingredient_id"
  AND r."id" = ri."recipe_id"
  AND (ri."recipe_id", ri."ingredient_id") IN ((21, 186), (3, 186), (3, 187))
  AND ri."amount" = 10
  AND i."unit" = 'g'
  AND r."user_id" = i."user_id"
  AND i."user_id" IN (
    SELECT u."id" FROM "user" AS u
    WHERE 'admin' = ANY (string_to_array(replace(coalesce(u."role", ''), ' ', ''), ','))
  );
--> statement-breakpoint
-- 2. 쿠팡 상품: 1개의 양만 비운다(g 기준 값이라 ml에 맞지 않음). 상품 주소는 남긴다.
UPDATE "ingredient_coupang_products" AS cp
SET "unit_amount" = NULL
FROM "ingredients" AS i
WHERE i."id" = cp."ingredient_id"
  AND i."id" IN (186, 187)
  AND i."unit" = 'g'
  AND i."user_id" IN (
    SELECT u."id" FROM "user" AS u
    WHERE 'admin' = ANY (string_to_array(replace(coalesce(u."role", ''), ' ', ''), ','))
  );
--> statement-breakpoint
-- 3. 재료: 단위 ml, 영양(넷과 출처)·묶음 비움. 상시 재고·이름·카테고리·쿠팡 검색어는 그대로.
UPDATE "ingredients"
SET "unit" = 'ml',
  "nutrition_kcal" = NULL,
  "nutrition_protein_g" = NULL,
  "nutrition_carb_g" = NULL,
  "nutrition_fat_g" = NULL,
  "nutrition_source" = NULL,
  "pack_size" = NULL
WHERE "id" IN (186, 187)
  AND "unit" = 'g'
  AND "user_id" IN (
    SELECT u."id" FROM "user" AS u
    WHERE 'admin' = ANY (string_to_array(replace(coalesce(u."role", ''), ' ', ''), ','))
  );
