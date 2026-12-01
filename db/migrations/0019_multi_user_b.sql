-- B3-07 마이그레이션 B: 주인 없는 기존 데이터를 첫 계정(심바)의 것으로 옮기고 전환 뒤 모드로 바꾼다 (docs/v3-auth-design.md 4장).
-- 한 트랜잭션이다(자동화가 대기 중 마이그레이션 전부를 한 트랜잭션으로 적용한다). 실패하면 아무것도 바뀌지 않는다.
-- 사람 id를 적지 않는다: 계정 표의 "정확히 한 명"을 고른다. 0명이거나 2명 이상이면 이유를 남기고 실패한다.
-- 이미 전환 뒤면(multi_user_since가 있음) 아무것도 하지 않는다 (두 번 적용해도 같다).
-- 데이터가 하나도 없는 새 DB(테스트·E2E의 빈 DB, 시드는 마이그레이션 뒤에 넣는다)는 옮길 것이 없으므로 아무것도 하지 않는다.
DO $$
DECLARE
  owner_count integer;
  owner text;
BEGIN
  IF (SELECT multi_user_since FROM app_state WHERE id = 1) IS NOT NULL THEN
    RAISE NOTICE '[마이그레이션 B] 이미 전환 뒤 모드라 아무것도 하지 않습니다';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM settings)
     AND NOT EXISTS (SELECT 1 FROM recipes)
     AND NOT EXISTS (SELECT 1 FROM ingredients)
     AND NOT EXISTS (SELECT 1 FROM weekly_plans)
     AND NOT EXISTS (SELECT 1 FROM remembered_meals)
     AND NOT EXISTS (SELECT 1 FROM recipe_idempotency_keys) THEN
    RAISE NOTICE '[마이그레이션 B] 옮길 데이터가 없는 새 DB라 아무것도 하지 않습니다';
    RETURN;
  END IF;

  SELECT count(*) INTO owner_count FROM "user";
  IF owner_count <> 1 THEN
    RAISE EXCEPTION '[마이그레이션 B] 계정이 정확히 한 명이어야 합니다 (지금 %명). 아무것도 바꾸지 않았습니다. docs/v3-auth-design.md 4장 "B가 실패했을 때"', owner_count;
  END IF;
  SELECT id INTO owner FROM "user";
  IF (SELECT status FROM "user" WHERE id = owner) = 'incomplete' THEN
    RAISE EXCEPTION '[마이그레이션 B] 그 계정이 아직 신청서를 내지 않았습니다(신청서 전). 신청을 마친 뒤 다시 배포합니다. 아무것도 바꾸지 않았습니다';
  END IF;

  UPDATE "user"
    SET status = 'approved', approved_at = now(), role = 'admin',
        ai_enabled = true, auto_cart_enabled = true, updated_at = now()
    WHERE id = owner;

  UPDATE settings SET user_id = owner WHERE user_id IS NULL;
  UPDATE ingredients SET user_id = owner WHERE user_id IS NULL;
  UPDATE recipes SET user_id = owner WHERE user_id IS NULL;
  UPDATE weekly_plans SET user_id = owner WHERE user_id IS NULL;
  UPDATE remembered_meals SET user_id = owner WHERE user_id IS NULL;
  UPDATE recipe_idempotency_keys SET user_id = owner WHERE user_id IS NULL;

  UPDATE app_state SET multi_user_since = now() WHERE id = 1;
  RAISE NOTICE '[마이그레이션 B] 기존 데이터를 계정 하나로 옮기고 전환 뒤 모드로 바꿨습니다';
END
$$;
