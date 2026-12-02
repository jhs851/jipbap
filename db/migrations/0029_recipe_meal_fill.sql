-- B3-23 끼니 여러 개: 이미 있는 레시피의 끼니(meal)를 채운다 (v3 C-3, decisions 289·290행).
-- 0028이 meal 칸을 기본값 lunch_dinner로 더했다(빈칸 없는 칸을 SET NOT NULL 없이 만들려는 것). 이 문이 옛 slot 칸을 보고 바른 값으로 고친다.
-- 규칙은 domain/recipe-meal-move.ts의 movedMealOf와 같다. 같은지 db/recipe-meal-move.b3-23.test.ts가 본다.
-- - 같은 사용자 안에서 이름이 똑같은 레시피가 점심에도 저녁에도 있으면 지금 끼니 그대로 (시드의 같은 이름 3쌍과 사용자가 만든 쌍).
-- - 나머지 점심·저녁 레시피는 모두 둘 다(lunch_dinner). 가벼운 저녁 둘도. 비활성 레시피도 같은 규칙.
-- - 간식은 간식.
-- 모든 사용자(심바, 승인된 사람, 신청자, 신청서 전 계정)의 레시피를 한 문장으로 옮긴다. 자동화가 대기 중 마이그레이션 전부를
-- 한 트랜잭션으로 적용하므로 중간에 실패하면 아무것도 바뀌지 않는다 (일부 사용자만 옮겨진 상태가 남지 않는다).
-- 식단 칸·평가·장보기 체크·지난 주 데이터는 레시피를 id로 가리키므로 건드리지 않는다.
-- 빈 DB(테스트·E2E, 시드는 마이그레이션 뒤에 넣는다)에서는 고칠 줄이 없다.
UPDATE "recipes" AS r
SET "meal" = CASE
  WHEN r."slot" = 'snack' THEN 'snack'
  WHEN EXISTS (
    SELECT 1 FROM "recipes" AS o
    WHERE o."user_id" = r."user_id"
      AND o."name" = r."name"
      AND o."slot" = CASE WHEN r."slot" = 'lunch' THEN 'dinner' ELSE 'lunch' END
  ) THEN r."slot"
  ELSE 'lunch_dinner'
END
WHERE r."slot" IS NOT NULL;
